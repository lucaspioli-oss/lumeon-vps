"use client";

import { Card } from "@/components/ui";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Check, Flame, Undo2 } from "lucide-react";
import type { HabitWithProgress } from "@/types";

interface HabitCardProps {
  habit: HabitWithProgress;
  onToggle: (habitId: string) => void;
  disabled?: boolean;
}

export function HabitCard({ habit, onToggle, disabled }: HabitCardProps) {
  const progressPercentage = (habit.completedThisMonth / habit.monthlyGoal) * 100;

  return (
    <Card
      className={cn(
        "overflow-hidden transition-all duration-300",
        habit.completedToday && "border-primary-300 dark:border-primary-700"
      )}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-4">
          {/* Icon and name */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <span className={cn(
              "text-2xl flex-shrink-0 transition-transform duration-300",
              habit.completedToday && "scale-110"
            )}>
              {habit.icon}
            </span>
            <div className="min-w-0 flex-1">
              <h3
                className={cn(
                  "font-semibold truncate transition-colors",
                  habit.completedToday
                    ? "text-primary-700 dark:text-primary-300"
                    : "text-zinc-900 dark:text-zinc-100"
                )}
                title={habit.name}
              >
                {habit.name}
              </h3>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className="text-sm text-zinc-500 whitespace-nowrap">
                  {habit.completedThisMonth}/{habit.monthlyGoal}
                </span>
                {habit.streak > 0 && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-900/30 flex-shrink-0">
                    <Flame className="w-3.5 h-3.5 text-orange-500 flex-shrink-0" />
                    <span className="text-xs font-semibold text-orange-600 dark:text-orange-400 whitespace-nowrap">
                      {habit.streak}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Toggle button */}
          <button
            onClick={() => onToggle(habit.id)}
            disabled={disabled}
            className={cn(
              "flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-200",
              "focus:outline-none focus:ring-2 focus:ring-offset-2",
              "active:scale-95",
              habit.completedToday
                ? "bg-primary-500 text-white focus:ring-primary-500 shadow-lg shadow-primary-500/30"
                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 hover:scale-105 focus:ring-zinc-500",
              disabled && "opacity-50 cursor-not-allowed"
            )}
          >
            {habit.completedToday ? (
              <Check className="w-6 h-6 animate-in zoom-in duration-200" />
            ) : (
              <div className="w-3 h-3 rounded-full border-2 border-current" />
            )}
          </button>
        </div>

        {/* Progress bar */}
        <div className="mt-3">
          <Progress value={progressPercentage} className="h-1.5" />
        </div>
      </div>

      {/* Undo strip */}
      {habit.completedToday && (
        <button
          onClick={() => onToggle(habit.id)}
          disabled={disabled}
          className="w-full py-2 px-4 bg-primary-50/50 dark:bg-primary-900/20 border-t border-primary-100 dark:border-primary-800/50 text-sm text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 hover:bg-primary-100/50 dark:hover:bg-primary-900/30 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Undo2 className="w-4 h-4 flex-shrink-0" />
          Desfazer
        </button>
      )}
    </Card>
  );
}
