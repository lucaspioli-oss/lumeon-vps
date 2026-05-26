"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Flame, Trophy } from "lucide-react";
import { format, subDays, parseISO } from "date-fns";
import { useDateLocale } from "@/lib/hooks/use-date-locale";

interface MiniStreakHeatmapProps {
  streak: number;
  bestStreak?: number;
}

export function MiniStreakHeatmap({ streak, bestStreak }: MiniStreakHeatmapProps) {
  const t = useTranslations("dashboard");
  const dfLocale = useDateLocale();
  const [completionDays, setCompletionDays] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const fetchCompletions = useCallback(async () => {
    try {
      const today = new Date();
      const currentMonth = today.getMonth();
      const currentYear = today.getFullYear();

      // Fetch current + previous month
      const prevMonth = currentMonth === 0 ? 11 : currentMonth - 1;
      const prevYear = currentMonth === 0 ? currentYear - 1 : currentYear;

      const [currentRes, prevRes] = await Promise.all([
        fetch(`/api/completions?year=${currentYear}&month=${currentMonth}`),
        fetch(`/api/completions?year=${prevYear}&month=${prevMonth}`),
      ]);

      const days = new Set<string>();

      const processBatch = async (res: Response) => {
        if (res.ok) {
          const completions = await res.json();
          if (Array.isArray(completions)) {
            completions.forEach((c: { date: string }) => {
              days.add(c.date);
            });
          }
        }
      };

      await Promise.all([processBatch(currentRes), processBatch(prevRes)]);
      setCompletionDays(days);
    } catch {
      // Silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCompletions();
  }, [fetchCompletions]);

  // Generate last 60 days
  const days = useMemo(() => {
    const today = new Date();
    const result: { date: string; label: string }[] = [];
    for (let i = 59; i >= 0; i--) {
      const d = subDays(today, i);
      result.push({
        date: format(d, "yyyy-MM-dd"),
        label: format(d, "d MMM", { locale: dfLocale }),
      });
    }
    return result;
  }, [dfLocale]);

  // Week labels for axis
  const weekLabels = useMemo(() => {
    const labels: string[] = [];
    const today = new Date();
    for (let i = 56; i >= 0; i -= 7) {
      const d = subDays(today, i);
      labels.push(format(d, "d/M"));
    }
    return labels;
  }, []);

  if (loading) {
    return (
      <Card className="p-4">
        <div className="animate-pulse">
          <div className="h-5 bg-zinc-200 dark:bg-zinc-700 rounded w-36 mb-4" />
          <div className="grid grid-cols-10 gap-1">
            {Array.from({ length: 60 }).map((_, i) => (
              <div key={i} className="aspect-square rounded-sm bg-zinc-200 dark:bg-zinc-700" />
            ))}
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Flame className="w-5 h-5 text-orange-500" />
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{t("streakHeatmap.title")}</h3>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-orange-400" />
            <span className="text-sm font-bold text-orange-400">{streak}</span>
          </div>
          {bestStreak !== undefined && bestStreak > 0 && (
            <div className="flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5 text-yellow-400" />
              <span className="text-xs text-zinc-500 dark:text-zinc-400">{bestStreak}</span>
            </div>
          )}
        </div>
      </div>

      {/* Heatmap grid — 10 columns × 6 rows = 60 days */}
      <div className="grid grid-cols-10 gap-[3px]">
        {days.map((day) => {
          const isActive = completionDays.has(day.date);
          const isToday = day.date === format(new Date(), "yyyy-MM-dd");
          return (
            <div
              key={day.date}
              title={`${day.label}${isActive ? " ✓" : ""}`}
              className={`aspect-square rounded-sm transition-colors ${
                isActive
                  ? "bg-green-500 dark:bg-green-500"
                  : "bg-zinc-200 dark:bg-zinc-800"
              } ${isToday ? "ring-1 ring-primary-400" : ""}`}
            />
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-end gap-2 mt-2">
        <span className="text-[10px] text-zinc-500 dark:text-zinc-500">{t("streakHeatmap.less")}</span>
        <div className="w-3 h-3 rounded-sm bg-zinc-200 dark:bg-zinc-800" />
        <div className="w-3 h-3 rounded-sm bg-green-500/50" />
        <div className="w-3 h-3 rounded-sm bg-green-500" />
        <span className="text-[10px] text-zinc-500 dark:text-zinc-500">{t("streakHeatmap.more")}</span>
      </div>
    </Card>
  );
}
