"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckSquare, Plus } from "lucide-react";
import type { TaskSummary } from "@/types";

interface TaskQuickCardProps {
  onAddTask: () => void;
  refreshKey?: number;
}

export function TaskQuickCard({ onAddTask, refreshKey }: TaskQuickCardProps) {
  const [summary, setSummary] = useState<TaskSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSummary();
  }, [refreshKey]);

  const loadSummary = async () => {
    try {
      const res = await fetch("/api/tasks/summary");
      const data = await res.json();
      setSummary(data);
    } catch (error) {
      console.error("Error loading task summary:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-4">
        <div className="animate-pulse">
          <div className="h-5 bg-zinc-200 dark:bg-zinc-700 rounded w-32 mb-3" />
          <div className="h-8 bg-zinc-200 dark:bg-zinc-700 rounded w-24" />
        </div>
      </Card>
    );
  }

  const progressPercentage = summary?.totalToday 
    ? (summary.completedToday / summary.totalToday) * 100 
    : 0;

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3 gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CheckSquare className="w-5 h-5 text-primary-600 dark:text-primary-400 flex-shrink-0" />
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">Tarefas</h3>
        </div>
        <button
          onClick={onAddTask}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex-shrink-0"
        >
          <Plus className="w-4 h-4 text-zinc-600 dark:text-zinc-400 flex-shrink-0" />
        </button>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-zinc-600 dark:text-zinc-400 whitespace-nowrap">Progresso</span>
          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            {summary?.completedToday || 0} / {summary?.totalToday || 0}
          </span>
        </div>

        <Progress value={progressPercentage} className="h-2" />

        <div className="grid grid-cols-2 gap-3 pt-2">
          <div className="min-w-0">
            <p className="text-xs text-zinc-500 whitespace-nowrap">Concluídas</p>
            <p className="text-lg font-semibold text-green-600 whitespace-nowrap">
              {summary?.completedToday || 0}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-zinc-500 whitespace-nowrap">Pendentes</p>
            <p className="text-lg font-semibold text-orange-600 whitespace-nowrap">
              {summary?.pendingToday || 0}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
