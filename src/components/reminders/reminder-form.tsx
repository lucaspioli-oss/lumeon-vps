"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import type { Reminder } from "@/types";

interface ReminderFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editReminder?: Reminder | null;
}

export function ReminderForm({ isOpen, onClose, onSuccess, editReminder }: ReminderFormProps) {
  const t = useTranslations("reminders");
  const tCommon = useTranslations("common");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [loading, setLoading] = useState(false);

  const isEditing = !!editReminder;

  useEffect(() => {
    if (isOpen && editReminder) {
      setTitle(editReminder.title);
      setAmount(editReminder.amount ? String(editReminder.amount) : "");
      setNote(editReminder.note || "");
      setDueDate(editReminder.dueDate || "");
    }
  }, [isOpen, editReminder]);

  const handleClose = () => {
    setTitle("");
    setAmount("");
    setNote("");
    setDueDate("");
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setLoading(true);
    try {
      const payload = {
        title: title.trim(),
        amount: amount ? parseFloat(amount) : null,
        note: note.trim() || null,
        dueDate: dueDate || null,
      };

      const url = isEditing ? `/api/reminders/${editReminder!.id}` : "/api/reminders";
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error("Error saving reminder:", error);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const today = new Date().toISOString().split("T")[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-2xl w-full max-w-md p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 animate-in slide-in-from-bottom duration-300 max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle (mobile bottom sheet) */}
        <div className="sm:hidden flex justify-center -mt-1 mb-3">
          <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        <div className="flex items-center justify-between mb-5 sm:mb-6">
          <h2 className="text-lg sm:text-xl font-bold text-zinc-800 dark:text-[#EDEDED]">
            {isEditing ? t("editTitle") : t("newTitle")}
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Titulo */}
          <div>
            <label className="block text-sm font-medium text-zinc-500 dark:text-[#8A8F98] mb-1.5">
              {t("titleQuestion")}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("titlePlaceholder")}
              className="w-full px-4 py-3 rounded-xl bg-zinc-50 dark:bg-surface-skeleton border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-[#EDEDED] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
              autoFocus
              maxLength={100}
            />
          </div>

          {/* Data limite */}
          <div>
            <label className="block text-sm font-medium text-zinc-500 dark:text-[#8A8F98] mb-1.5">
              {t("dueDateLabel")}
            </label>
            <div className="relative">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                min={isEditing ? undefined : today}
                className="w-full px-4 py-3 rounded-xl bg-zinc-50 dark:bg-surface-skeleton border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-[#EDEDED] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
              />
              {dueDate && (
                <button
                  type="button"
                  onClick={() => setDueDate("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                >
                  <X className="w-4 h-4 text-zinc-400" />
                </button>
              )}
            </div>
          </div>

          {/* Valor */}
          <div>
            <label className="block text-sm font-medium text-zinc-500 dark:text-[#8A8F98] mb-1.5">
              {t("amountLabel")}
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 font-medium">
                R$
              </span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={t("amountPlaceholder")}
                step="0.01"
                min="0"
                className="w-full pl-12 pr-4 py-3 rounded-xl bg-zinc-50 dark:bg-surface-skeleton border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-[#EDEDED] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
              />
            </div>
          </div>

          {/* Observacao */}
          <div>
            <label className="block text-sm font-medium text-zinc-500 dark:text-[#8A8F98] mb-1.5">
              {t("noteLabel")}
            </label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("notePlaceholder")}
              rows={2}
              maxLength={300}
              className="w-full px-4 py-3 rounded-xl bg-zinc-50 dark:bg-surface-skeleton border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-[#EDEDED] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all resize-none"
            />
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={loading || !title.trim()}
          >
            {loading ? tCommon("saving") : isEditing ? tCommon("save") : t("createReminderButton")}
          </Button>
        </form>
      </div>
    </div>
  );
}
