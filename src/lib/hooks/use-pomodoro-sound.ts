"use client";

import { useCallback, useRef } from "react";

export function usePomodoroSound() {
  const audioContextRef = useRef<AudioContext | null>(null);

  // volume: 0..1 (padrão 0.5 mantém o comportamento histórico de pico 0.3).
  const playBeeps = useCallback((volume = 0.5) => {
    try {
      // Pico de ganho proporcional ao volume escolhido (cap em 0.6 p/ não estourar).
      const peak = Math.max(0, Math.min(1, volume)) * 0.6;
      if (peak <= 0) return; // volume zero → silêncio

      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext();
      }

      const ctx = audioContextRef.current;
      // Browsers suspendem o AudioContext até um gesto do usuário; retoma se possível.
      if (ctx.state === "suspended") ctx.resume().catch(() => {});

      // Play 3 beeps sequentially
      for (let i = 0; i < 3; i++) {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);

        oscillator.type = "sine";
        oscillator.frequency.value = 880; // A5 note

        const startTime = ctx.currentTime + i * 0.3;
        gainNode.gain.setValueAtTime(peak, startTime);
        gainNode.gain.exponentialRampToValueAtTime(
          Math.max(0.0001, peak * 0.03),
          startTime + 0.2,
        );

        oscillator.start(startTime);
        oscillator.stop(startTime + 0.2);
      }
    } catch (error) {
      console.warn("Could not play pomodoro sound:", error);
    }
  }, []);

  return { playBeeps };
}
