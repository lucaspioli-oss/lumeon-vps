"use client";

import { Flame, TrendingUp, Weight, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface TrainingStatsCardProps {
  weekSessions: number;
  weekGoal: number;
  currentStreak: number;
  totalSessions: number;
  totalVolume?: number;
  bestExercise?: string | null;
}

function formatVolume(kg: number) {
  if (kg >= 1000) return `${(kg / 1000).toFixed(1)}t`;
  return `${Math.round(kg)}kg`;
}

export function TrainingStatsCard({
  weekSessions,
  weekGoal,
  currentStreak,
  totalSessions,
  totalVolume,
  bestExercise,
}: TrainingStatsCardProps) {
  const t = useTranslations("training");
  const progress = weekGoal > 0 ? Math.min(weekSessions / weekGoal, 1) : 0;
  const isGoalMet = weekSessions >= weekGoal;

  return (
    <div className="bg-white dark:bg-surface-card rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
      {/* Weekly progress */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-zinc-400">
            {t("stats.thisWeek")}
          </span>
          <span
            className={cn(
              "text-sm font-bold",
              isGoalMet ? "text-green-400" : "text-zinc-100"
            )}
          >
            {t("stats.workoutsCount", { count: weekSessions, goal: weekGoal })}
          </span>
        </div>

        {/* Progress bar */}
        <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-500",
              isGoalMet
                ? "bg-gradient-to-r from-green-500 to-green-400"
                : "bg-gradient-to-r from-primary-600 to-primary-400"
            )}
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>

      {/* Stats row */}
      <div className="flex items-center gap-4">
        {/* Streak */}
        <div className="flex items-center gap-1.5">
          <div
            className={cn(
              "w-7 h-7 rounded-lg flex items-center justify-center",
              currentStreak > 0
                ? "bg-orange-500/15 text-orange-400"
                : "bg-zinc-800 text-zinc-600"
            )}
          >
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-zinc-100">{currentStreak}</p>
            <p className="text-[10px] text-zinc-500">
              {currentStreak === 1 ? t("stats.week") : t("stats.weeks")}
            </p>
          </div>
        </div>

        {/* Divider */}
        <div className="h-8 w-px bg-zinc-800" />

        {/* Total sessions */}
        <div className="flex items-center gap-1.5">
          <div className="w-7 h-7 rounded-lg bg-primary-500/15 flex items-center justify-center">
            <TrendingUp className="w-4 h-4 text-primary-400" />
          </div>
          <div>
            <p className="text-sm font-bold text-zinc-100">{totalSessions}</p>
            <p className="text-[10px] text-zinc-500">
              {totalSessions === 1 ? t("stats.totalSession") : t("stats.totalSessions")}
            </p>
          </div>
        </div>
      </div>

      {/* Volume + Best Exercise row */}
      {(totalVolume != null && totalVolume > 0) || bestExercise ? (
        <div className="flex items-center gap-4 mt-3 pt-3 border-t border-zinc-800">
          {totalVolume != null && totalVolume > 0 && (
            <div className="flex items-center gap-1.5">
              <div className="w-7 h-7 rounded-lg bg-blue-500/15 flex items-center justify-center">
                <Weight className="w-4 h-4 text-blue-400" />
              </div>
              <div>
                <p className="text-sm font-bold text-zinc-100">
                  {formatVolume(totalVolume)}
                </p>
                <p className="text-[10px] text-zinc-500">{t("stats.weeklyVolume")}</p>
              </div>
            </div>
          )}

          {totalVolume != null && totalVolume > 0 && bestExercise && (
            <div className="h-8 w-px bg-zinc-800" />
          )}

          {bestExercise && (
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-amber-500/15 flex items-center justify-center flex-shrink-0">
                <Star className="w-4 h-4 text-amber-400" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-zinc-100 truncate">
                  {bestExercise}
                </p>
                <p className="text-[10px] text-zinc-500">{t("stats.mostTrained")}</p>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
