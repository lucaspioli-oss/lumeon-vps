"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Header } from "@/components/layout/header";
import { PomodoroTimer } from "@/components/tools/pomodoro-timer";
import { WorkTimer } from "@/components/tools/work-timer";
import { TimerGuide } from "@/components/tools/timer-guide";
import { Timer, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

type TimerMode = "pomodoro" | "stopwatch";

export default function ToolsClient() {
  const t = useTranslations("tools");
  const [mode, setMode] = useState<TimerMode>("pomodoro");

  return (
    <div className="min-h-screen">
      <Header title={t("title")} />

      <main className="max-w-2xl mx-auto px-4 py-6 pb-24 space-y-6">
        {/* Timer section */}
        <div className="rounded-2xl bg-white/60 dark:bg-surface-card/60 border border-zinc-200 dark:border-zinc-800 p-6">
          {/* Mode selector */}
          <div className="flex items-center justify-center gap-1 mb-6 p-1 rounded-xl bg-zinc-200/60 dark:bg-zinc-800/60 max-w-xs mx-auto">
            <button
              onClick={() => setMode("pomodoro")}
              className={cn(
                "flex items-center gap-1.5 flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                mode === "pomodoro"
                  ? "bg-white dark:bg-zinc-700/80 text-zinc-800 dark:text-zinc-100 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300"
              )}
            >
              <Timer className="w-4 h-4" />
              {t("mode.pomodoro")}
            </button>
            <button
              onClick={() => setMode("stopwatch")}
              className={cn(
                "flex items-center gap-1.5 flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                mode === "stopwatch"
                  ? "bg-white dark:bg-zinc-700/80 text-zinc-800 dark:text-zinc-100 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300"
              )}
            >
              <Clock className="w-4 h-4" />
              {t("mode.stopwatch")}
            </button>
          </div>

          {mode === "pomodoro" ? <PomodoroTimer /> : <WorkTimer />}
        </div>

        {/* Como usar — guia de produtividade */}
        <TimerGuide />
      </main>
    </div>
  );
}
