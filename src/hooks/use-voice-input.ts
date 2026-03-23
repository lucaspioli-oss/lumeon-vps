"use client";

import { useState, useRef, useCallback, useEffect } from "react";

export type VoiceState = "idle" | "requesting" | "recording" | "stopped";

interface UseVoiceInputOptions {
  maxDurationMs?: number;
  onRecordingComplete?: (blob: Blob, durationMs: number) => void;
  /** Enable auto-stop on silence detection */
  silenceDetection?: boolean;
  /** Silence threshold (0-255 RMS). Lower = more sensitive. Default: 15 */
  silenceThreshold?: number;
  /** How long silence must last before auto-stopping (ms). Default: 2000 */
  silenceDurationMs?: number;
  /** Minimum recording time before silence detection kicks in (ms). Default: 1000 */
  minRecordingMs?: number;
}

function getSupportedMimeType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const types = [
    "audio/webm;codecs=opus",
    "audio/mp4",
    "audio/webm",
  ];
  for (const type of types) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return null;
}

export function useVoiceInput(options: UseVoiceInputOptions = {}) {
  const {
    maxDurationMs = 30000,
    onRecordingComplete,
    silenceDetection = false,
    silenceThreshold = 15,
    silenceDurationMs = 2000,
    minRecordingMs = 1000,
  } = options;

  const [state, setState] = useState<VoiceState>("idle");
  const [durationMs, setDurationMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startTimeRef = useRef(0);
  const mimeTypeRef = useRef<string>("audio/webm");
  const onCompleteRef = useRef(onRecordingComplete);
  onCompleteRef.current = onRecordingComplete;

  // Silence detection refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const silenceStartRef = useRef<number | null>(null);
  const vadFrameRef = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);

  const isSupported =
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices &&
    typeof MediaRecorder !== "undefined";

  const cleanupVAD = useCallback(() => {
    if (vadFrameRef.current) {
      cancelAnimationFrame(vadFrameRef.current);
      vadFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    silenceStartRef.current = null;
    setAudioLevel(0);
  }, []);

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    cleanupVAD();
  }, [cleanupVAD]);

  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const startRecording = useCallback(async () => {
    if (!isSupported) {
      setError("Gravação de áudio não suportada neste navegador");
      return;
    }

    setError(null);
    setState("requesting");

    const mimeType = getSupportedMimeType();
    if (!mimeType) {
      setError("Nenhum formato de áudio suportado");
      setState("idle");
      return;
    }
    mimeTypeRef.current = mimeType;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const duration = Date.now() - startTimeRef.current;
        const blob = new Blob(chunksRef.current, { type: mimeType });

        // Cleanup stream
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        cleanupVAD();

        if (blob.size > 0) {
          setState("stopped");
          onCompleteRef.current?.(blob, duration);
        } else {
          setState("idle");
        }
      };

      recorder.start(250); // collect chunks every 250ms
      startTimeRef.current = Date.now();
      setDurationMs(0);
      setState("recording");

      // Timer display
      timerRef.current = setInterval(() => {
        setDurationMs(Date.now() - startTimeRef.current);
      }, 100);

      // Auto-stop at max duration
      timeoutRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === "recording") {
          mediaRecorderRef.current.stop();
        }
      }, maxDurationMs);

      // Silence detection via Web Audio API
      if (silenceDetection) {
        try {
          const audioCtx = new AudioContext();
          audioContextRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          analyser.smoothingTimeConstant = 0.3;
          source.connect(analyser);
          analyserRef.current = analyser;
          silenceStartRef.current = null;

          const dataArray = new Uint8Array(analyser.fftSize);

          const checkAudio = () => {
            if (!analyserRef.current || !mediaRecorderRef.current) return;
            if (mediaRecorderRef.current.state !== "recording") return;

            analyser.getByteTimeDomainData(dataArray);

            // Calculate RMS level
            let sumSquares = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              sumSquares += v * v;
            }
            const rms = Math.sqrt(sumSquares / dataArray.length) * 255;
            setAudioLevel(Math.min(rms, 100));

            const elapsed = Date.now() - startTimeRef.current;

            // Only check silence after minimum recording time
            if (elapsed >= minRecordingMs) {
              if (rms < silenceThreshold) {
                if (!silenceStartRef.current) {
                  silenceStartRef.current = Date.now();
                } else if (Date.now() - silenceStartRef.current >= silenceDurationMs) {
                  // Silence detected long enough — auto-stop
                  if (mediaRecorderRef.current?.state === "recording") {
                    mediaRecorderRef.current.stop();
                  }
                  return;
                }
              } else {
                // Sound detected — reset silence timer
                silenceStartRef.current = null;
              }
            }

            vadFrameRef.current = requestAnimationFrame(checkAudio);
          };

          vadFrameRef.current = requestAnimationFrame(checkAudio);
        } catch {
          // AudioContext not available — silently degrade, manual stop still works
        }
      }
    } catch (err: unknown) {
      cleanup();
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError") {
        setError("Permissão de microfone negada");
      } else if (name === "NotFoundError") {
        setError("Nenhum microfone encontrado");
      } else {
        setError("Erro ao acessar microfone");
      }
      setState("idle");
    }
  }, [isSupported, maxDurationMs, silenceDetection, silenceThreshold, silenceDurationMs, minRecordingMs, cleanup, cleanupVAD]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const cancelRecording = useCallback(() => {
    // Stop without firing onRecordingComplete
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = null;
      if (mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.stop();
      }
    }
    cleanup();
    setDurationMs(0);
    setState("idle");
  }, [cleanup]);

  return {
    state,
    durationMs,
    error,
    audioLevel,
    startRecording,
    stopRecording,
    cancelRecording,
    isSupported,
    mimeType: mimeTypeRef.current,
  };
}
