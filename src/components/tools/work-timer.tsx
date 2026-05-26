"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Play, Pause, Square, ChevronDown, ChevronUp, ChevronRight, Briefcase, Coffee, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkTimer } from "@/contexts/work-timer-context";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";

function formatStopwatch(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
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

function formatDateLabel(dateStr: string, labels: { today: string; yesterday: string }, locale: string): string {
  const d = new Date(dateStr + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return labels.today;
  if (diff === 1) return labels.yesterday;
  return d.toLocaleDateString(locale, { weekday: "short", day: "2-digit", month: "short" }).replace(".", "");
}

interface WorkSessionData {
  id: string;
  date: string;
  workSeconds: number;
  restSeconds: number;
  startedAt: string;
  endedAt: string | null;
  status: string;
}

interface DailySummary {
  date: string;
  totalWork: number;
  totalRest: number;
  sessions: number;
}

function formatTime(dateStr: string, locale: string): string {
  const d = new Date(dateStr);
  return d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

export function WorkTimer() {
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

  const t = useTranslations("tools");
  const intlLocale = useIntlLocale();
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<DailySummary[]>([]);
  const [allSessions, setAllSessions] = useState<WorkSessionData[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadHistory = () => {
    setLoadingHistory(true);
    fetch("/api/timer/work/sessions?days=7")
      .then((res) => res.json())
      .then((data) => {
        setHistory(data.dailySummary || []);
        setAllSessions(data.sessions || []);
      })
      .catch(() => {})
      .finally(() => setLoadingHistory(false));
  };

  // Load history when toggled
  useEffect(() => {
    if (showHistory) loadHistory();
  }, [showHistory]);

  // Active display values
  const isWork = mode === "work";
  const isRest = mode === "rest";
  const isIdle = mode === "idle";
  const activeElapsed = isWork ? workElapsed : isRest ? restElapsed : 0;

  // Ring
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  const progress = (activeElapsed % 3600) / 3600;
  const strokeDashoffset = circumference * (1 - progress);
  const fullRotations = Math.floor(activeElapsed / 3600);

  const ringColor = isWork ? "#22C55E" : isRest ? "#3B82F6" : "#71717A";
  const ringGlow = isWork
    ? "drop-shadow(0 0 8px rgba(34, 197, 94, 0.3))"
    : isRest
      ? "drop-shadow(0 0 8px rgba(59, 130, 246, 0.3))"
      : "none";

  const handlePlayPause = () => {
    if (isIdle) startWork();
    else if (isWork) pauseWork();
    else if (isRest) resumeWork();
  };

  const handleEndShift = async () => {
    if (!confirmEnd) {
      setConfirmEnd(true);
      setTimeout(() => setConfirmEnd(false), 3000);
      return;
    }
    await endShift();
    setConfirmEnd(false);
    if (showHistory) loadHistory();
  };

  return (
    <div className="flex flex-col items-center gap-6">
      {/* Mode badge */}
      <div
        className={cn(
          "px-4 py-1.5 rounded-full text-xs font-bold tracking-widest border transition-all",
          isWork && "bg-green-500/15 border-green-500/30 text-green-400",
          isRest && "bg-blue-500/15 border-blue-500/30 text-blue-400",
          isIdle && "bg-zinc-500/15 border-zinc-500/30 text-zinc-400"
        )}
      >
        {isWork ? (
          <span className="flex items-center gap-1.5"><Briefcase className="w-3.5 h-3.5" /> {t("work.mode.work")}</span>
        ) : isRest ? (
          <span className="flex items-center gap-1.5"><Coffee className="w-3.5 h-3.5" /> {t("work.mode.rest")}</span>
        ) : (
          t("work.mode.idle")
        )}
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
            stroke={ringColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={isIdle ? circumference : strokeDashoffset}
            style={{
              transition: "stroke-dashoffset 1s linear, stroke 0.3s ease",
              filter: !isIdle ? ringGlow : "none",
            }}
          />
        </svg>

        {/* Center */}
        <div className="flex flex-col items-center gap-1 z-10">
          <span
            className={cn(
              "font-mono tabular-nums text-zinc-800 dark:text-zinc-100 tracking-tight",
              activeElapsed >= 3600 ? "text-4xl" : "text-5xl"
            )}
          >
            {formatStopwatch(activeElapsed)}
          </span>
          {fullRotations > 0 && !isIdle && (
            <span className={cn(
              "text-xs",
              isWork ? "text-green-400/70" : "text-blue-400/70"
            )}>
              {t("work.fullHours", { count: fullRotations })}
            </span>
          )}
          {/* Secondary timer */}
          {hasActiveSession && (
            <span className="text-[11px] text-zinc-500 mt-1">
              {isWork ? (
                <>{t("work.restLabel", { duration: formatDuration(restElapsed) })}</>
              ) : isRest ? (
                <>{t("work.workLabel", { duration: formatDuration(workElapsed) })}</>
              ) : null}
            </span>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-4">
        {/* End shift */}
        {hasActiveSession && (
          <button
            onClick={handleEndShift}
            className={cn(
              "p-3 rounded-xl transition-all",
              confirmEnd
                ? "bg-red-500/20 text-red-400 ring-1 ring-red-500/30"
                : "text-zinc-400 hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            )}
            title={confirmEnd ? t("work.endShiftConfirm") : t("work.endShift")}
          >
            <Square className="w-5 h-5" />
          </button>
        )}

        {/* Play/Pause */}
        <button
          onClick={handlePlayPause}
          className={cn(
            "p-4 rounded-2xl text-white transition-all",
            isWork && "bg-green-500 hover:bg-green-600",
            isRest && "bg-blue-500 hover:bg-blue-600",
            isIdle && "bg-green-500 hover:bg-green-600"
          )}
          style={{
            boxShadow: isWork
              ? "0 0 16px rgba(34, 197, 94, 0.25)"
              : isRest
                ? "0 0 16px rgba(59, 130, 246, 0.25)"
                : "0 0 16px rgba(34, 197, 94, 0.15)",
          }}
        >
          {isWork ? (
            <Pause className="w-7 h-7" />
          ) : (
            <Play className="w-7 h-7 ml-0.5" />
          )}
        </button>

        {/* Spacer for layout balance */}
        {hasActiveSession ? (
          <div className="w-11" />
        ) : (
          <div className="w-11" />
        )}
      </div>

      {/* Shift summary */}
      {hasActiveSession && (
        <div className="flex items-center gap-4 text-sm">
          <span className="flex items-center gap-1.5 text-green-400/80">
            <Briefcase className="w-3.5 h-3.5" />
            {formatDuration(workElapsed)}
          </span>
          <span className="text-zinc-700">|</span>
          <span className="flex items-center gap-1.5 text-blue-400/80">
            <Coffee className="w-3.5 h-3.5" />
            {formatDuration(restElapsed)}
          </span>
        </div>
      )}

      {/* End shift confirmation text */}
      {confirmEnd && (
        <p className="text-xs text-red-400/80 animate-pulse">
          {t("work.endShiftConfirmText")}
        </p>
      )}

      {/* History toggle */}
      <button
        onClick={() => setShowHistory(!showHistory)}
        className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
      >
        {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        {t("work.history")}
      </button>

      {/* History list */}
      {showHistory && (
        <div className="w-full max-w-sm space-y-2">
          {loadingHistory ? (
            <div className="animate-pulse space-y-2">
              <div className="h-12 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
              <div className="h-12 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
            </div>
          ) : history.length === 0 ? (
            <p className="text-xs text-zinc-600 text-center py-3">
              {t("work.noSessions")}
            </p>
          ) : (
            history.map((day) => {
              const isExpanded = expandedDay === day.date;
              const daySessions = allSessions.filter((s) => s.date === day.date);

              return (
                <div key={day.date} className="space-y-1">
                  <button
                    onClick={() => setExpandedDay(isExpanded ? null : day.date)}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800/60 hover:bg-zinc-200 dark:hover:bg-zinc-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <ChevronRight
                        className={cn(
                          "w-3.5 h-3.5 text-zinc-500 transition-transform",
                          isExpanded && "rotate-90"
                        )}
                      />
                      <div className="text-left">
                        <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                          {formatDateLabel(day.date, { today: t("work.dateToday"), yesterday: t("work.dateYesterday") }, intlLocale)}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {t("work.sessionsCount", { count: day.sessions })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="flex items-center gap-1 text-green-400/80">
                        <Briefcase className="w-3 h-3" />
                        {formatDuration(day.totalWork)}
                      </span>
                      <span className="flex items-center gap-1 text-blue-400/80">
                        <Coffee className="w-3 h-3" />
                        {formatDuration(day.totalRest)}
                      </span>
                    </div>
                  </button>

                  {/* Individual sessions */}
                  {isExpanded && (
                    <div className="ml-5 space-y-1">
                      {daySessions.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/25 border border-zinc-200 dark:border-zinc-800/40"
                        >
                          <div className="flex items-center gap-3 text-xs">
                            <span className="text-zinc-400">
                              {formatTime(s.startedAt, intlLocale)}
                              {s.endedAt ? ` – ${formatTime(s.endedAt, intlLocale)}` : ""}
                            </span>
                            <span className="flex items-center gap-1 text-green-400/70">
                              <Briefcase className="w-2.5 h-2.5" />
                              {formatDuration(s.workSeconds)}
                            </span>
                            <span className="flex items-center gap-1 text-blue-400/70">
                              <Coffee className="w-2.5 h-2.5" />
                              {formatDuration(s.restSeconds)}
                            </span>
                          </div>
                          <button
                            onClick={async () => {
                              if (deletingId !== s.id) {
                                setDeletingId(s.id);
                                setTimeout(() => setDeletingId((prev) => prev === s.id ? null : prev), 3000);
                                return;
                              }
                              setDeletingId(null);
                              await fetch(`/api/timer/work/sessions?id=${s.id}`, { method: "DELETE" });
                              loadHistory();
                            }}
                            className={cn(
                              "p-1.5 rounded-lg transition-all",
                              deletingId === s.id
                                ? "bg-red-500/20 text-red-400 ring-1 ring-red-500/30"
                                : "text-zinc-600 hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            )}
                            title={deletingId === s.id ? t("work.deleteConfirm") : t("work.deleteSession")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
