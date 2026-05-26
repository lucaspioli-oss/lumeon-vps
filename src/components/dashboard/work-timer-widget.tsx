"use client";

import { Card } from "@/components/ui/card";
import { Play, Pause, Square, Briefcase, Coffee, Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useWorkTimer } from "@/contexts/work-timer-context";

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatDuration(seconds: number): string {
  if (seconds === 0) return "0min";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0 && m > 0) return `${h}h${m}min`;
  if (h > 0) return `${h}h`;
  return `${m}min`;
}

export function WorkTimerWidget() {
  const t = useTranslations("dashboard");
  const {
    workElapsed,
    restElapsed,
    mode,
    startWork,
    pauseWork,
    resumeWork,
    endShift,
    hasActiveSession,
  } = useWorkTimer();

  const isWork = mode === "work";
  const isRest = mode === "rest";
  const isIdle = mode === "idle";

  const handlePlayPause = () => {
    if (isIdle) startWork();
    else if (isWork) pauseWork();
    else if (isRest) resumeWork();
  };

  return (
    <Card className="p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 gap-2">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={cn(
            "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center",
            isWork ? "bg-green-900/30" : isRest ? "bg-blue-900/30" : "bg-zinc-100/60 dark:bg-zinc-800/60"
          )}>
            {isWork ? (
              <Briefcase className="w-5 h-5 text-green-400" />
            ) : isRest ? (
              <Coffee className="w-5 h-5 text-blue-400" />
            ) : (
              <Clock className="w-5 h-5 text-zinc-400" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{t("workTimer.title")}</h3>
            {hasActiveSession && (
              <p className={cn(
                "text-xs font-medium",
                isWork ? "text-green-400/80" : "text-blue-400/80"
              )}>
                {isWork ? t("workTimer.working") : t("workTimer.resting")}
              </p>
            )}
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {hasActiveSession && (
            <button
              onClick={() => endShift()}
              className="p-2 rounded-xl text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
              title={t("workTimer.endShiftTitle")}
            >
              <Square className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={handlePlayPause}
            className={cn(
              "p-2 rounded-xl transition-all",
              isWork
                ? "bg-green-500/15 text-green-400 hover:bg-green-500/25"
                : isRest
                  ? "bg-blue-500/15 text-blue-400 hover:bg-blue-500/25"
                  : "bg-green-500/15 text-green-400 hover:bg-green-500/25"
            )}
          >
            {isWork ? <Pause className="w-4.5 h-4.5" /> : <Play className="w-4.5 h-4.5 ml-0.5" />}
          </button>
        </div>
      </div>

      {/* Timer display */}
      {hasActiveSession ? (
        <div className="space-y-3">
          {/* Active timer */}
          <div className={cn(
            "text-center py-3 rounded-xl border",
            isWork
              ? "bg-green-500/5 border-green-500/15"
              : "bg-blue-500/5 border-blue-500/15"
          )}>
            <span className={cn(
              "font-mono text-3xl tabular-nums font-bold",
              isWork ? "text-green-400" : "text-blue-400"
            )}>
              {formatTime(isWork ? workElapsed : restElapsed)}
            </span>
          </div>

          {/* Summary row */}
          <div className="flex items-center justify-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-green-400/70">
              <Briefcase className="w-3 h-3" />
              {formatDuration(workElapsed)}
            </span>
            <span className="text-zinc-700">|</span>
            <span className="flex items-center gap-1.5 text-blue-400/70">
              <Coffee className="w-3 h-3" />
              {formatDuration(restElapsed)}
            </span>
          </div>
        </div>
      ) : (
        /* Idle state */
        <div className="text-center py-4">
          <p className="text-sm text-zinc-400 mb-1">{t("workTimer.noActiveShift")}</p>
          <button
            onClick={startWork}
            className="inline-flex items-center gap-1.5 text-sm text-green-400 hover:text-green-300 font-medium transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            {t("workTimer.startShift")}
          </button>
        </div>
      )}
    </Card>
  );
}
