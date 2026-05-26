"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { TrendingUp, AlertTriangle } from "lucide-react";
import type { HabitWithProgress } from "@/types";

interface WeeklyPulseBannerProps {
  habits: HabitWithProgress[];
  serverDate?: string; // YYYY-MM-DD
}

export function WeeklyPulseBanner({ habits, serverDate }: WeeklyPulseBannerProps) {
  const t = useTranslations("habits");

  if (habits.length === 0) return null;

  const now = serverDate ? new Date(serverDate + "T12:00:00") : new Date();
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const weekNumber = Math.ceil(dayOfMonth / 7);

  // Calculate overall pace: sum of actual vs sum of expected
  let totalActual = 0;
  let totalExpected = 0;

  habits.forEach((h) => {
    totalActual += h.completedThisMonth;
    totalExpected += (h.monthlyGoal / daysInMonth) * dayOfMonth;
  });

  const overallPct = totalExpected > 0 ? Math.round((totalActual / totalExpected) * 100) : 100;
  const isOnTrack = overallPct >= 85;

  // Total month progress (not pace)
  let totalGoal = 0;
  habits.forEach((h) => { totalGoal += h.monthlyGoal; });
  const monthPct = totalGoal > 0 ? Math.round((totalActual / totalGoal) * 100) : 0;

  const behindMessage = overallPct >= 70
    ? t("behindNearly")
    : overallPct >= 50
      ? t("behindFocus")
      : t("behindEveryDay");

  return (
    <div className={cn(
      "px-4 py-3 rounded-xl text-sm font-medium transition-colors space-y-2",
      isOnTrack
        ? "bg-green-950/30 border border-green-800/30 text-green-400"
        : "bg-orange-950/30 border border-orange-800/30 text-orange-400"
    )}>
      <div className="flex items-center gap-2.5">
        {isOnTrack ? (
          <TrendingUp className="w-4 h-4 flex-shrink-0" />
        ) : (
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
        )}
        <span className="truncate">
          {t("weekLabel", { week: weekNumber })} · {t("paceLabel", { pct: overallPct })} ·{" "}
          {isOnTrack ? t("onTrack") : behindMessage}
        </span>
      </div>
      <div className="flex items-center gap-2.5">
        <div className="flex-1 h-[5px] rounded-full bg-black/20 overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-500",
              isOnTrack
                ? "bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.3)]"
                : "bg-orange-400 shadow-[0_0_6px_rgba(251,146,60,0.3)]"
            )}
            style={{ width: `${Math.min(monthPct, 100)}%` }}
          />
        </div>
        <span className="text-xs tabular-nums font-bold flex-shrink-0 opacity-80">{monthPct}%</span>
      </div>
    </div>
  );
}
