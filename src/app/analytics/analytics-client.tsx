"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout/header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { MONTHS } from "@/lib/constants";
import { TrendingUp, TrendingDown, AlertTriangle, CheckCircle, Flame } from "lucide-react";
import type { Habit, UserStats } from "@/types";

interface HabitProgress extends Habit {
  completed: number;
  expectedPace: number;
  isOnTrack: boolean;
}

interface AnalyticsData {
  totalPossible: number;
  totalCompleted: number;
  percentage: number;
  dailyCounts: Record<string, number>;
  habitsAtRisk: HabitProgress[];
  habitsOnTrack: HabitProgress[];
}

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  const loadData = useCallback(async () => {
    try {
      const [habitsRes, completionsRes, statsRes] = await Promise.all([
        fetch("/api/habits"),
        fetch(`/api/completions?year=${year}&month=${month}`),
        fetch("/api/stats"),
      ]);

      const habits: Habit[] = await habitsRes.json();
      const completions = await completionsRes.json();
      const statsData = await statsRes.json();

      // Calculate analytics
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const today = new Date();
      const daysElapsed = today.getDate();

      const totalPossible = habits.length * daysElapsed;
      const totalCompleted = completions.filter((c: any) => {
        const habit = habits.find((h: Habit) => h.id === c.habitId);
        const freq = habit?.dailyFrequency ?? 1;
        return (c.count ?? 1) >= freq;
      }).length;
      const percentage = totalPossible > 0 ? (totalCompleted / totalPossible) * 100 : 0;

      // Daily counts — only fully done
      const dailyCounts: Record<string, number> = {};
      for (let day = 1; day <= daysElapsed; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        dailyCounts[dateStr] = completions.filter((c: any) => {
          if (c.date !== dateStr) return false;
          const habit = habits.find((h: Habit) => h.id === c.habitId);
          const freq = habit?.dailyFrequency ?? 1;
          return (c.count ?? 1) >= freq;
        }).length;
      }

      // Habit progress — only fully done days
      const habitProgress = habits.map((habit) => {
        const freq = habit.dailyFrequency ?? 1;
        const completed = completions.filter((c: any) => c.habitId === habit.id && (c.count ?? 1) >= freq).length;
        const expectedPace = Math.round((habit.monthlyGoal / daysInMonth) * daysElapsed);
        return {
          ...habit,
          completed,
          expectedPace,
          isOnTrack: completed >= expectedPace * 0.8,
        };
      });

      setAnalytics({
        totalPossible,
        totalCompleted,
        percentage,
        dailyCounts,
        habitsAtRisk: habitProgress.filter((h) => !h.isOnTrack),
        habitsOnTrack: habitProgress.filter((h) => h.isOnTrack),
      });
      setStats(statsData);
    } catch (error) {
      console.error("Error loading analytics:", error);
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading || !analytics) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="dot-spinner">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="dot-spinner__dot" style={{ animationDelay: `${i * 0.15}s`, transform: `rotate(${i * 45}deg) translateY(-18px)` }} />
          ))}
        </div>
      </div>
    );
  }

  // Simple chart data
  const dailyData = Object.entries(analytics.dailyCounts);
  const maxCount = Math.max(...Object.values(analytics.dailyCounts), 1);

  return (
    <>
      <Header title="Análises" />

      <main className="max-w-md lg:max-w-5xl mx-auto px-4 lg:px-6 py-6 mb-20">
        {/* Top row: Visão Geral + Chart side by side on desktop */}
        <div className="space-y-6 lg:grid lg:grid-cols-2 lg:gap-6 lg:space-y-0 mb-6">
          {/* Monthly - Visão Geral */}
          <Card className="p-4">
            <h2 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
              {MONTHS[month]} - Visão Geral
            </h2>

            <div className="grid grid-cols-3 gap-4 text-center mb-4">
              <div>
                <p className="text-2xl font-bold text-primary-600">
                  {Math.round(analytics.percentage)}%
                </p>
                <p className="text-xs text-zinc-500">Completados</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-zinc-700 dark:text-zinc-300">
                  {analytics.totalCompleted}
                </p>
                <p className="text-xs text-zinc-500">Total Feito</p>
              </div>
              <div className="flex flex-col items-center">
                <div className="flex items-center gap-1">
                  <Flame className="w-5 h-5 text-orange-500" />
                  <p className="text-2xl font-bold text-orange-500">{stats?.globalStreak ?? 0}</p>
                </div>
                <p className="text-xs text-zinc-500">Melhor Sequência</p>
              </div>
            </div>

            <Progress value={analytics.percentage} className="h-2" />
          </Card>

          {/* Daily Trend Chart */}
          <Card className="p-4">
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
              Conclusões Diárias
            </h3>
            <div className="flex items-end gap-1 h-32">
              {dailyData.map(([date, count], index) => {
                const height = (count / maxCount) * 100;
                const day = parseInt(date.split("-")[2]);
                return (
                  <div key={date} className="flex-1 flex flex-col items-center gap-1">
                    <div
                      className="w-full bg-primary-500 rounded-t transition-all"
                      style={{ height: `${Math.max(height, 4)}%` }}
                    />
                    {index % 5 === 0 && (
                      <span className="text-[10px] text-zinc-500">{day}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Bottom row: Risk + On Track side by side on desktop */}
        <div className="space-y-6 lg:grid lg:grid-cols-2 lg:gap-6 lg:space-y-0">
          {/* Hábitos em Risco */}
          {analytics.habitsAtRisk.length > 0 && (
            <Card className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle className="w-5 h-5 text-yellow-500" />
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Hábitos em Risco
                </h3>
              </div>
              <div className="space-y-3">
                {analytics.habitsAtRisk.map((habit) => (
                  <div key={habit.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span>{habit.icon}</span>
                      <span className="text-sm text-zinc-700 dark:text-zinc-300">
                        {habit.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="warning">
                        {habit.completed}/{habit.expectedPace}
                      </Badge>
                      <TrendingDown className="w-4 h-4 text-red-500" />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Habits on Track */}
          {analytics.habitsOnTrack.length > 0 && (
            <Card className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle className="w-5 h-5 text-green-500" />
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                  On Track
                </h3>
              </div>
              <div className="space-y-3">
                {analytics.habitsOnTrack.map((habit) => (
                  <div key={habit.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span>{habit.icon}</span>
                      <span className="text-sm text-zinc-700 dark:text-zinc-300">
                        {habit.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="success">
                        {habit.completed}/{habit.expectedPace}
                      </Badge>
                      <TrendingUp className="w-4 h-4 text-green-500" />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </main>
    </>
  );
}
