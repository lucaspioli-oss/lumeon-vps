"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface RestTimerProps {
  initialSeconds: number;
  onDismiss: () => void;
  onFinish: () => void;
}

export function RestTimer({
  initialSeconds,
  onDismiss,
  onFinish,
}: RestTimerProps) {
  const t = useTranslations("training");
  const [remaining, setRemaining] = useState(initialSeconds);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const formatTime = useCallback((sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }, []);

  const progress = remaining / initialSeconds;

  useEffect(() => {
    const interval = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (remaining === 0) {
      // Vibrate if supported
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([200, 100, 200]);
      }
      onFinishRef.current();
    }
  }, [remaining]);

  return (
    <div className="fixed bottom-36 lg:bottom-20 left-4 right-4 z-40 flex justify-center pointer-events-none">
      <div
        className={cn(
          "pointer-events-auto w-full max-w-sm rounded-2xl overflow-hidden",
          "bg-surface-elevated border border-[#00E5FF]/30",
          "shadow-lg shadow-[#00E5FF]/10"
        )}
      >
        {/* Progress bar */}
        <div className="h-1 bg-zinc-800">
          <div
            className="h-full bg-[#00E5FF] transition-all duration-1000 ease-linear"
            style={{ width: `${progress * 100}%` }}
          />
        </div>

        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-zinc-400">
              {t("restTimer.label")}
            </span>
            <button
              onClick={() => setRemaining((r) => Math.max(0, r - 15))}
              className="px-2 py-1 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700 transition-colors"
            >
              -15
            </button>
            <span className="text-lg font-bold text-[#00E5FF] tabular-nums min-w-[3.5rem] text-center">
              {formatTime(remaining)}
            </span>
            <button
              onClick={() => setRemaining((r) => r + 15)}
              className="px-2 py-1 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700 transition-colors"
            >
              +15
            </button>
          </div>

          <button
            onClick={onDismiss}
            className={cn(
              "p-2 rounded-lg transition-colors",
              "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
            )}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
