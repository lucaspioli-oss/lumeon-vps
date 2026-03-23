"use client";

import { useCallback } from "react";

// Module-level singleton — created once per page lifecycle, never on component mount/unmount.
// This prevents the audio initialization blip that occurs when Audio is recreated
// each time a component mounts (e.g. switching tabs within the app).
let _audio: HTMLAudioElement | null = null;

function getAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!_audio) {
    _audio = new Audio("/sounds/reward.m4a");
    _audio.volume = 0.5;
    _audio.preload = "none"; // don't load proactively — avoid init blip
  }
  return _audio;
}

export function useRewardSound() {
  const playRewardSound = useCallback(() => {
    try {
      const audio = getAudio();
      if (!audio) return;
      audio.currentTime = 0;
      audio.play().catch(() => {
        // Silently ignore — browser blocks autoplay without user interaction
      });
    } catch {
      // Silently ignore
    }
  }, []);

  return { playRewardSound };
}
