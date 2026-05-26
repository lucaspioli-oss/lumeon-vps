"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { TaskCard } from "./task-card";
import { Plus } from "lucide-react";
import { format, startOfWeek, addDays } from "date-fns";
import { useDateLocale } from "@/lib/hooks/use-date-locale";
import type { Task } from "@/types";

interface WeekViewProps {
  onAddTask: (date: string) => void;
  refreshKey?: number;
}

export function WeekView({ onAddTask, refreshKey }: WeekViewProps) {
  const t = useTranslations("tasks");
  const dfLocale = useDateLocale();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  const today = new Date();
  const weekStart = startOfWeek(today, { weekStartsOn: 0 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  useEffect(() => {
    loadTasks();
  }, [refreshKey]);

  const loadTasks = async () => {
    try {
      const weekStartStr = format(weekStart, "yyyy-MM-dd");
      const weekEndStr = format(addDays(weekStart, 6), "yyyy-MM-dd");
      
      const res = await fetch(`/api/tasks?week=${format(today, "yyyy")}-W${format(today, "II")}`);
      const data = await res.json();
      setTasks(data);
    } catch (error) {
      console.error("Error loading tasks:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleTask = async (taskId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...task,
          completed: !task.completed,
        }),
      });

      if (res.ok) {
        loadTasks();
      }
    } catch (error) {
      console.error("Error toggling task:", error);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      loadTasks();
    } catch (error) {
      console.error("Error deleting task:", error);
    }
  };

  const getTasksForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return tasks
      .filter((t) => t.date === dateStr)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  };

  const isToday = (date: Date) => {
    return format(date, "yyyy-MM-dd") === format(today, "yyyy-MM-dd");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="dot-spinner">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="dot-spinner__dot" style={{ animationDelay: `${i * 0.15}s`, transform: `rotate(${i * 45}deg) translateY(-18px)` }} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-4">
      {weekDays.map((day) => {
        const dayTasks = getTasksForDate(day);
        const completedCount = dayTasks.filter((t) => t.completed).length;

        return (
          <div
            key={day.toISOString()}
            className={`bg-zinc-50 dark:bg-surface-card rounded-lg p-4 min-h-[200px] max-h-[500px] overflow-y-auto ${
              isToday(day) ? "ring-2 ring-primary-500" : ""
            }`}
          >
            <div className="flex items-center justify-between mb-4 gap-2">
              <div className="min-w-0 flex-1">
                <h3
                  className={`text-sm font-bold truncate ${
                    isToday(day)
                      ? "text-primary-600 dark:text-primary-400"
                      : "text-zinc-900 dark:text-zinc-100"
                  }`}
                >
                  {format(day, "EEE", { locale: dfLocale })}
                </h3>
                <p className="text-xs text-zinc-500 whitespace-nowrap">{format(day, "dd/MM")}</p>
              </div>
              <button
                onClick={() => onAddTask(format(day, "yyyy-MM-dd"))}
                className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors flex-shrink-0"
              >
                <Plus className="w-4 h-4 text-zinc-600 dark:text-zinc-400 flex-shrink-0" />
              </button>
            </div>

            {dayTasks.length > 0 && (
              <div className="mb-3 text-xs text-zinc-500 whitespace-nowrap">
                {t("week.completedCount", { completed: completedCount, total: dayTasks.length })}
              </div>
            )}

            <div className="space-y-2">
              {dayTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onToggle={handleToggleTask}
                  onDelete={handleDeleteTask}
                />
              ))}
            </div>

            {dayTasks.length === 0 && (
              <div className="flex items-center justify-center h-32 text-zinc-400 text-sm">
                {t("week.empty")}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
