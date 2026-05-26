"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { Button } from "@/components/ui/button";
import { X, Clock, Repeat, Check, Trash2, Pencil, AlertTriangle, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import { PREDEFINED_TAGS } from "@/lib/constants";
import type { Task } from "@/types";

interface TaskDetailModalProps {
  task: Task | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (task: Task) => void;
  onDelete?: (id: string) => void;
  onToggle: (id: string) => void;
  onSubtaskToggle?: (taskId: string, subtaskId: string) => void;
}

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export function TaskDetailModal({
  task,
  isOpen,
  onClose,
  onEdit,
  onDelete,
  onToggle,
  onSubtaskToggle,
}: TaskDetailModalProps) {
  const t = useTranslations("tasks");
  const intlLocale = useIntlLocale();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!isOpen || !task) return null;

  const RECURRENCE_LABELS: Record<string, string> = {
    daily: t("recurrence.daily"),
    weekly: t("recurrence.weekly"),
    monthly: t("recurrence.monthly"),
  };

  const priorityConfig = {
    low: { emoji: "\u{1F7E2}", label: t("priority.low"), color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/20" },
    medium: { emoji: "\u{1F7E1}", label: t("priority.medium"), color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/20" },
    high: { emoji: "\u{1F534}", label: t("priority.high"), color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/20" },
  }[task.priority];

  const subtasks = task.subtasks || [];
  const completedSubtasks = subtasks.filter((s) => s.completed).length;
  const hasSubtasks = subtasks.length > 0;
  const tagInfo = task.tag ? PREDEFINED_TAGS.find((t) => t.id === task.tag) : null;

  const formatCreatedDate = (date: Date | string) => {
    const d = new Date(date);
    return d.toLocaleDateString(intlLocale, {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  };

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    onDelete?.(task.id);
    setConfirmDelete(false);
    onClose();
  };

  const handleClose = () => {
    setConfirmDelete(false);
    onClose();
  };

  const handleToggle = () => {
    onToggle(task.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-md p-6 animate-in slide-in-from-bottom duration-300 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <span className="text-2xl flex-shrink-0 mt-0.5">{priorityConfig.emoji}</span>
            <h2 className={cn(
              "text-lg font-bold leading-snug",
              task.completed
                ? "text-primary-400 line-through"
                : "text-zinc-800 dark:text-[#EDEDED]"
            )}>
              {task.title}
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex-shrink-0"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Priority badge */}
          <div className={cn("flex items-center gap-3 p-3 rounded-xl border", priorityConfig.bg, priorityConfig.border)}>
            <span className="text-lg flex-shrink-0">{priorityConfig.emoji}</span>
            <div>
              <p className="text-xs text-zinc-500">{t("detail.priority")}</p>
              <p className={cn("text-sm font-semibold", priorityConfig.color)}>{priorityConfig.label}</p>
            </div>
          </div>

          {/* Time */}
          {task.time && (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-blue-500/5 border border-blue-500/15">
              <Clock className="w-5 h-5 text-blue-400 flex-shrink-0" />
              <div>
                <p className="text-xs text-zinc-500">{t("detail.time")}</p>
                <p className="text-sm font-bold text-blue-400">{task.time}</p>
              </div>
            </div>
          )}

          {/* Recurrence */}
          {task.recurrence && (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-violet-500/5 border border-violet-500/15">
              <Repeat className="w-5 h-5 text-violet-400 flex-shrink-0" />
              <div>
                <p className="text-xs text-zinc-500">{t("detail.recurrence")}</p>
                <p className="text-sm font-semibold text-violet-400">
                  {RECURRENCE_LABELS[task.recurrence.type] || task.recurrence.type}
                  {task.recurrence.weekdays && task.recurrence.weekdays.length > 0 && (
                    <span className="text-xs text-zinc-500 ml-2">
                      ({task.recurrence.weekdays.sort((a, b) => a - b).map(d => t(`weekdays.${WEEKDAY_KEYS[d]}`)).join(", ")})
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Tag */}
          {tagInfo && (
            <div className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-700/50 bg-zinc-100 dark:bg-zinc-800/30">
              <div
                className="w-3 h-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: tagInfo.color }}
              />
              <div>
                <p className="text-xs text-zinc-500">{t("detail.tag")}</p>
                <p className="text-sm font-semibold" style={{ color: tagInfo.color }}>{tagInfo.label}</p>
              </div>
            </div>
          )}

          {/* Description */}
          {task.description && (
            <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800/30 border border-zinc-200 dark:border-zinc-700/50">
              <p className="text-xs text-zinc-500 mb-1">{t("detail.description")}</p>
              <p className="text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">{task.description}</p>
            </div>
          )}

          {/* Subtasks */}
          {hasSubtasks && (
            <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800/30 border border-zinc-200 dark:border-zinc-700/50">
              <div className="flex items-center gap-2 mb-2">
                <ListChecks className="w-4 h-4 text-zinc-500" />
                <p className="text-xs text-zinc-500">{t("detail.subtasks", { completed: completedSubtasks, total: subtasks.length })}</p>
              </div>
              <div className="space-y-1.5">
                {subtasks.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSubtaskToggle?.(task.id, st.id)}
                    className="flex items-center gap-2 w-full text-left py-1.5 group"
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
                        "text-sm",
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
            </div>
          )}

          {/* Created date */}
          <p className="text-xs text-zinc-600">
            {t("detail.createdAt", { date: formatCreatedDate(task.createdAt) })}
          </p>

          {/* Action buttons */}
          <div className="flex gap-2 pt-2">
            <Button
              onClick={handleToggle}
              size="sm"
              className={cn(
                "flex-1 gap-1.5",
                task.completed
                  ? "bg-zinc-600 hover:bg-zinc-700"
                  : "bg-green-600 hover:bg-green-700"
              )}
            >
              <Check className="w-3.5 h-3.5" />
              {task.completed ? t("detail.undo") : t("detail.complete")}
            </Button>
            {onEdit && !task.completed && (
              <Button
                onClick={() => {
                  onEdit(task);
                  handleClose();
                }}
                variant="secondary"
                size="sm"
                className="flex-1 gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                {t("detail.edit")}
              </Button>
            )}
            {onDelete && (
              <Button
                onClick={handleDelete}
                variant="secondary"
                size="sm"
                className={cn(
                  "gap-1.5",
                  confirmDelete
                    ? "bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30"
                    : "text-zinc-400"
                )}
              >
                {confirmDelete ? (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t("detail.confirm")}
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    {t("detail.delete")}
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
