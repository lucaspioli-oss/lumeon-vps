"use client";

import { useEffect, useState, useCallback, useMemo, useTransition } from "react";
import { Header } from "@/components/layout";
import { Button, Card } from "@/components/ui";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { MONTHS } from "@/lib/constants";
import { ChevronLeft, ChevronRight, Check, Dot } from "lucide-react";
import type { Habit, Completion } from "@/types";

export default function MonthPage() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<Completion[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

  const loadData = useCallback(async () => {
    try {
      const [habitsRes, completionsRes] = await Promise.all([
        fetch("/api/habits"),
        fetch(`/api/completions?year=${year}&month=${month}`),
      ]);

      const habitsData = await habitsRes.json();
      const completionsData = await completionsRes.json();

      setHabits(habitsData);
      setCompletions(completionsData);
    } catch (error) {
      console.error("Error loading data:", error);
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Memoizar Map de completions para evitar recomputação
  const completionsMap = useMemo(() => {
    const map = new Map<string, boolean>();
    completions.forEach((c) => {
      map.set(`${c.habitId}-${c.date}`, true);
    });
    return map;
  }, [completions]);

  // Memoizar lista de dias
  const days = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);

  const handlePrevMonth = useCallback(() => {
    startTransition(() => {
      setCurrentDate(new Date(year, month - 1, 1));
    });
  }, [year, month]);

  const handleNextMonth = useCallback(() => {
    startTransition(() => {
      setCurrentDate(new Date(year, month + 1, 1));
    });
  }, [year, month]);

  const handleToggle = useCallback(async (habitId: string, day: number) => {
    const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dateObj = new Date(year, month, day);
    const isPast = dateObj < new Date(today.getFullYear(), today.getMonth(), today.getDate());

    if (isPast) {
      const confirmed = window.confirm("Editar conclusão para uma data passada?");
      if (!confirmed) return;
    }

    // Optimistic update
    const dateKey = `${habitId}-${date}`;
    const wasCompleted = completionsMap.has(dateKey);

    if (wasCompleted) {
      setCompletions(prev => prev.filter(c => !(c.habitId === habitId && c.date === date)));
    } else {
      setCompletions(prev => [...prev, { id: `temp-${Date.now()}`, habitId, date, createdAt: new Date() }]);
    }

    try {
      await fetch("/api/completions/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId, date }),
      });
    } catch (error) {
      console.error("Error toggling completion:", error);
      loadData(); // Rollback
    }
  }, [year, month, completionsMap, loadData]);

  // Usar Map para lookup O(1) em vez de .some() O(N)
  const isCompleted = useCallback((habitId: string, day: number) => {
    const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return completionsMap.has(`${habitId}-${date}`);
  }, [year, month, completionsMap]);

  const getWeekNumber = useCallback((day: number) => {
    const firstDay = new Date(year, month, 1).getDay();
    return Math.ceil((day + firstDay) / 7);
  }, [year, month]);

  const daysElapsed = isCurrentMonth ? today.getDate() : daysInMonth;
  const totalPossible = habits.length * daysElapsed;
  const totalCompleted = completions.length;
  const percentage = totalPossible > 0 ? (totalCompleted / totalPossible) * 100 : 0;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <>
      <Header title="Visualização Mensal" />

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={handlePrevMonth}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {MONTHS[month]} {year}
          </h2>
          <Button variant="ghost" size="sm" onClick={handleNextMonth}>
            <ChevronRight className="w-5 h-5" />
          </Button>
        </div>

        {habits.length > 0 ? (
          <Card className={cn("overflow-x-auto transition-opacity", isPending && "opacity-50")}>
            <div className="min-w-max">
              <div className="flex border-b border-zinc-200 dark:border-zinc-700">
                <div className="w-32 flex-shrink-0 p-2 bg-zinc-50 dark:bg-zinc-800/50 font-medium text-sm text-zinc-600 dark:text-zinc-400">
                  Habit
                </div>
                {days.map((day) => {
                  const isToday = isCurrentMonth && day === today.getDate();
                  const weekNum = getWeekNumber(day);
                  const showWeekDivider = day > 1 && getWeekNumber(day - 1) !== weekNum;

                  return (
                    <div
                      key={day}
                      className={cn(
                        "w-8 flex-shrink-0 p-1 text-center text-xs font-medium relative transition-colors",
                        isToday
                          ? "bg-gradient-to-b from-primary-500 to-primary-600 text-white font-bold shadow-lg"
                          : "text-zinc-500 bg-zinc-50 dark:bg-zinc-800/30",
                        showWeekDivider && !isToday && "border-l-2 border-zinc-300 dark:border-zinc-600"
                      )}
                    >
                      {day}
                      {isToday && (
                        <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2">
                          <Dot className="w-3 h-3 text-white fill-white" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {habits.map((habit) => (
                <div
                  key={habit.id}
                  className="flex border-b border-zinc-100 dark:border-zinc-800 last:border-b-0"
                >
                  <div className="w-32 flex-shrink-0 p-2 flex items-center gap-2 bg-zinc-50 dark:bg-zinc-800/50">
                    <span>{habit.icon}</span>
                    <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300 truncate">
                      {habit.name}
                    </span>
                  </div>
                  {days.map((day) => {
                    const completed = isCompleted(habit.id, day);
                    const isToday = isCurrentMonth && day === today.getDate();
                    const isFuture = isCurrentMonth && day > today.getDate();
                    const weekNum = getWeekNumber(day);
                    const showWeekDivider = day > 1 && getWeekNumber(day - 1) !== weekNum;

                    return (
                      <button
                        key={day}
                        onClick={() => !isFuture && handleToggle(habit.id, day)}
                        disabled={isFuture}
                        className={cn(
                          "w-8 h-8 flex-shrink-0 flex items-center justify-center transition-all relative",
                          completed
                            ? "bg-primary-500 text-white hover:bg-primary-600"
                            : "hover:bg-zinc-100 dark:hover:bg-zinc-800",
                          isToday && "ring-2 ring-inset ring-primary-500 bg-primary-50 dark:bg-primary-950/50",
                          isFuture && "opacity-30 cursor-not-allowed",
                          showWeekDivider && !isToday && "border-l-2 border-zinc-300 dark:border-zinc-600"
                        )}
                      >
                        {completed && <Check className="w-4 h-4" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <Card className="p-8 text-center">
            <p className="text-zinc-500">Nenhum hábito ainda. Adicione alguns hábitos para vê-los aqui!</p>
          </Card>
        )}

        <Card className="p-4">
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
            Monthly Summary
          </h3>
          <div className="grid grid-cols-3 gap-4 text-center mb-4">
            <div>
              <p className="text-2xl font-bold text-primary-600">{totalCompleted}</p>
              <p className="text-xs text-zinc-500">Completados</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-zinc-700 dark:text-zinc-300">
                {totalPossible}
              </p>
              <p className="text-xs text-zinc-500">Possível</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-primary-600">{Math.round(percentage)}%</p>
              <p className="text-xs text-zinc-500">Taxa de Sucesso</p>
            </div>
          </div>
          <Progress value={percentage} className="h-2" />
        </Card>
      </main>
    </>
  );
}
