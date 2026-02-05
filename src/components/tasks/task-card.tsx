"use client";

import { useState } from "react";
import { Check, GripVertical, Trash2, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Task } from "@/types";

interface TaskCardProps {
  task: Task;
  onToggle: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  isDragging?: boolean;
}

export function TaskCard({ task, onToggle, onDelete, isDragging }: TaskCardProps) {
  const [showDelete, setShowDelete] = useState(false);

  const priorityColors = {
    low: "border-l-green-500",
    medium: "border-l-yellow-500",
    high: "border-l-red-500",
  };

  return (
    <div
      className={cn(
        "group relative bg-white dark:bg-zinc-800 rounded-lg border-l-4 shadow-sm hover:shadow-md transition-all",
        priorityColors[task.priority],
        isDragging && "opacity-50 rotate-2 scale-105",
        task.completed && "opacity-60"
      )}
      onMouseEnter={() => setShowDelete(true)}
      onMouseLeave={() => setShowDelete(false)}
    >
      <div className="flex items-start gap-3 p-3">
        <button className="mt-1 cursor-move text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300">
          <GripVertical className="w-4 h-4" />
        </button>

        <button
          onClick={() => onToggle(task.id)}
          className={cn(
            "mt-1 flex-shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center transition-colors",
            task.completed
              ? "bg-primary-600 border-primary-600"
              : "border-zinc-300 dark:border-zinc-600 hover:border-primary-500"
          )}
        >
          {task.completed && <Check className="w-3 h-3 text-white" />}
        </button>

        <div className="flex-1 min-w-0">
          <p
            className={cn(
              "text-sm font-medium break-words line-clamp-2",
              task.completed
                ? "line-through text-zinc-500"
                : "text-zinc-900 dark:text-zinc-100"
            )}
            title={task.title}
          >
            {task.title}
          </p>
          {task.time && (
            <div className="flex items-center gap-1 mt-1 text-xs text-zinc-500">
              <Clock className="w-3 h-3 flex-shrink-0" />
              <span className="whitespace-nowrap">{task.time}</span>
            </div>
          )}
        </div>

        {showDelete && (
          <button
            onClick={() => onDelete(task.id)}
            className="flex-shrink-0 p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
