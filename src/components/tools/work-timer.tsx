"use client";

import { Play, Pause, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkTimer } from "@/contexts/work-timer-context";

function formatStopwatch(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function WorkTimer() {
  const { elapsed, running, start, pause, reset } = useWorkTimer();

  // Ring animation — fills gradually (1 full rotation = 60 min)
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  const progress = (elapsed % 3600) / 3600;
  const strokeDashoffset = circumference * (1 - progress);
  const fullRotations = Math.floor(elapsed / 3600);

  return (
    <div className="flex flex-col items-center gap-6">
      {/* Phase badge */}
      <div className="px-4 py-1.5 rounded-full text-xs font-bold tracking-widest border bg-amber-500/15 border-amber-500/30 text-amber-400">
        CRONÔMETRO
      </div>

      {/* Timer ring */}
      <div className="relative w-[280px] h-[280px] flex items-center justify-center">
        <svg
          className="absolute inset-0 -rotate-90"
          width="280"
          height="280"
          viewBox="0 0 280 280"
        >
          <circle
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke="#27272a"
            strokeWidth="6"
          />
          <circle
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{
              transition: "stroke-dashoffset 1s linear",
              filter: running ? "drop-shadow(0 0 8px rgba(245, 158, 11, 0.3))" : "none",
            }}
          />
        </svg>

        {/* Center content */}
        <div className="flex flex-col items-center gap-2 z-10">
          <span className={cn(
            "font-mono tabular-nums text-zinc-100 tracking-tight",
            elapsed >= 3600 ? "text-4xl" : "text-5xl"
          )}>
            {formatStopwatch(elapsed)}
          </span>
          {fullRotations > 0 && (
            <span className="text-xs text-amber-400/70">
              {fullRotations}h completa{fullRotations !== 1 ? "s" : ""}
            </span>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-4">
        <button
          onClick={reset}
          className="p-3 rounded-xl text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
          title="Resetar"
        >
          <RotateCcw className="w-5 h-5" />
        </button>

        {running ? (
          <button
            onClick={pause}
            className="p-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white transition-colors"
            style={{ boxShadow: "0 0 16px rgba(245, 158, 11, 0.25)" }}
          >
            <Pause className="w-7 h-7" />
          </button>
        ) : (
          <button
            onClick={start}
            className="p-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white transition-colors"
            style={{ boxShadow: "0 0 16px rgba(245, 158, 11, 0.25)" }}
          >
            <Play className="w-7 h-7 ml-0.5" />
          </button>
        )}

        {/* Placeholder to keep layout balanced */}
        <div className="w-11" />
      </div>

      {/* Elapsed summary */}
      {elapsed > 0 && (
        <div className="text-zinc-400 text-sm">
          {elapsed >= 3600 && `${Math.floor(elapsed / 3600)}h `}
          {Math.floor((elapsed % 3600) / 60)}min trabalhados
        </div>
      )}
    </div>
  );
}
