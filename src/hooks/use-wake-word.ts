"use client";

import { useState, useRef, useCallback, useEffect } from "react";

interface UseWakeWordOptions {
  onWakeWord?: (commandText?: string) => void;
  paused?: boolean;
}

// ────────────────────────────────────────────────────────
// Wake word: "Lu" — strict first-word matching only
// SpeechRecognition is used ONLY for wake word detection.
// All command capture is done via MediaRecorder + Whisper.
// ────────────────────────────────────────────────────────

const WAKE_VARIANTS = new Set(["lu", "luh", "loo", "luu", "lou", "lo", "lua"]);

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractWakeWord(transcript: string): { matched: boolean; commandText: string } {
  const norm = normalize(transcript);
  const words = norm.split(" ");
  if (words.length === 0) return { matched: false, commandText: "" };

  let wakeIdx = -1;
  if (WAKE_VARIANTS.has(words[0])) {
    wakeIdx = 0;
  } else if (words.length >= 2 && WAKE_VARIANTS.has(words[1]) && words[0].length <= 3) {
    wakeIdx = 1;
  }

  if (wakeIdx === -1) return { matched: false, commandText: "" };

  // Extract everything after the wake word from the ORIGINAL transcript (preserving accents/punctuation)
  const original = transcript.trim();
  const originalWords = original.split(/\s+/);
  const afterWake = originalWords.slice(wakeIdx + 1).join(" ").trim();

  return { matched: true, commandText: afterWake };
}

export type WakeWordStatus = "off" | "starting" | "listening" | "heard" | "error";

function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function useWakeWord(options: UseWakeWordOptions = {}) {
  const { onWakeWord, paused = false } = options;

  const [enabled, setEnabled] = useState(() => {
    if (typeof window === "undefined") return false;
    const stored = localStorage.getItem("lumeon-wake-word");
    return stored === null ? true : stored === "true";
  });
  const [status, setStatus] = useState<WakeWordStatus>("off");

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const onWakeWordRef = useRef(onWakeWord);
  onWakeWordRef.current = onWakeWord;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const restartTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cooldownRef = useRef(false);
  const hasUserGestureRef = useRef(false);
  const serviceErrCountRef = useRef(0); // persiste entre restarts do SR

  const isSupported =
    typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  const stopListening = useCallback(() => {
    if (restartTimeoutRef.current) {
      clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }
    if (enabledRef.current) {
      setStatus("off");
    }
  }, []);

  const startListening = useCallback(() => {
    if (!isSupported || pausedRef.current || !enabledRef.current) return;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {}
    }

    setStatus("starting");

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    const ios = isIOS();

    // iOS: continuous=false + interimResults=false é mais estável no WebKit
    recognition.continuous      = !ios;
    recognition.interimResults  = !ios;
    recognition.lang            = "pt-BR";
    recognition.maxAlternatives = ios ? 1 : 3;

    recognition.onstart = () => {
      setStatus("listening");
    };

    // Track best interim match in case onend fires before isFinal
    let lastInterimMatch: { matched: boolean; commandText: string } = { matched: false, commandText: "" };

    const fireWakeWord = (commandText: string) => {
      cooldownRef.current = true;
      setStatus("heard");
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch {}
        recognitionRef.current = null;
      }
      const cmd = commandText.length >= 3 ? commandText : undefined;
      onWakeWordRef.current?.(cmd);
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      if (cooldownRef.current) return;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];

        // Check all alternatives for wake word + extract command text
        let bestMatch: { matched: boolean; commandText: string } = { matched: false, commandText: "" };
        for (let j = 0; j < result.length; j++) {
          const extracted = extractWakeWord(result[j].transcript);
          if (extracted.matched) {
            if (!bestMatch.matched || extracted.commandText.length > bestMatch.commandText.length) {
              bestMatch = extracted;
            }
          }
        }

        if (bestMatch.matched && result.isFinal) {
          // Final result with wake word — fire immediately
          fireWakeWord(bestMatch.commandText);
          return;
        }

        if (bestMatch.matched) {
          // Interim match — feedback visual + salva para fallback no onend
          // NÃO dispara aqui: transcript pode estar incompleto
          setStatus("heard");
          if (bestMatch.commandText.length > lastInterimMatch.commandText.length) {
            lastInterimMatch = bestMatch;
          }
          return;
        }

        // Non-matching result — clear interim match
        if (result.isFinal) {
          lastInterimMatch = { matched: false, commandText: "" };
          setStatus("listening");
        }
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === "no-speech" || event.error === "aborted") return;

      if (event.error === "not-allowed") {
        setEnabled(false);
        localStorage.setItem("lumeon-wake-word", "false");
        enabledRef.current = false;
        setStatus("error");
        stopListening();
        return;
      }
      if (event.error === "service-not-allowed") {
        serviceErrCountRef.current++;
        if (serviceErrCountRef.current >= 2) {
          // Para o SR sem chamar stopListening (que sobrescreveria "error" com "off")
          if (restartTimeoutRef.current) {
            clearTimeout(restartTimeoutRef.current);
            restartTimeoutRef.current = null;
          }
          try { recognition.onend = null; recognition.abort(); } catch {}
          recognitionRef.current = null;
          setStatus("error");
        }
        return;
      }
      // outros erros (network, audio-capture) — onend reinicia silenciosamente
    };

    recognition.onend = () => {
      if (cooldownRef.current) return;

      // If we had an interim match but never got isFinal (SR ended early), fire it now
      if (lastInterimMatch.matched && !pausedRef.current && enabledRef.current) {
        fireWakeWord(lastInterimMatch.commandText);
        return;
      }

      if (enabledRef.current && !pausedRef.current && hasUserGestureRef.current) {
        restartTimeoutRef.current = setTimeout(() => {
          startListening();
        }, 300);
      } else {
        setStatus(enabledRef.current ? "off" : "off");
      }
    };

    try {
      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      setStatus("error");
    }
  }, [isSupported, stopListening]);

  // Resume listening after conversation ends
  const resumeListening = useCallback(() => {
    cooldownRef.current = false;
    if (enabledRef.current && !pausedRef.current && hasUserGestureRef.current) {
      startListening();
    }
  }, [startListening]);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      localStorage.setItem("lumeon-wake-word", String(next));
      enabledRef.current = next;

      if (next) {
        hasUserGestureRef.current = true;
        cooldownRef.current = false;
        serviceErrCountRef.current = 0; // reseta ao reativar
        setTimeout(() => startListening(), 0);
      } else {
        stopListening();
        setStatus("off");
      }

      return next;
    });
  }, [startListening, stopListening]);

  // Handle pause/unpause
  useEffect(() => {
    if (!enabled || !hasUserGestureRef.current) return;

    if (!paused && isSupported) {
      cooldownRef.current = false;
      startListening();
    } else if (paused) {
      stopListening();
    }

    return () => {
      stopListening();
    };
  }, [paused, enabled, isSupported, startListening, stopListening]);

  // Don't auto-start on mount — user must tap mic button to enable
  // This prevents SpeechRecognition from running without user gesture
  useEffect(() => {
    // Only mark enabled=false visually on fresh page load so user knows to tap
    if (enabled && !hasUserGestureRef.current) {
      setEnabled(false);
      enabledRef.current = false;
      setStatus("off");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    enabled,
    status,
    toggle,
    isSupported,
    resumeListening,
  };
}
