"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Check, Clock, Undo2, Trash2, Pencil, Repeat, ChevronDown, ChevronUp } from "lucide-react";
import { PREDEFINED_TAGS } from "@/lib/constants";
import { TaskDetailModal } from "@/components/tasks/task-detail-modal";
import type { Task } from "@/types";
import type { DragHandleProps } from "@/components/ui/sortable-list";

interface TaskCardProps {
  task: Task;
  onToggle: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  onEdit?: (task: Task) => void;
  onSubtaskToggle?: (taskId: string, subtaskId: string) => void;
  disabled?: boolean;
  dragHandleProps?: DragHandleProps;
}

export function TaskCard({ task, onToggle, onDelete, onEdit, onSubtaskToggle, disabled, dragHandleProps }: TaskCardProps) {
  const t = useTranslations("tasks");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showSubtasks, setShowSubtasks] = useState(false);
  const [showDetail, setShowDetail] = useState(false);

  const priorityEmoji = {
    low: "🟢",
    medium: "🟡",
    high: "🔴",
  }[task.priority];

  const priorityLabel = t(`priority.${task.priority}`);

  const subtasks = task.subtasks || [];
  const completedSubtasks = subtasks.filter((s) => s.completed).length;
  const hasSubtasks = subtasks.length > 0;

  const tagInfo = task.tag ? PREDEFINED_TAGS.find((t) => t.id === task.tag) : null;

  return (
    <Card
      className={cn(
        "overflow-hidden transition-all duration-300",
        task.completed && "border-primary-300 dark:border-primary-700"
      )}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          {/* Drag handle + Icon and name */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {dragHandleProps && (
              <button
                {...dragHandleProps.listeners}
                {...dragHandleProps.attributes}
                className="touch-none cursor-grab active:cursor-grabbing p-1 -ml-1 text-zinc-400 dark:text-zinc-600 hover:text-zinc-600 dark:hover:text-zinc-400 transition-colors flex-shrink-0"
                aria-label={t("card.dragAria")}
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/></svg>
              </button>
            )}
            <span className={cn(
              "text-3xl flex-shrink-0 transition-transform duration-300",
              task.completed && "scale-110"
            )}>
              {priorityEmoji}
            </span>
            <div className="min-w-0 flex-1" onClick={() => setShowDetail(true)} role="button" tabIndex={0}>
              <h3
                className={cn(
                  "font-semibold line-clamp-2 transition-colors text-base",
                  task.completed
                    ? "text-primary-700 dark:text-primary-300 line-through"
                    : "text-zinc-900 dark:text-zinc-100"
                )}
                title={task.title}
              >
                {task.title}
              </h3>
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                <span className="text-xs text-zinc-500 whitespace-nowrap font-medium">
                  {priorityLabel}
                </span>
                {task.time && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 flex-shrink-0">
                    <Clock className="w-3 h-3 text-blue-500 flex-shrink-0" />
                    <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                      {task.time}
                    </span>
                  </span>
                )}
                {task.recurrence && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-900/30 flex-shrink-0">
                    <Repeat className="w-3 h-3 text-violet-500" />
                  </span>
                )}
                {hasSubtasks && (
                  <button
                    type="button"
                    onClick={() => setShowSubtasks(!showSubtasks)}
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 flex-shrink-0 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                  >
                    <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                      {completedSubtasks}/{subtasks.length}
                    </span>
                    {showSubtasks ? (
                      <ChevronUp className="w-3 h-3 text-zinc-400" />
                    ) : (
                      <ChevronDown className="w-3 h-3 text-zinc-400" />
                    )}
                  </button>
                )}
                {tagInfo && (
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0"
                    style={{ backgroundColor: `${tagInfo.color}20`, color: tagInfo.color }}
                  >
                    {tagInfo.label}
                  </span>
                )}
              </div>
              {task.description && !task.completed && (
                <p className="text-[11px] text-zinc-400 mt-1 line-clamp-1">
                  {task.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {/* Edit button */}
            {onEdit && !task.completed && (
              <button
                onClick={() => onEdit(task)}
                className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-primary-400 hover:bg-zinc-800 transition-all active:scale-95"
                title={t("card.editTask")}
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {/* Delete button */}
            {onDelete && (
              confirmDelete ? (
                <button
                  onClick={() => { onDelete(task.id); setConfirmDelete(false); }}
                  className="w-10 h-10 rounded-lg flex items-center justify-center bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-all active:scale-95"
                  title={t("card.confirmDelete")}
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              ) : (
                <button
                  onClick={() => setConfirmDelete(true)}
                  onBlur={() => setTimeout(() => setConfirmDelete(false), 200)}
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-red-400 hover:bg-zinc-800 transition-all active:scale-95"
                  title={t("card.deleteTask")}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}

            {/* Toggle button */}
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

        {/* Subtasks expandable */}
        {showSubtasks && hasSubtasks && (
          <div className="mt-3 space-y-1 pl-12">
            {subtasks.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onSubtaskToggle?.(task.id, st.id)}
                className="flex items-center gap-2 w-full text-left py-1 group"
              >
                <div
                  className={cn(
                    "w-4 h-4 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0",
                    st.completed
                      ? "bg-primary-500 border-primary-500"
                      : "border-zinc-400 group-hover:border-primary-400"
                  )}
                >
                  {st.completed && <Check className="w-3 h-3 text-white" />}
                </div>
                <span
                  className={cn(
                    "text-sm truncate",
                    st.completed
                      ? "text-zinc-400 line-through"
                      : "text-zinc-600 dark:text-zinc-300"
                  )}
                >
                  {st.text}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Progress bar */}
        <div className="mt-3">
          <Progress
            value={hasSubtasks ? (subtasks.length > 0 ? (completedSubtasks / subtasks.length) * 100 : 0) : (task.completed ? 100 : 0)}
            className="h-1.5"
          />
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
          {t("card.undo")}
        </button>
      )}

      {/* Detail modal */}
      <TaskDetailModal
        task={task}
        isOpen={showDetail}
        onClose={() => setShowDetail(false)}
        onEdit={onEdit}
        onDelete={onDelete}
        onToggle={onToggle}
        onSubtaskToggle={onSubtaskToggle}
      />
    </Card>
  );
}
