"use client";

import { useState, useRef, useCallback, useEffect } from "react";

export type TTSState = "idle" | "loading" | "playing" | "error";

interface UseTTSOptions {
  onStart?: () => void;
  onEnd?: () => void;
  onInterrupt?: () => void;
  onError?: (error: string) => void;
}

// ────────────────────────────────────────────────────────
// Persistent mic stream + AudioContext playback
//
// Strategy to avoid audio ducking:
// 1. getUserMedia is acquired ONCE when TTS hook initializes
// 2. The mic stream stays alive the whole time
// 3. TTS audio plays through AudioContext (Web Audio API)
// 4. Since the OS audio session is already in "play-and-record"
//    mode before TTS starts, there's no sudden volume drop
// 5. Barge-in monitors the persistent mic stream for voice
// ────────────────────────────────────────────────────────

const BARGE_IN_THRESHOLD = 45;    // 0-255, balanced: ignores echo but catches real voice
const BARGE_IN_FRAMES = 8;        // ~400ms of sustained voice to trigger
const BARGE_IN_DELAY_MS = 1500;   // wait 1.5s before monitoring (let TTS settle)

// OpenAI PCM format: 24kHz, 16-bit signed LE, mono
const PCM_SAMPLE_RATE = 24000;

export function useTTS(options: UseTTSOptions = {}) {
  const [state, setState] = useState<TTSState>("idle");
  const onStartRef = useRef(options.onStart);
  const onEndRef = useRef(options.onEnd);
  const onInterruptRef = useRef(options.onInterrupt);
  const onErrorRef = useRef(options.onError);
  onStartRef.current = options.onStart;
  onEndRef.current = options.onEnd;
  onInterruptRef.current = options.onInterrupt;
  onErrorRef.current = options.onError;

  // Persistent mic stream
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);

  // Shared AudioContext — created on user gesture via warmup(), reused for all playback
  const sharedCtxRef = useRef<AudioContext | null>(null);

  // Playback
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const streamReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const endTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Barge-in monitoring
  const bargeInRafRef = useRef<number | null>(null);
  const bargeInDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const consecutiveFramesRef = useRef(0);
  const interruptedRef = useRef(false);

  // Initialize persistent mic stream
  const initMic = useCallback(async () => {
    if (micStreamRef.current) {
      console.log("[TTS] initMic: already open");
      return;
    }

    try {
      console.log("[TTS] initMic: requesting getUserMedia...");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      const ctx = new AudioContext();
      micAudioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.3;
      source.connect(analyser);
      micAnalyserRef.current = analyser;
      console.log("[TTS] initMic: OK — barge-in ready");
    } catch (err) {
      console.warn("[TTS] initMic FAILED:", err);
      // Mic not available — barge-in won't work but TTS still plays
    }
  }, []);

  const cleanupMic = useCallback(() => {
    if (micAudioCtxRef.current) {
      micAudioCtxRef.current.close().catch(() => {});
      micAudioCtxRef.current = null;
    }
    micAnalyserRef.current = null;
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  }, []);

  const stopBargeIn = useCallback(() => {
    if (bargeInRafRef.current !== null) {
      cancelAnimationFrame(bargeInRafRef.current);
      bargeInRafRef.current = null;
    }
    if (bargeInDelayRef.current) {
      clearTimeout(bargeInDelayRef.current);
      bargeInDelayRef.current = null;
    }
    consecutiveFramesRef.current = 0;
  }, []);

  const startBargeIn = useCallback((onDetected: () => void) => {
    stopBargeIn();
    if (!micAnalyserRef.current) return;

    const analyser = micAnalyserRef.current;
    const data = new Uint8Array(analyser.frequencyBinCount);

    const poll = () => {
      if (!micAnalyserRef.current) return;
      analyser.getByteFrequencyData(data);

      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const avg = sum / data.length;

      if (avg > BARGE_IN_THRESHOLD) {
        consecutiveFramesRef.current++;
        if (consecutiveFramesRef.current >= BARGE_IN_FRAMES) {
          onDetected();
          return;
        }
      } else {
        consecutiveFramesRef.current = 0;
      }

      bargeInRafRef.current = requestAnimationFrame(poll);
    };

    bargeInDelayRef.current = setTimeout(() => {
      bargeInRafRef.current = requestAnimationFrame(poll);
    }, BARGE_IN_DELAY_MS);
  }, [stopBargeIn]);

  // Warmup: call on user gesture (button click) to unlock AudioContext
  const warmup = useCallback(() => {
    if (!sharedCtxRef.current || sharedCtxRef.current.state === "closed") {
      sharedCtxRef.current = new AudioContext({ sampleRate: PCM_SAMPLE_RATE });
    }
    if (sharedCtxRef.current.state === "suspended") {
      sharedCtxRef.current.resume().catch(() => {});
    }
    console.log("[TTS] warmup: AudioContext state =", sharedCtxRef.current.state);
  }, []);

  // Get a ready-to-use AudioContext (reuses warmed-up one or creates new)
  const getAudioCtx = useCallback(async (): Promise<AudioContext> => {
    // If existing context is in a usable state, resume if needed and return
    if (sharedCtxRef.current && sharedCtxRef.current.state !== "closed") {
      if (sharedCtxRef.current.state === "suspended") {
        try {
          await sharedCtxRef.current.resume();
        } catch (err) {
          console.warn("[TTS] getAudioCtx: resume failed, creating new context:", err);
          // Discard the broken context and create a fresh one
          try { sharedCtxRef.current.close(); } catch {}
          sharedCtxRef.current = null;
        }
      }
      if (sharedCtxRef.current) return sharedCtxRef.current;
    }
    const ctx = new AudioContext({ sampleRate: PCM_SAMPLE_RATE });
    sharedCtxRef.current = ctx;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch (err) {
        console.warn("[TTS] getAudioCtx: new context resume failed:", err);
      }
    }
    return ctx;
  }, []);

  // Stop current playback (both buffer and stream modes)
  const stopPlayback = useCallback(() => {
    stopBargeIn();

    // Cancel stream reader if active
    if (streamReaderRef.current) {
      try { streamReaderRef.current.cancel(); } catch {}
      streamReaderRef.current = null;
    }
    if (endTimeoutRef.current) {
      clearTimeout(endTimeoutRef.current);
      endTimeoutRef.current = null;
    }

    if (sourceNodeRef.current) {
      try { sourceNodeRef.current.stop(); } catch {}
      sourceNodeRef.current = null;
    }
    // Don't close sharedCtx — it's reused across playbacks
    playbackCtxRef.current = null;
    gainNodeRef.current = null;
  }, [stopBargeIn]);

  // ── Play MP3/audio from ArrayBuffer (non-streaming, for speak() and speakBlob()) ──
  const playBuffer = useCallback(async (arrayBuffer: ArrayBuffer) => {
    interruptedRef.current = false;

    const ctx = await getAudioCtx();
    playbackCtxRef.current = ctx;

    let audioBuffer: AudioBuffer;
    try {
      audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    } catch (err) {
      console.error("[TTS] playBuffer: decodeAudioData failed:", err);
      // Re-throw so the caller (speak/speakBlob) handles it and fires onEnd
      throw err;
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    const gain = ctx.createGain();
    gain.gain.value = 1.0;
    gainNodeRef.current = gain;

    source.connect(gain);
    gain.connect(ctx.destination);
    sourceNodeRef.current = source;

    let playbackEnded = false;
    const onPlaybackEnd = () => {
      if (interruptedRef.current || playbackEnded) return;
      playbackEnded = true;
      setState("idle");
      stopPlayback();
      onEndRef.current?.();
    };

    source.onended = () => {
      onPlaybackEnd();
    };

    source.start();
    setState("playing");
    onStartRef.current?.();

    // Safety timeout: if onended never fires (e.g. AudioContext issues),
    // force-end after duration + 2s so fabState doesn't stay stuck in "speaking"
    const safetyMs = Math.round(audioBuffer.duration * 1000) + 2000;
    endTimeoutRef.current = setTimeout(() => {
      if (!interruptedRef.current && !playbackEnded) {
        console.warn("[TTS] playBuffer: safety timeout fired — onended may not have fired");
        onPlaybackEnd();
      }
    }, safetyMs);

    // TODO [PREMIUM]: Barge-in via OpenAI Realtime API (WebRTC)
  }, [stopPlayback, getAudioCtx]);

  // ── Stream PCM audio from a ReadableStream (for combined voice/process response) ──
  // OpenAI PCM: 24kHz, 16-bit signed little-endian, mono
  // Plays chunks as they arrive — first audio within ~100ms of stream start
  const speakStream = useCallback(async (stream: ReadableStream<Uint8Array>) => {
    stopPlayback();
    interruptedRef.current = false;

    // TODO [PREMIUM]: Barge-in via OpenAI Realtime API (WebRTC)
    // Current getUserMedia barge-in disabled — picks up TTS echo from speaker.
    // Real barge-in needs both audio streams in same WebRTC connection.

    let ctx: AudioContext;
    try {
      ctx = await getAudioCtx();
    } catch (err) {
      console.error("[TTS] speakStream: failed to get AudioContext:", err);
      setState("error");
      onErrorRef.current?.("AudioContext unavailable");
      onEndRef.current?.();
      return;
    }
    playbackCtxRef.current = ctx;

    const gain = ctx.createGain();
    gain.gain.value = 1.0;
    gainNodeRef.current = gain;
    gain.connect(ctx.destination);

    setState("playing");
    onStartRef.current?.();

    const reader = stream.getReader();
    streamReaderRef.current = reader;

    // Small initial buffer to avoid gaps
    let nextPlayTime = ctx.currentTime + 0.08;
    let lastChunkEndTime = ctx.currentTime;
    let leftover: Uint8Array | null = null; // leftover odd byte from previous chunk
    let streamError = false;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done || interruptedRef.current) break;
        if (!value || value.byteLength === 0) continue;

        // Merge leftover byte from previous chunk if needed
        let pcmBytes: Uint8Array;
        if (leftover) {
          pcmBytes = new Uint8Array(leftover.byteLength + value.byteLength);
          pcmBytes.set(leftover, 0);
          pcmBytes.set(value, leftover.byteLength);
          leftover = null;
        } else {
          pcmBytes = value;
        }

        // Handle odd byte count (Int16 needs even bytes)
        if (pcmBytes.byteLength % 2 !== 0) {
          leftover = pcmBytes.slice(-1);
          pcmBytes = pcmBytes.slice(0, -1);
        }

        if (pcmBytes.byteLength < 2) continue;

        // Convert Int16LE to Float32
        const dataView = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, pcmBytes.byteLength);
        const sampleCount = pcmBytes.byteLength / 2;
        const float32 = new Float32Array(sampleCount);
        for (let i = 0; i < sampleCount; i++) {
          float32[i] = dataView.getInt16(i * 2, true) / 32768;
        }

        // Create AudioBuffer and schedule playback
        const audioBuffer = ctx.createBuffer(1, float32.length, PCM_SAMPLE_RATE);
        audioBuffer.getChannelData(0).set(float32);

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(gain);

        const chunkDuration = float32.length / PCM_SAMPLE_RATE;
        const playAt = Math.max(nextPlayTime, ctx.currentTime);
        source.start(playAt);
        nextPlayTime = playAt + chunkDuration;
        lastChunkEndTime = playAt + chunkDuration;
      }
    } catch (err) {
      // Only log if not a deliberate cancellation
      if (!interruptedRef.current) {
        console.warn("[TTS] speakStream: stream read error:", err);
        streamError = true;
      }
    }

    streamReaderRef.current = null;

    // If stream errored with no audio buffered and not deliberately interrupted,
    // signal end immediately so fabState doesn't stay stuck in "speaking"
    if (streamError && lastChunkEndTime <= ctx.currentTime + 0.08) {
      if (!interruptedRef.current) {
        setState("idle");
        stopPlayback();
        onEndRef.current?.();
      }
      return;
    }

    // Wait for all scheduled audio to finish
    if (!interruptedRef.current) {
      const remainingMs = Math.max(0, (lastChunkEndTime - ctx.currentTime) * 1000) + 50;
      endTimeoutRef.current = setTimeout(() => {
        stopBargeIn();
        if (!interruptedRef.current) {
          setState("idle");
          stopPlayback();
          onEndRef.current?.();
        }
      }, remainingMs);
    }
  }, [stopPlayback, stopBargeIn, getAudioCtx]);

  // Speak text — fetch TTS as MP3 and play (used for short messages like errors)
  const speak = useCallback(async (text: string) => {
    stopPlayback();
    setState("loading");
    interruptedRef.current = false;

    try {
      const voice = typeof window !== "undefined"
        ? localStorage.getItem("lumeon-tts-voice") || "nova"
        : "nova";

      const res = await fetch("/api/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice }),
      });

      if (!res.ok) throw new Error("TTS request failed");

      const arrayBuffer = await res.arrayBuffer();
      await playBuffer(arrayBuffer);
    } catch (err) {
      console.error("[TTS] speak error:", err);
      stopPlayback();
      setState("error");
      onErrorRef.current?.(err instanceof Error ? err.message : "TTS failed");
      // Always fire onEnd even on error so fabState doesn't stay stuck
      onEndRef.current?.();
    }
  }, [stopPlayback, playBuffer]);

  // Play audio from a pre-loaded blob (MP3)
  const speakBlob = useCallback(async (blob: Blob) => {
    stopPlayback();
    interruptedRef.current = false;

    try {
      const arrayBuffer = await blob.arrayBuffer();
      await playBuffer(arrayBuffer);
    } catch (err) {
      console.error("[TTS] speakBlob error:", err);
      stopPlayback();
      setState("error");
      onErrorRef.current?.(err instanceof Error ? err.message : "Playback failed");
      // Always fire onEnd even on error so fabState doesn't stay stuck
      onEndRef.current?.();
    }
  }, [stopPlayback, playBuffer]);

  const stop = useCallback(() => {
    interruptedRef.current = true;
    stopPlayback();
    setState("idle");
  }, [stopPlayback]);

  useEffect(() => {
    return () => {
      stopPlayback();
      cleanupMic();
    };
  }, [stopPlayback, cleanupMic]);

  return { state, speak, speakBlob, speakStream, stop, warmup, initMic, cleanupMic };
}
