"use client";

import { useCallback, useRef } from "react";

export function usePomodoroSound() {
  const audioContextRef = useRef<AudioContext | null>(null);

  const playBeeps = useCallback(() => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext();
      }

      const ctx = audioContextRef.current;

      // Play 3 beeps sequentially
      for (let i = 0; i < 3; i++) {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);

        oscillator.type = "sine";
        oscillator.frequency.value = 880; // A5 note

        const startTime = ctx.currentTime + i * 0.3;
        gainNode.gain.setValueAtTime(0.3, startTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + 0.2);

        oscillator.start(startTime);
        oscillator.stop(startTime + 0.2);
      }
    } catch (error) {
      console.warn("Could not play pomodoro sound:", error);
    }
  }, []);

  return { playBeeps };
}
