"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Check, Clock, Undo2, Trash2 } from "lucide-react";
import type { Task } from "@/types";

interface TaskCardProps {
  task: Task;
  onToggle: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  disabled?: boolean;
}

export function TaskCard({ task, onToggle, onDelete, disabled }: TaskCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Emoji de prioridade
  const priorityEmoji = {
    low: "🟢",
    medium: "🟡",
    high: "🔴",
  }[task.priority];

  const priorityLabel = {
    low: "Baixa",
    medium: "Média",
    high: "Alta",
  }[task.priority];

  return (
    <Card
      className={cn(
        "overflow-hidden transition-all duration-300",
        task.completed && "border-primary-300 dark:border-primary-700"
      )}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          {/* Icon and name */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <span className={cn(
              "text-3xl flex-shrink-0 transition-transform duration-300",
              task.completed && "scale-110"
            )}>
              {priorityEmoji}
            </span>
            <div className="min-w-0 flex-1">
              <h3
                className={cn(
                  "font-semibold truncate transition-colors text-base",
                  task.completed
                    ? "text-primary-700 dark:text-primary-300 line-through"
                    : "text-zinc-900 dark:text-zinc-100"
                )}
                title={task.title}
              >
                {task.title}
              </h3>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <span className="text-sm text-zinc-500 whitespace-nowrap font-medium">
                  {priorityLabel}
                </span>
                {task.time && (
                  <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-100 dark:bg-blue-900/30 flex-shrink-0">
                    <Clock className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                      {task.time}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Delete button */}
            {onDelete && (
              confirmDelete ? (
                <button
                  onClick={() => { onDelete(task.id); setConfirmDelete(false); }}
                  className="w-10 h-10 rounded-lg flex items-center justify-center bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-all active:scale-95"
                  title="Confirmar exclusão"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              ) : (
                <button
                  onClick={() => setConfirmDelete(true)}
                  onBlur={() => setTimeout(() => setConfirmDelete(false), 200)}
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-red-400 hover:bg-zinc-800 transition-all active:scale-95"
                  title="Excluir tarefa"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}

            {/* Toggle button - Larger for mobile */}
            <button
              onClick={() => onToggle(task.id)}
              disabled={disabled}
              className={cn(
                "flex-shrink-0 w-14 h-14 rounded-xl flex items-center justify-center transition-all duration-200",
                "focus:outline-none focus:ring-2 focus:ring-offset-2",
                "active:scale-95",
                task.completed
                  ? "bg-primary-500 text-white focus:ring-primary-500 shadow-lg shadow-primary-500/30 shadow-[0_0_12px_var(--glow-primary)]"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 hover:scale-105 focus:ring-zinc-500",
                disabled && "opacity-50 cursor-not-allowed"
              )}
            >
              {task.completed ? (
                <Check className="w-7 h-7 animate-in zoom-in duration-200" />
              ) : (
                <div className="w-4 h-4 rounded-full border-2 border-current" />
              )}
            </button>
          </div>
        </div>

        {/* Progress bar - sempre em 0% ou 100% para tarefas */}
        <div className="mt-4">
          <Progress value={task.completed ? 100 : 0} className="h-2" />
        </div>
      </div>

      {/* Undo strip */}
      {task.completed && (
        <button
          onClick={() => onToggle(task.id)}
          disabled={disabled}
          className="w-full py-3 px-5 bg-primary-50/50 dark:bg-primary-900/20 border-t border-primary-100 dark:border-primary-800/50 text-sm text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 hover:bg-primary-100/50 dark:hover:bg-primary-900/30 flex items-center justify-center gap-2 transition-colors whitespace-nowrap font-medium min-h-[48px]"
        >
          <Undo2 className="w-4 h-4 flex-shrink-0" />
          Desfazer
        </button>
      )}
    </Card>
  );
}
