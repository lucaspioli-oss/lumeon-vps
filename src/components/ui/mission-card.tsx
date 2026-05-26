"use client";

import { useTranslations } from "next-intl";
import { Card } from "./card";
import { Button } from "./button";
import { Play, Square, CheckCircle2, Target, Flame, TrendingUp, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface MissionCardProps {
  status: "pending" | "active" | "completed";
  completedHabits: number;
  totalHabits: number;
  globalStreak: number;
  onCheckIn: () => void;
  onCheckOut: () => void;
  onUndoCheckout?: () => void;
  onCancelCheckIn?: () => void;
  todayDisplay: string;
}

export function MissionCard({
  status,
  completedHabits,
  totalHabits,
  globalStreak,
  onCheckIn,
  onCheckOut,
  onUndoCheckout,
  onCancelCheckIn,
  todayDisplay,
}: MissionCardProps) {
  const t = useTranslations("ui");
  const percentage = totalHabits > 0 ? (completedHabits / totalHabits) * 100 : 0;
  const isPending = status === "pending";
  const isActive = status === "active";
  const isCompleted = status === "completed";

  return (
    <Card
      className={cn(
        "relative overflow-hidden border-2 transition-all",
        isActive && "border-primary-500 shadow-[0_0_16px_var(--glow-primary)] neon-breathe",
        isCompleted && "border-green-500",
        isPending && "border-zinc-300 dark:border-zinc-700"
      )}
    >
      {/* Background decoration */}
      <div className="absolute inset-0 opacity-5">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary-500 rounded-full blur-3xl" />
      </div>

      <div className="relative p-6 lg:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3 mb-2">
              <Target className={cn(
                "w-7 h-7 lg:w-6 lg:h-6 flex-shrink-0",
                isActive && "text-primary-600",
                isCompleted && "text-green-600",
                isPending && "text-zinc-400"
              )} />
              <h2 className="text-2xl lg:text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {isPending && t("missionCard.titlePending")}
                {isActive && t("missionCard.titleActive")}
                {isCompleted && t("missionCard.titleCompleted")}
              </h2>
            </div>
            <p className="text-base lg:text-sm text-zinc-500 ml-10 lg:ml-0">{todayDisplay}</p>
          </div>

          {globalStreak > 0 && (
            <div className="flex items-center gap-2.5 px-4 py-2 lg:px-3 lg:py-1.5 bg-orange-100 dark:bg-orange-900/30 rounded-full flex-shrink-0">
              <Flame className="w-6 h-6 lg:w-5 lg:h-5 text-orange-500 flex-shrink-0" />
              <div className="text-right">
                <p className="text-xs text-orange-600 dark:text-orange-400 font-medium whitespace-nowrap">{t("missionCard.streak")}</p>
                <p className="text-xl lg:text-lg font-bold text-orange-600 dark:text-orange-400 whitespace-nowrap">{globalStreak}</p>
              </div>
            </div>
          )}
        </div>

        {/* Status & Progress */}
        <div className="space-y-4">
          {isActive && (
            <>
              <div className="flex items-center justify-between text-base lg:text-sm gap-3">
                <span className="text-zinc-600 dark:text-zinc-400 whitespace-nowrap">{t("missionCard.todayProgress")}</span>
                <span className="font-bold lg:font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap text-lg lg:text-base">
                  {t("missionCard.habitsProgress", { completed: completedHabits, total: totalHabits })}
                </span>
              </div>
              <div className="relative h-3.5 lg:h-3 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
                <div
                  className={cn(
                    "absolute inset-y-0 left-0 rounded-full transition-all duration-500",
                    percentage === 100
                      ? "bg-green-500"
                      : "bg-primary-500"
                  )}
                  style={{ width: `${percentage}%` }}
                />
              </div>
              {percentage === 100 && (
                <div className="flex items-center gap-2.5 text-green-600 dark:text-green-400 p-3 lg:p-0 bg-green-50 dark:bg-green-900/20 lg:bg-transparent rounded-lg">
                  <CheckCircle2 className="w-5 h-5 lg:w-4 lg:h-4 flex-shrink-0" />
                  <span className="text-base lg:text-sm font-medium break-words">{t("missionCard.allHabitsDone")}</span>
                </div>
              )}
            </>
          )}

          {isCompleted && (
            <div className="flex items-center gap-4 p-4 lg:p-3 border-2 border-green-500 rounded-xl lg:rounded-lg">
              <CheckCircle2 className="w-7 h-7 lg:w-6 lg:h-6 text-green-600 dark:text-green-400 flex-shrink-0" />
              <div className="min-w-0">
                <p className="font-bold lg:font-semibold text-green-700 dark:text-green-300 text-base lg:text-sm">{t("missionCard.dayDone")}</p>
                <p className="text-base lg:text-sm text-green-600 dark:text-green-400 leading-relaxed lg:leading-snug">{t("missionCard.youRocked")}</p>
              </div>
            </div>
          )}

          {isPending && (
            <div className="flex items-center gap-4 p-4 lg:p-3 bg-zinc-100 dark:bg-zinc-800 rounded-xl lg:rounded-lg">
              <TrendingUp className="w-7 h-7 lg:w-6 lg:h-6 text-zinc-500 flex-shrink-0" />
              <div>
                <p className="font-bold lg:font-semibold text-zinc-700 dark:text-zinc-300 text-base lg:text-sm">{t("missionCard.readyToStart")}</p>
                <p className="text-base lg:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed lg:leading-snug">
                  {t("missionCard.habitsWaiting", { count: totalHabits })}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* CTA */}
        <div>
          {isPending && (
            <Button onClick={onCheckIn} size="lg" className="w-full gap-3 text-lg lg:text-base font-semibold shadow-lg py-4 lg:py-3 min-h-[56px] lg:min-h-0">
              <Play className="w-6 h-6 lg:w-5 lg:h-5" />
              {t("missionCard.startDay")}
            </Button>
          )}

          {isActive && (
            <div className="space-y-2">
              <Button
                onClick={onCheckOut}
                size="lg"
                variant="secondary"
                className="w-full gap-3 text-lg lg:text-base font-semibold shadow-lg py-4 lg:py-3 min-h-[56px] lg:min-h-0"
              >
                <Square className="w-6 h-6 lg:w-5 lg:h-5" />
                {t("missionCard.finishDay")}
              </Button>
              {onCancelCheckIn && (
                <Button
                  onClick={onCancelCheckIn}
                  size="sm"
                  variant="ghost"
                  className="w-full gap-2 text-sm text-zinc-500 dark:text-zinc-500 hover:text-red-500 dark:hover:text-red-400"
                >
                  <Undo2 className="w-4 h-4" />
                  {t("missionCard.cancelCheckIn")}
                </Button>
              )}
            </div>
          )}

          {isCompleted && onUndoCheckout && (
            <Button
              onClick={onUndoCheckout}
              size="lg"
              variant="ghost"
              className="w-full gap-3 text-lg lg:text-base font-medium border-2 border-dashed border-zinc-300 dark:border-zinc-600 hover:border-primary-500 dark:hover:border-primary-500 hover:bg-primary-50 dark:hover:bg-primary-900/20 py-4 lg:py-3 min-h-[56px] lg:min-h-0"
            >
              <Play className="w-6 h-6 lg:w-5 lg:h-5" />
              {t("missionCard.notFinishedYet")}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
