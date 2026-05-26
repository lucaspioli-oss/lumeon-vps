"use client";

import { useEffect, useState, useMemo } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Target, CheckCircle2, UtensilsCrossed, Droplets, ListChecks } from "lucide-react";
import type { HabitWithProgress, Completion, Day } from "@/types";

interface TaskItem {
  id: string;
  completed: boolean;
}

interface DailyScoreCardProps {
  habits: HabitWithProgress[];
  tasks: TaskItem[];
  completionsToday: Completion[];
  day: Day | null;
  waterRefreshKey?: number;
  mealRefreshKey?: number;
}

interface CategoryScore {
  label: string;
  score: number;
  weight: number;
  icon: React.ReactNode;
  color: string;
}

export function DailyScoreCard({ habits, tasks, completionsToday, day, waterRefreshKey, mealRefreshKey }: DailyScoreCardProps) {
  const t = useTranslations("dashboard");
  const [waterData, setWaterData] = useState<{ milliliters: number; goalMl: number } | null>(null);
  const [mealsCount, setMealsCount] = useState<number | null>(null);

  useEffect(() => {
    async function fetchWater() {
      try {
        const [waterRes, settingsRes] = await Promise.all([
          fetch("/api/water"),
          fetch("/api/settings"),
        ]);
        if (waterRes.ok && settingsRes.ok) {
          const water = await waterRes.json();
          const settings = await settingsRes.json();
          setWaterData({
            milliliters: water.milliliters || 0,
            goalMl: settings.waterGoalMl || 2500,
          });
        }
      } catch {}
    }
    fetchWater();
  }, [waterRefreshKey]);

  useEffect(() => {
    async function fetchMeals() {
      try {
        const res = await fetch("/api/meals/summary");
        if (res.ok) {
          const data = await res.json();
          setMealsCount(data.mealsToday ?? data.totalMeals ?? 0);
        }
      } catch {}
    }
    fetchMeals();
  }, [mealRefreshKey]);

  const categories = useMemo<CategoryScore[]>(() => {
    // Habits: % of habits completed today
    const habitsTotal = habits.length;
    const habitsCompleted = habits.filter((h) => h.completedToday).length;
    const habitsScore = habitsTotal > 0 ? habitsCompleted / habitsTotal : 0;

    // Tasks: % of tasks completed
    const tasksTotal = tasks.length;
    const tasksCompleted = tasks.filter((t) => t.completed).length;
    const tasksScore = tasksTotal > 0 ? tasksCompleted / tasksTotal : (day?.status === "active" ? 1 : 0);

    // Meals: out of 4 meals target
    const mealsTarget = 4;
    const mealsScore = mealsCount !== null ? Math.min(mealsCount / mealsTarget, 1) : 0;

    // Water: progress toward goal
    const waterScore = waterData ? Math.min(waterData.milliliters / waterData.goalMl, 1) : 0;

    return [
      { label: t("dailyScore.habits"), score: habitsScore, weight: 0.4, icon: <CheckCircle2 className="w-3.5 h-3.5" />, color: "text-primary-400" },
      { label: t("dailyScore.tasks"), score: tasksScore, weight: 0.25, icon: <ListChecks className="w-3.5 h-3.5" />, color: "text-blue-400" },
      { label: t("dailyScore.meals"), score: mealsScore, weight: 0.2, icon: <UtensilsCrossed className="w-3.5 h-3.5" />, color: "text-orange-400" },
      { label: t("dailyScore.water"), score: waterScore, weight: 0.15, icon: <Droplets className="w-3.5 h-3.5" />, color: "text-cyan-400" },
    ];
  }, [habits, tasks, mealsCount, waterData, day, t]);

  const totalScore = Math.round(categories.reduce((sum, c) => sum + c.score * c.weight, 0) * 100);

  // SVG ring
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (totalScore / 100) * circumference;

  const scoreColor = totalScore >= 80 ? "text-green-400" : totalScore >= 50 ? "text-yellow-400" : "text-orange-400";
  const strokeColor = totalScore >= 80 ? "#4ade80" : totalScore >= 50 ? "#facc15" : "#fb923c";

  if (!day || day.status === "pending") {
    return (
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Target className="w-5 h-5 text-primary-500" />
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{t("dailyScore.title")}</h3>
        </div>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 text-center py-4">
          {t("dailyScore.checkInToStart")}
        </p>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-4">
        <Target className="w-5 h-5 text-primary-500" />
        <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">Score do Dia</h3>
      </div>

      {/* Circular ring + score */}
      <div className="flex justify-center mb-4">
        <div className="relative w-32 h-32">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
            <circle
              cx="60" cy="60" r={radius}
              fill="none"
              strokeWidth="8"
              className="stroke-zinc-200 dark:stroke-zinc-700"
            />
            <circle
              cx="60" cy="60" r={radius}
              fill="none"
              strokeWidth="8"
              stroke={strokeColor}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: "stroke-dashoffset 0.8s ease-out" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-3xl font-black ${scoreColor}`}>{totalScore}</span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">/ 100</span>
          </div>
        </div>
      </div>

      {/* Category breakdown */}
      <div className="space-y-2">
        {categories.map((cat) => {
          const pct = Math.round(cat.score * 100);
          return (
            <div key={cat.label} className="flex items-center gap-2">
              <span className={`${cat.color} flex-shrink-0`}>{cat.icon}</span>
              <span className="text-xs text-zinc-600 dark:text-zinc-400 w-16 flex-shrink-0">{cat.label}</span>
              <div className="flex-1 h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${pct}%`, backgroundColor: strokeColor }}
                />
              </div>
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 w-8 text-right">{pct}%</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
