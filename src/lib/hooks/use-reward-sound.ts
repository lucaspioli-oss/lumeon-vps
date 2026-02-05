"use client";

import { useCallback, useRef } from "react";

export function useRewardSound() {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const playRewardSound = useCallback(() => {
    try {
      // Create audio element if it doesn't exist
      if (!audioRef.current) {
        audioRef.current = new Audio("/sounds/reward.m4a");
        audioRef.current.volume = 0.5; // 50% volume
      }

      // Reset and play
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch((error) => {
        console.warn("Could not play reward sound:", error);
      });
    } catch (error) {
      console.warn("Error playing reward sound:", error);
    }
  }, []);

  return { playRewardSound };
}
