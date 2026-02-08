"use client";

import { useState } from "react";
import { Header } from "@/components/layout/header";
import { PomodoroTimer } from "@/components/tools/pomodoro-timer";
import { WorkTimer } from "@/components/tools/work-timer";
import { Timer, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

type TimerMode = "pomodoro" | "stopwatch";

export default function ToolsClient() {
  const [mode, setMode] = useState<TimerMode>("pomodoro");

  return (
    <div className="min-h-screen">
      <Header title="Ferramentas" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* Timer section */}
        <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-6">
          {/* Mode selector */}
          <div className="flex items-center justify-center gap-1 mb-6 p-1 rounded-xl bg-zinc-800/60 max-w-xs mx-auto">
            <button
              onClick={() => setMode("pomodoro")}
              className={cn(
                "flex items-center gap-1.5 flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                mode === "pomodoro"
                  ? "bg-zinc-700/80 text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-300"
              )}
            >
              <Timer className="w-4 h-4" />
              Pomodoro
            </button>
            <button
              onClick={() => setMode("stopwatch")}
              className={cn(
                "flex items-center gap-1.5 flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                mode === "stopwatch"
                  ? "bg-zinc-700/80 text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-300"
              )}
            >
              <Clock className="w-4 h-4" />
              Cronômetro
            </button>
          </div>

          {mode === "pomodoro" ? <PomodoroTimer /> : <WorkTimer />}
        </div>
      </main>
    </div>
  );
}
