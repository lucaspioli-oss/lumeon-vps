"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Card } from "@/components/ui/card";
import { Brain, Clock, Timer } from "lucide-react";

interface DailySummary {
  date: string;
  totalWork: number;
  totalRest: number;
  sessions: number;
}

// Formata um Date como YYYY-MM-DD usando os componentes locais (sem conversão UTC).
function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Soma `delta` dias a uma string YYYY-MM-DD preservando o calendário (sem UTC).
function addDaysToDateStr(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return localDateStr(new Date(y, m - 1, d + delta));
}

// Formata YYYY-MM-DD como "qui, 19 de jun" no idioma ativo (sem conversão UTC).
function formatFullDate(dateStr: string, locale: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const formatted = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function FocusScoreCard() {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const [dailySummary, setDailySummary] = useState<DailySummary[]>([]);
  const [serverToday, setServerToday] = useState<string | null>(null);
  const [pomodorosToday, setPomodorosToday] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [sessionsRes, pomodoroRes] = await Promise.all([
        fetch("/api/timer/work/sessions?days=7"),
        fetch("/api/timer/pomodoro"),
      ]);

      if (sessionsRes.ok) {
        const data = await sessionsRes.json();
        setDailySummary(data.dailySummary || []);
        if (data.today) setServerToday(data.today);
      }

      if (pomodoroRes.ok) {
        const data = await pomodoroRes.json();
        setPomodorosToday(data.completedToday || 0);
      }
    } catch {
      // Silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function formatTime(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  // "Hoje" do servidor — mesmo fuso usado para gravar WorkSession.date.
  // Fallback para a data local do navegador caso a API ainda não tenha respondido.
  const today = serverToday || localDateStr(new Date());
  const todayData = dailySummary.find((d) => d.date === today);
  const todayWork = todayData?.totalWork || 0;
  const todaySessions = todayData?.sessions || 0;

  // Max work for bar chart scaling
  const maxWork = Math.max(...dailySummary.map((d) => d.totalWork), 3600); // Min 1h for scale

  // Fill 7 days for chart — ancorado no "hoje" do servidor, sem conversão UTC
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const dateStr = addDaysToDateStr(today, -(6 - i));
    const dayData = dailySummary.find((s) => s.date === dateStr);
    const dayLabels = ["D", "S", "T", "Q", "Q", "S", "S"];
    const weekday = new Date(`${dateStr}T12:00:00`).getDay();
    return {
      date: dateStr,
      label: dayLabels[weekday],
      work: dayData?.totalWork || 0,
      rest: dayData?.totalRest || 0,
      sessions: dayData?.sessions || 0,
      isToday: dateStr === today,
    };
  });

  if (loading) {
    return (
      <Card className="p-4">
        <div className="animate-pulse">
          <div className="h-5 bg-zinc-200 dark:bg-zinc-700 rounded w-40 mb-4" />
          <div className="h-10 bg-zinc-200 dark:bg-zinc-700 rounded w-24 mb-4" />
          <div className="flex gap-1.5 h-16">
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="flex-1 bg-zinc-200 dark:bg-zinc-700 rounded-sm" />
            ))}
          </div>
        </div>
      </Card>
    );
  }

  const hasAnyData = dailySummary.length > 0 || pomodorosToday > 0;

  return (
    <Card className="p-4 overflow-visible">
      <div className="flex items-center gap-2 mb-3">
        <Brain className="w-5 h-5 text-primary-500" />
        <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{t("focusScore.title")}</h3>
      </div>

      {!hasAnyData ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400 text-center py-4">
          {t("focusScore.empty")}
        </p>
      ) : (
        <>
          {/* Today's stats */}
          <div className="flex items-center gap-4 mb-4">
            <div>
              <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">
                {formatTime(todayWork)}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("focusScore.today")}</p>
            </div>
            <div className="flex items-center gap-3 ml-auto">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-400" />
                <span className="text-sm font-medium text-zinc-600 dark:text-zinc-300">{todaySessions}</span>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">{t("focusScore.sessions")}</span>
              </div>
              {pomodorosToday > 0 && (
                <div className="flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5 text-red-400" />
                  <span className="text-sm font-medium text-zinc-600 dark:text-zinc-300">{pomodorosToday}</span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">{t("focusScore.pomos")}</span>
                </div>
              )}
            </div>
          </div>

          {/* 7-day bar chart */}
          <div className="flex items-end gap-1.5 h-16">
            {last7Days.map((day, i) => {
              const height = maxWork > 0 ? Math.max((day.work / maxWork) * 100, day.work > 0 ? 8 : 2) : 2;
              // Alinha o tooltip às pontas para não estourar a largura do card
              const tooltipAlign =
                i === 0
                  ? "left-0"
                  : i === last7Days.length - 1
                    ? "right-0"
                    : "left-1/2 -translate-x-1/2";
              return (
                <div key={day.date} className="group relative flex-1 flex flex-col items-center gap-1">
                  <div className="w-full flex items-end cursor-default" style={{ height: "48px" }}>
                    <div
                      className={`w-full rounded-sm transition-all group-hover:brightness-125 ${
                        day.isToday
                          ? "bg-primary-500"
                          : day.work > 0
                            ? "bg-primary-500/40"
                            : "bg-zinc-200 dark:bg-zinc-700"
                      }`}
                      style={{ height: `${height}%` }}
                    />
                  </div>
                  <span className={`text-[10px] ${
                    day.isToday ? "text-primary-400 font-bold" : "text-zinc-500 dark:text-zinc-500"
                  }`}>
                    {day.label}
                  </span>

                  {/* Tooltip de detalhes do dia (hover) */}
                  <div
                    className={`pointer-events-none absolute bottom-full mb-2 z-20 ${tooltipAlign} opacity-0 group-hover:opacity-100 transition-opacity duration-150`}
                  >
                    <div className="whitespace-nowrap rounded-lg border border-primary-500/30 bg-zinc-900/95 px-2.5 py-1.5 shadow-lg shadow-black/40 backdrop-blur-sm">
                      <p className="text-[11px] font-semibold text-zinc-100">
                        {formatFullDate(day.date, locale)}
                      </p>
                      {day.work > 0 ? (
                        <div className="mt-0.5 space-y-0.5">
                          <p className="text-[11px] text-primary-300">
                            {t("focusScore.focus")}:{" "}
                            <span className="font-semibold text-zinc-100">{formatTime(day.work)}</span>
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {day.sessions} {t("focusScore.sessions")}
                            {day.rest > 0 ? ` · ${t("focusScore.rest")} ${formatTime(day.rest)}` : ""}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-zinc-400">{t("focusScore.noActivity")}</p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Weekly total */}
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-700">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{t("focusScore.total7Days")}</span>
            <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              {formatTime(dailySummary.reduce((sum, d) => sum + d.totalWork, 0))}
            </span>
          </div>
        </>
      )}
    </Card>
  );
}
