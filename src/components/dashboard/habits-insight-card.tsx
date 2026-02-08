"use client";

import { Card } from "@/components/ui/card";
import { Target, TrendingUp, Flame } from "lucide-react";

interface HabitsInsightCardProps {
  completed: number;
  total: number;
  streak: number;
  bestStreak?: number;
}

export function HabitsInsightCard({ completed, total, streak, bestStreak }: HabitsInsightCardProps) {
  const percentage = total > 0 ? (completed / total) * 100 : 0;

  return (
    <Card className="p-4">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-primary-500" />
          <h3 className="font-semibold text-zinc-100">Hábitos Hoje</h3>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold text-zinc-100">{completed}</span>
          <span className="text-lg text-zinc-400">/ {total}</span>
        </div>

        <div className="relative h-2 bg-zinc-700 rounded-full overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary-500 to-rose-400 rounded-full transition-all duration-500"
            style={{ width: `${percentage}%` }}
          />
        </div>

        <div className="pt-2 border-t border-zinc-700 space-y-2">
          {streak > 0 && (
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-500" />
              <span className="text-sm text-zinc-400">Sequência Atual</span>
              <span className="text-sm font-bold text-orange-400 ml-auto">{streak} dias</span>
            </div>
          )}
          {bestStreak !== undefined && bestStreak > 0 && (
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-green-500" />
              <span className="text-sm text-zinc-400">Melhor Sequência</span>
              <span className="text-sm font-bold text-green-400 ml-auto">{bestStreak} dias</span>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
