"use client";

import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Check, Clock, Flame, Undo2 } from "lucide-react";
import { PREDEFINED_TAGS, WEEKDAY_LABELS } from "@/lib/constants";
import type { HabitWithProgress } from "@/types";
import type { DragHandleProps } from "@/components/ui/sortable-list";

interface HabitCardProps {
  habit: HabitWithProgress;
  onToggle: (habitId: string, action: "increment" | "undo") => void;
  disabled?: boolean;
  serverDate?: string; // YYYY-MM-DD
  dragHandleProps?: DragHandleProps;
}

export function HabitCard({ habit, onToggle, disabled, serverDate, dragHandleProps }: HabitCardProps) {
  const t = useTranslations("habits");
  const completed = habit.completedThisMonth ?? 0;
  const progressPercentage = (completed / habit.monthlyGoal) * 100;
  const freq = habit.dailyFrequency ?? 1;
  const countToday = habit.completionCountToday ?? 0;
  const isMulti = freq > 1;
  const isPartial = isMulti && countToday > 0 && !habit.completedToday;

  // Monthly pace calculation
  const now = serverDate ? new Date(serverDate + "T12:00:00") : new Date();
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const expectedByNow = (habit.monthlyGoal / daysInMonth) * dayOfMonth;
  const monthPct = habit.monthlyGoal > 0 ? Math.round((completed / habit.monthlyGoal) * 100) : 0;
  const paceRatio = expectedByNow > 0 ? completed / expectedByNow : 1;
  // ahead/on-track = green, close = primary, behind = orange
  const paceColor = paceRatio >= 0.9 ? "green" : paceRatio >= 0.7 ? "primary" : "orange";
  const paceBarClass = paceColor === "green"
    ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.3)]"
    : paceColor === "orange"
      ? "bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.3)]"
      : undefined; // primary = default Progress color

  return (
    <Card
      className={cn(
        "overflow-hidden transition-all duration-300",
        habit.completedToday && "border-primary-300 dark:border-primary-700"
      )}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          {/* Drag handle + Icon and name */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {dragHandleProps && (
              <button
                {...dragHandleProps.listeners}
                {...dragHandleProps.attributes}
                className="touch-none cursor-grab active:cursor-grabbing p-2 -ml-1 text-zinc-400 dark:text-zinc-600 hover:text-zinc-600 dark:hover:text-zinc-400 transition-colors flex-shrink-0"
                aria-label={t("dragToReorder")}
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/></svg>
              </button>
            )}
            <span className={cn(
              "text-3xl flex-shrink-0 transition-transform duration-300",
              habit.completedToday && "scale-110"
            )}>
              {habit.icon}
            </span>
            <div className="min-w-0 flex-1">
              <h3
                className={cn(
                  "font-semibold truncate transition-colors text-base",
                  habit.completedToday
                    ? "text-primary-700 dark:text-primary-300"
                    : "text-zinc-900 dark:text-zinc-100"
                )}
                title={habit.name}
              >
                {habit.name}
              </h3>
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                <span className="text-xs text-zinc-500 whitespace-nowrap">
                  {Number.isInteger(completed) ? completed : completed.toFixed(1)}/{habit.monthlyGoal} · {monthPct}%
                </span>
                {isMulti && (
                  <span className="px-1.5 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900/30 text-xs text-primary-600 dark:text-primary-400 font-medium flex-shrink-0">
                    {countToday}/{freq}
                  </span>
                )}
                {habit.streak > 0 && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-900/30 flex-shrink-0">
                    <Flame className="w-3 h-3 text-orange-500 flex-shrink-0" />
                    <span className="text-xs font-bold text-orange-600 dark:text-orange-400">
                      {habit.streak}
                    </span>
                  </span>
                )}
                {habit.time && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 flex-shrink-0">
                    <Clock className="w-3 h-3 text-zinc-400" />
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {habit.time}
                    </span>
                  </span>
                )}
                {habit.weekdays && habit.weekdays.length < 7 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[10px] text-zinc-500 dark:text-zinc-400 flex-shrink-0">
                    {habit.weekdays.sort((a, b) => a - b).map((d) => WEEKDAY_LABELS.find((w) => w.value === d)?.short || "").join(" ")}
                  </span>
                )}
                {(() => {
                  const tagInfo = habit.tag ? PREDEFINED_TAGS.find((t) => t.id === habit.tag) : null;
                  return tagInfo ? (
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0"
                      style={{ backgroundColor: `${tagInfo.color}20`, color: tagInfo.color }}
                    >
                      {tagInfo.label}
                    </span>
                  ) : null;
                })()}
              </div>
            </div>
          </div>

          {/* Toggle button */}
          <button
            onClick={() => {
              // Don't allow incrementing beyond daily frequency
              if (habit.completedToday) return;
              onToggle(habit.id, "increment");
            }}
            disabled={disabled}
            className={cn(
              "flex-shrink-0 w-14 h-14 rounded-xl flex items-center justify-center transition-all duration-200",
              "focus:outline-none focus:ring-2 focus:ring-offset-2",
              "active:scale-95",
              habit.completedToday
                ? "bg-primary-500 text-white focus:ring-primary-500 shadow-lg shadow-primary-500/30 shadow-[0_0_12px_var(--glow-primary)]"
                : isPartial
                  ? "bg-primary-500/30 text-primary-300 ring-1 ring-primary-500/50 focus:ring-primary-500"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 hover:scale-105 focus:ring-zinc-500",
              disabled && "opacity-50 cursor-not-allowed"
            )}
          >
            {habit.completedToday ? (
              <Check className="w-7 h-7 animate-in zoom-in duration-200" />
            ) : isPartial ? (
              <span className="text-sm font-bold">{countToday}/{freq}</span>
            ) : (
              <div className="w-4 h-4 rounded-full border-2 border-current" />
            )}
          </button>
        </div>

        {/* Progress bar */}
        <div className="mt-3">
          <Progress value={progressPercentage} className="h-1.5" barClassName={paceBarClass} />
        </div>
      </div>

      {/* Undo strip — shows when there's any progress to undo */}
      {(isMulti ? countToday > 0 : habit.completedToday) && (
        <button
          onClick={() => onToggle(habit.id, "undo")}
          disabled={disabled}
          className="w-full py-3 px-5 bg-primary-50/50 dark:bg-primary-900/20 border-t border-primary-100 dark:border-primary-800/50 text-sm text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 hover:bg-primary-100/50 dark:hover:bg-primary-900/30 flex items-center justify-center gap-2 transition-colors whitespace-nowrap font-medium min-h-[48px]"
        >
          <Undo2 className="w-4 h-4 flex-shrink-0" />
          {isMulti ? t("undoWithCount", { count: countToday, total: freq }) : t("undo")}
        </button>
      )}
    </Card>
  );
}
