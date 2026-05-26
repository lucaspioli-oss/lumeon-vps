"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { Button } from "@/components/ui/button";
import { X, CalendarClock, DollarSign, FileText, Pencil, Trash2, Check, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Reminder } from "@/types";

interface ReminderDetailModalProps {
  reminder: Reminder | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (reminder: Reminder) => void;
  onDelete: (id: string) => void;
  onResolve: (reminder: Reminder) => void;
}

type DueDateInfo = {
  labelKey: "detailOverdue" | "detailDueToday" | "detailDueTomorrow" | "detailDaysRemaining";
  labelParams?: Record<string, number>;
  color: string;
  bg: string;
  border: string;
};

function getDueDateInfo(dueDate: string): DueDateInfo {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate + "T00:00:00");
  const diffMs = due.getTime() - today.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const absDays = Math.abs(diffDays);
    return {
      labelKey: "detailOverdue",
      labelParams: { days: absDays },
      color: "text-red-400",
      bg: "bg-red-500/10",
      border: "border-red-500/20",
    };
  }
  if (diffDays === 0) {
    return {
      labelKey: "detailDueToday",
      color: "text-amber-400",
      bg: "bg-amber-500/10",
      border: "border-amber-500/20",
    };
  }
  if (diffDays === 1) {
    return {
      labelKey: "detailDueTomorrow",
      color: "text-amber-400",
      bg: "bg-amber-500/10",
      border: "border-amber-500/20",
    };
  }
  return {
    labelKey: "detailDaysRemaining",
    labelParams: { days: diffDays },
    color: "text-zinc-400",
    bg: "bg-zinc-100 dark:bg-zinc-800/50",
    border: "border-zinc-200 dark:border-zinc-700/50",
  };
}

export function ReminderDetailModal({
  reminder,
  isOpen,
  onClose,
  onEdit,
  onDelete,
  onResolve,
}: ReminderDetailModalProps) {
  const t = useTranslations("reminders");
  const tCommon = useTranslations("common");
  const intlLocale = useIntlLocale();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!isOpen || !reminder) return null;

  const dueDateInfo = reminder.dueDate ? getDueDateInfo(reminder.dueDate) : null;

  const formatCreatedDate = (date: Date | string) => {
    const d = new Date(date);
    return d.toLocaleDateString(intlLocale, {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  };

  const formatDueDate = (dateStr: string) => {
    const d = new Date(dateStr + "T00:00:00");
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
    onDelete(reminder.id);
    setConfirmDelete(false);
    onClose();
  };

  const handleClose = () => {
    setConfirmDelete(false);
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
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-zinc-800 dark:text-[#EDEDED] truncate pr-2">{reminder.title}</h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex-shrink-0"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Due date badge */}
          {reminder.dueDate && dueDateInfo && (
            <div className={cn("flex items-center gap-3 p-3 rounded-xl border", dueDateInfo.bg, dueDateInfo.border)}>
              <CalendarClock className={cn("w-5 h-5 flex-shrink-0", dueDateInfo.color)} />
              <div className="flex-1 min-w-0">
                <p className={cn("text-sm font-semibold", dueDateInfo.color)}>{t(dueDateInfo.labelKey, dueDateInfo.labelParams)}</p>
                <p className="text-xs text-zinc-500">{formatDueDate(reminder.dueDate)}</p>
              </div>
            </div>
          )}

          {/* Amount */}
          {reminder.amount && reminder.amount > 0 && (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/15">
              <DollarSign className="w-5 h-5 text-amber-400 flex-shrink-0" />
              <div>
                <p className="text-xs text-zinc-500">{t("valueLabel")}</p>
                <p className="text-sm font-bold text-amber-400">
                  R$ {reminder.amount.toFixed(2).replace(".", ",")}
                </p>
              </div>
            </div>
          )}

          {/* Note */}
          {reminder.note && (
            <div className="flex items-start gap-3 p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800/30 border border-zinc-200 dark:border-zinc-700/50">
              <FileText className="w-5 h-5 text-zinc-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-zinc-500 mb-1">{t("noteDetailLabel")}</p>
                <p className="text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">{reminder.note}</p>
              </div>
            </div>
          )}

          {/* Created date */}
          <p className="text-xs text-zinc-600">
            {t("createdAt", { date: formatCreatedDate(reminder.createdAt) })}
          </p>

          {/* Action buttons */}
          <div className="flex gap-2 pt-2">
            <Button
              onClick={() => onResolve(reminder)}
              size="sm"
              className="flex-1 gap-1.5 bg-green-600 hover:bg-green-700"
            >
              <Check className="w-3.5 h-3.5" />
              {t("resolve")}
            </Button>
            <Button
              onClick={() => {
                onEdit(reminder);
                handleClose();
              }}
              variant="secondary"
              size="sm"
              className="flex-1 gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              {tCommon("edit")}
            </Button>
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
                  {t("confirm")}
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  {tCommon("delete")}
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
