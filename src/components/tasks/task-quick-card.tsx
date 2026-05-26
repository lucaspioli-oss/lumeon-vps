"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckSquare, Plus, Circle, CheckCircle2 } from "lucide-react";

interface TaskItem {
  id: string;
  title: string;
  priority: string;
  completed: boolean;
}

interface TaskQuickCardProps {
  tasks?: TaskItem[];
  onAddTask: () => void;
  onToggleTask?: (taskId: string) => void;
  refreshKey?: number;
}

const PRIORITY_CLASS: Record<string, string> = {
  high: "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400",
  medium: "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400",
  low: "bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400",
};

export function TaskQuickCard({ tasks, onAddTask, onToggleTask }: TaskQuickCardProps) {
  const t = useTranslations("tasks");
  const { pending, completed, total } = useMemo(() => {
    if (!tasks) return { pending: [], completed: [], total: 0 };
    const completedTasks = tasks.filter((t) => t.completed);
    const pendingTasks = tasks.filter((t) => !t.completed);
    return { pending: pendingTasks, completed: completedTasks, total: tasks.length };
  }, [tasks]);

  const progressPercentage = total > 0 ? (completed.length / total) * 100 : 0;
  const displayTasks = pending.slice(0, 3);

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3 gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <CheckSquare className="w-5 h-5 text-primary-600 dark:text-primary-400 flex-shrink-0" />
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{t("quick.title")}</h3>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 flex-shrink-0">
            {completed.length}/{total}
          </span>
        </div>
        <button
          onClick={onAddTask}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex-shrink-0"
        >
          <Plus className="w-4 h-4 text-zinc-600 dark:text-zinc-400 flex-shrink-0" />
        </button>
      </div>

      <Progress value={progressPercentage} className="h-2 mb-3" />

      {total === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400 text-center py-2">
          {t("quick.empty")}
        </p>
      ) : pending.length === 0 ? (
        <div className="flex items-center gap-2 py-2">
          <CheckCircle2 className="w-4 h-4 text-green-500" />
          <span className="text-sm text-green-600 dark:text-green-400 font-medium">{t("quick.allDone")}</span>
        </div>
      ) : (
        <div className="space-y-1.5">
          {displayTasks.map((task) => {
            const badgeClass = PRIORITY_CLASS[task.priority];
            return (
              <div
                key={task.id}
                className="flex items-center gap-2 py-1.5 group"
              >
                <button
                  onClick={() => onToggleTask?.(task.id)}
                  className="flex-shrink-0 text-zinc-400 hover:text-primary-400 transition-colors"
                >
                  <Circle className="w-4 h-4" />
                </button>
                <span className="text-sm text-zinc-700 dark:text-zinc-300 truncate flex-1">
                  {task.title}
                </span>
                {badgeClass && (
                  <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${badgeClass} flex-shrink-0`}>
                    {t(`priority.${task.priority}`)}
                  </span>
                )}
              </div>
            );
          })}
          {pending.length > 3 && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 pl-6">
              {t("quick.morePending", { count: pending.length - 3 })}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
