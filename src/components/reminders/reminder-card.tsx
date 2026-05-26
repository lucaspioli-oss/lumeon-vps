"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Bell, Plus, Check, Trash2, DollarSign, History, RotateCcw, CalendarClock, AlertTriangle } from "lucide-react";
import type { Reminder } from "@/types";
import { ReminderDetailModal } from "./reminder-detail-modal";
import { ReminderForm } from "./reminder-form";
import { emitBadgeUnlock } from "@/lib/badge-events";

interface ReminderCardProps {
  onAdd: () => void;
  onResolveWithAmount?: (amount: number, title: string) => void;
  onXpGain?: (xp: number, coins: number, leveledUp: boolean, newLevel: number, newTitle: string) => void;
  refreshKey?: number;
}

function formatDueDateShort(dueDate: string, intlLocale: string) {
  const d = new Date(dueDate + "T00:00:00");
  return d.toLocaleDateString(intlLocale, { day: "2-digit", month: "short" }).replace(".", "");
}

type DueBadge = {
  labelKey: "dueOverdue" | "dueToday" | "dueTomorrow" | "dueInDays";
  labelParams?: Record<string, number>;
  sub: string;
  className: string;
  urgent: boolean;
  accentClass: string;
};

function getDueDateBadge(dueDate: string, intlLocale: string): DueBadge {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate + "T00:00:00");
  const diffMs = due.getTime() - today.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  const dateStr = formatDueDateShort(dueDate, intlLocale);

  if (diffDays < 0) {
    const absDays = Math.abs(diffDays);
    return {
      labelKey: "dueOverdue",
      labelParams: { days: absDays },
      sub: dateStr,
      className: "bg-red-500/15 text-red-400",
      urgent: true,
      accentClass: "border-l-red-500/60",
    };
  }
  if (diffDays === 0) {
    return {
      labelKey: "dueToday",
      sub: dateStr,
      className: "bg-amber-500/15 text-amber-400",
      urgent: true,
      accentClass: "border-l-amber-500/60",
    };
  }
  if (diffDays === 1) {
    return {
      labelKey: "dueTomorrow",
      sub: dateStr,
      className: "bg-amber-500/15 text-amber-400",
      urgent: true,
      accentClass: "border-l-amber-500/40",
    };
  }
  if (diffDays <= 3) {
    return {
      labelKey: "dueInDays",
      labelParams: { days: diffDays },
      sub: dateStr,
      className: "bg-amber-500/10 text-amber-400/80",
      urgent: false,
      accentClass: "border-l-amber-500/25",
    };
  }
  if (diffDays <= 7) {
    return {
      labelKey: "dueInDays",
      labelParams: { days: diffDays },
      sub: dateStr,
      className: "bg-primary-500/10 text-primary-400",
      urgent: false,
      accentClass: "border-l-primary-500/25",
    };
  }
  return {
    labelKey: "dueInDays",
    labelParams: { days: diffDays },
    sub: dateStr,
    className: "bg-zinc-200/60 dark:bg-zinc-800/50 text-zinc-600 dark:text-zinc-400",
    urgent: false,
    accentClass: "",
  };
}

export function ReminderCard({ onAdd, onResolveWithAmount, onXpGain, refreshKey }: ReminderCardProps) {
  const t = useTranslations("reminders");
  const intlLocale = useIntlLocale();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [historyItems, setHistoryItems] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResolveId, setConfirmResolveId] = useState<string | null>(null);

  // Detail modal
  const [selectedReminder, setSelectedReminder] = useState<Reminder | null>(null);
  const [showDetail, setShowDetail] = useState(false);

  // Edit modal
  const [editReminder, setEditReminder] = useState<Reminder | null>(null);
  const [showEditForm, setShowEditForm] = useState(false);

  const loadReminders = useCallback(async () => {
    try {
      const res = await fetch("/api/reminders");
      if (res.ok) {
        setReminders(await res.json());
      }
    } catch (error) {
      console.error("Error loading reminders:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/reminders?history=true");
      if (res.ok) {
        setHistoryItems(await res.json());
      }
    } catch (error) {
      console.error("Error loading history:", error);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadReminders();
  }, [loadReminders, refreshKey]);

  useEffect(() => {
    if (showHistory) loadHistory();
  }, [showHistory, loadHistory, refreshKey]);

  const handleResolve = async (reminder: Reminder) => {
    if (reminder.amount && reminder.amount > 0 && confirmResolveId !== reminder.id) {
      setConfirmResolveId(reminder.id);
      return;
    }

    setReminders(prev => prev.filter(r => r.id !== reminder.id));
    setConfirmResolveId(null);
    setShowDetail(false);

    try {
      const res = await fetch(`/api/reminders/${reminder.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved: true }),
      });

      const data = await res.json();

      if (data.xp && onXpGain) {
        onXpGain(data.xp, data.coins, data.leveledUp, data.newLevel, data.newTitle);
      }
      if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);

      if (showHistory) loadHistory();
    } catch (error) {
      console.error("Error resolving reminder:", error);
      loadReminders();
    }
  };

  const handleResolveAndRegister = async (reminder: Reminder) => {
    setReminders(prev => prev.filter(r => r.id !== reminder.id));
    setConfirmResolveId(null);

    try {
      const res = await fetch(`/api/reminders/${reminder.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved: true }),
      });

      const data = await res.json();

      if (data.xp && onXpGain) {
        onXpGain(data.xp, data.coins, data.leveledUp, data.newLevel, data.newTitle);
      }
      if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);

      if (onResolveWithAmount && reminder.amount) {
        onResolveWithAmount(reminder.amount, reminder.title);
      }

      if (showHistory) loadHistory();
    } catch (error) {
      console.error("Error resolving reminder:", error);
      loadReminders();
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }

    setReminders(prev => prev.filter(r => r.id !== id));
    setConfirmDeleteId(null);

    try {
      await fetch(`/api/reminders/${id}`, { method: "DELETE" });
      if (showHistory) loadHistory();
    } catch (error) {
      console.error("Error deleting reminder:", error);
      loadReminders();
    }
  };

  const handleDeleteFromDetail = async (id: string) => {
    setReminders(prev => prev.filter(r => r.id !== id));

    try {
      await fetch(`/api/reminders/${id}`, { method: "DELETE" });
      if (showHistory) loadHistory();
    } catch (error) {
      console.error("Error deleting reminder:", error);
      loadReminders();
    }
  };

  const handleRestore = async (id: string) => {
    setHistoryItems(prev => prev.filter(r => r.id !== id));

    try {
      await fetch(`/api/reminders/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restore: true }),
      });
      loadReminders();
    } catch (error) {
      console.error("Error restoring reminder:", error);
      loadHistory();
    }
  };

  const handleEditSuccess = () => {
    loadReminders();
    if (showHistory) loadHistory();
  };

  const formatDate = (dateStr: string | Date | null | undefined) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString(intlLocale, {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const urgentCount = reminders.filter(r => {
    if (!r.dueDate) return false;
    const badge = getDueDateBadge(r.dueDate, intlLocale);
    return badge.urgent;
  }).length;

  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-surface-skeleton rounded-xl" />
            <div className="flex-1">
              <div className="h-5 bg-surface-skeleton rounded w-28 mb-1.5" />
              <div className="h-3 bg-surface-skeleton rounded w-20" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="h-14 bg-surface-skeleton rounded-xl" />
            <div className="h-14 bg-surface-skeleton rounded-xl" />
          </div>
        </div>
      </Card>
    );
  }

  return (
    <>
      <Card className="p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 gap-2">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="relative flex-shrink-0 w-10 h-10 rounded-xl bg-primary-900/25 flex items-center justify-center">
              <Bell className="w-5 h-5 text-primary-400 flex-shrink-0" />
              {urgentCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4.5 h-4.5 flex items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white ring-2 ring-surface-card">
                  {urgentCount}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{t("title")}</h3>
              {reminders.length > 0 && (
                <p className="text-xs text-zinc-500 dark:text-[#8A8F98]">
                  {t("pending", { count: reminders.length })}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => setShowHistory(!showHistory)}
              className={cn(
                "p-2 rounded-xl transition-all flex-shrink-0",
                showHistory
                  ? "bg-primary-500/15 text-primary-400"
                  : "hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-400"
              )}
              title={t("history")}
            >
              <History className="w-4.5 h-4.5" />
            </button>
            <button
              onClick={onAdd}
              className="p-2 rounded-xl hover:bg-primary-500/15 hover:text-primary-400 text-zinc-500 transition-all flex-shrink-0"
              title={t("newReminderTooltip")}
            >
              <Plus className="w-5 h-5 flex-shrink-0" />
            </button>
          </div>
        </div>

        {/* Lista ativa */}
        {reminders.length === 0 ? (
          <div className="text-center py-6">
            <div className="w-12 h-12 rounded-2xl bg-primary-900/20 flex items-center justify-center mx-auto mb-3">
              <Bell className="w-6 h-6 text-primary-500/40" />
            </div>
            <p className="text-sm text-zinc-400 mb-1">{t("allClear")}</p>
            <p className="text-xs text-zinc-600 mb-3">{t("noPending")}</p>
            <button
              onClick={onAdd}
              className="inline-flex items-center gap-1.5 text-sm text-primary-400 hover:text-primary-300 font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {t("createReminder")}
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            {reminders.map((reminder) => {
              const badge = reminder.dueDate ? getDueDateBadge(reminder.dueDate, intlLocale) : null;

              return (
                <div key={reminder.id}>
                  <div
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800/40 group cursor-pointer transition-all hover:bg-zinc-50 dark:hover:bg-surface-skeleton/50",
                      badge?.accentClass ? `border-l-2 ${badge.accentClass}` : "border-l-2 border-l-transparent"
                    )}
                    onClick={() => {
                      setSelectedReminder(reminder);
                      setShowDetail(true);
                    }}
                  >
                    {/* Circular check button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleResolve(reminder);
                      }}
                      className="flex-shrink-0 w-[22px] h-[22px] rounded-full border-2 border-zinc-300 dark:border-zinc-700 flex items-center justify-center text-transparent hover:border-green-500 hover:bg-green-500/15 hover:text-green-400 transition-all active:scale-90"
                      title={t("resolve")}
                    >
                      <Check className="w-3 h-3" />
                    </button>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-zinc-800 dark:text-[#EDEDED] truncate">
                        {reminder.title}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        {badge && (
                          <span className={cn(
                            "inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded-md",
                            badge.className,
                            badge.urgent && "animate-pulse"
                          )}>
                            <CalendarClock className="w-3 h-3 flex-shrink-0" />
                            {t(badge.labelKey, badge.labelParams)}
                            <span className="opacity-50 font-normal text-[10px]">{badge.sub}</span>
                          </span>
                        )}
                        {reminder.amount && reminder.amount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-md">
                            <DollarSign className="w-3 h-3 flex-shrink-0" />
                            {reminder.amount.toFixed(2).replace(".", ",")}
                          </span>
                        )}
                        {reminder.note && !badge && !(reminder.amount && reminder.amount > 0) && (
                          <span className="text-[11px] text-zinc-500 truncate">
                            {reminder.note}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Delete button - visible on hover */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(reminder.id);
                      }}
                      onBlur={() => setTimeout(() => setConfirmDeleteId(null), 200)}
                      className={cn(
                        "flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition-all active:scale-90",
                        confirmDeleteId === reminder.id
                          ? "bg-red-500/20 text-red-400 opacity-100"
                          : "text-zinc-700 opacity-0 group-hover:opacity-100 hover:text-red-400 hover:bg-red-500/10"
                      )}
                      title={confirmDeleteId === reminder.id ? t("confirmDeleteTooltip") : t("deleteTooltip")}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Confirmation bar for financial reminders */}
                  {confirmResolveId === reminder.id && reminder.amount && (
                    <div className="flex gap-2 mt-1.5 ml-9 animate-in slide-in-from-top-1 duration-200">
                      <button
                        onClick={() => handleResolveAndRegister(reminder)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-green-500/10 border border-green-500/20 text-xs font-medium text-green-400 hover:bg-green-500/15 transition-colors"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        {t("resolveAndExpense")}
                      </button>
                      <button
                        onClick={() => {
                          setConfirmResolveId(null);
                          setReminders(prev => prev.filter(r => r.id !== reminder.id));
                          fetch(`/api/reminders/${reminder.id}`, {
                            method: "PUT",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ resolved: true }),
                          }).then(res => res.json()).then(data => {
                            if (data.xp && onXpGain) {
                              onXpGain(data.xp, data.coins, data.leveledUp, data.newLevel, data.newTitle);
                            }
                            if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);
                            if (showHistory) loadHistory();
                          });
                        }}
                        className="py-2 px-3 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/40 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors"
                      >
                        {t("onlyResolve")}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Urgency alert */}
        {urgentCount > 0 && reminders.length > 1 && (
          <div className="flex items-center gap-2 mt-3 px-3 py-2 rounded-lg bg-red-500/8 border border-red-500/10">
            <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
            <p className="text-[11px] text-red-400/80">
              {t("attentionAlert", { count: urgentCount })}
            </p>
          </div>
        )}

        {/* Historico */}
        {showHistory && (
          <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800/60">
            <h4 className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-3">{t("history")}</h4>

            {loadingHistory ? (
              <div className="animate-pulse space-y-2">
                <div className="h-10 bg-surface-skeleton rounded-lg" />
                <div className="h-10 bg-surface-skeleton rounded-lg" />
              </div>
            ) : historyItems.length === 0 ? (
              <p className="text-xs text-zinc-600 text-center py-3">{t("noRecords")}</p>
            ) : (
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {historyItems.map((item) => {
                  const isDeleted = !!item.deletedAt;

                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors group/hist"
                    >
                      {/* Status dot */}
                      <span
                        className={cn(
                          "flex-shrink-0 w-2 h-2 rounded-full",
                          isDeleted ? "bg-red-500/60" : "bg-green-500/60"
                        )}
                      />

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <p className={cn(
                          "text-xs truncate",
                          isDeleted ? "text-zinc-600 line-through" : "text-zinc-400"
                        )}>
                          {item.title}
                        </p>
                        <p className="text-[10px] text-zinc-600">
                          {formatDate(isDeleted ? item.deletedAt : item.resolvedAt)}
                        </p>
                      </div>

                      {/* Restore button */}
                      <button
                        onClick={() => handleRestore(item.id)}
                        className="flex-shrink-0 p-1.5 rounded-lg text-zinc-700 opacity-0 group-hover/hist:opacity-100 hover:text-primary-400 hover:bg-primary-500/10 transition-all"
                        title={t("restoreTooltip")}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Detail modal */}
      <ReminderDetailModal
        reminder={selectedReminder}
        isOpen={showDetail}
        onClose={() => {
          setShowDetail(false);
          setSelectedReminder(null);
        }}
        onEdit={(r) => {
          setEditReminder(r);
          setShowEditForm(true);
        }}
        onDelete={handleDeleteFromDetail}
        onResolve={(r) => {
          handleResolve(r);
        }}
      />

      {/* Edit form */}
      <ReminderForm
        isOpen={showEditForm}
        onClose={() => {
          setShowEditForm(false);
          setEditReminder(null);
        }}
        onSuccess={handleEditSuccess}
        editReminder={editReminder}
      />
    </>
  );
}
