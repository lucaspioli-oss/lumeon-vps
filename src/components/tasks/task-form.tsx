"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WeekdaySelector } from "@/components/ui/weekday-selector";
import { TagSelector } from "@/components/ui/tag-selector";
import { X, CalendarDays, Plus, Trash2, Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import { MicButton } from "@/components/voice/mic-button";
import { TASK_PRIORITIES } from "@/lib/constants";
import type { Task, TaskRecurrence } from "@/types";

interface SubtaskInput {
  text: string;
  completed?: boolean;
}

interface TaskFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultDate?: string;
  editingTask?: Task | null;
}

export function TaskForm({ isOpen, onClose, onSuccess, defaultDate, editingTask }: TaskFormProps) {
  const t = useTranslations("tasks");
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [date, setDate] = useState(defaultDate || "");
  const [time, setTime] = useState("");
  const [description, setDescription] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [subtasks, setSubtasks] = useState<SubtaskInput[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [recurrenceEnabled, setRecurrenceEnabled] = useState(false);
  const [recurrence, setRecurrence] = useState<TaskRecurrence>({ type: "daily" });
  const [loading, setLoading] = useState(false);

  const isEditing = !!editingTask;

  useEffect(() => {
    if (editingTask) {
      setTitle(editingTask.title);
      setPriority(editingTask.priority as "low" | "medium" | "high");
      setDate(editingTask.date || "");
      setTime(editingTask.time || "");
      setDescription(editingTask.description || "");
      setTag(editingTask.tag || null);
      setSubtasks(
        editingTask.subtasks?.map((s) => ({ text: s.text, completed: s.completed })) || []
      );
      if (editingTask.recurrence) {
        setRecurrenceEnabled(true);
        setRecurrence(editingTask.recurrence);
      }
    } else if (isOpen && defaultDate) {
      setDate(defaultDate);
    }
  }, [editingTask, isOpen, defaultDate]);

  const handleAddSubtask = () => {
    if (!newSubtask.trim()) return;
    setSubtasks([...subtasks, { text: newSubtask.trim() }]);
    setNewSubtask("");
  };

  const handleRemoveSubtask = (index: number) => {
    setSubtasks(subtasks.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);

    try {
      const payload = {
        title,
        priority,
        time: time || null,
        date: date || undefined,
        type: "normal",
        description: description.trim() || null,
        tag,
        subtasks: subtasks.length > 0 ? subtasks : undefined,
        recurrence: recurrenceEnabled ? recurrence : null,
      };

      const url = isEditing ? `/api/tasks/${editingTask!.id}` : "/api/tasks";
      const res = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error("Error saving task:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setTitle("");
    setPriority("medium");
    setDate(defaultDate || "");
    setTime("");
    setDescription("");
    setTag(null);
    setSubtasks([]);
    setNewSubtask("");
    setRecurrenceEnabled(false);
    setRecurrence({ type: "daily" });
    onClose();
  };

  if (!isOpen) return null;

  const todayStr = new Date().toISOString().split("T")[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-t-2xl sm:rounded-2xl w-full max-w-md p-6 animate-in slide-in-from-bottom duration-300 max-h-[92vh] sm:max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {isEditing ? t("form.editTitle") : t("form.newTitle")}
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Título */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {t("form.title")}
            </label>
            <div className="flex gap-2">
              <Input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("form.titlePlaceholder")}
                required
                className="flex-1"
              />
              <MicButton onTranscription={(t) => setTitle(t)} />
            </div>
          </div>

          {/* Prioridade */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {t("form.priority")}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {TASK_PRIORITIES.map((p) => {
                const bgColors = {
                  green: "bg-green-600",
                  yellow: "bg-yellow-600",
                  red: "bg-red-600",
                };
                return (
                  <button
                    key={p.priority}
                    type="button"
                    onClick={() => setPriority(p.priority as any)}
                    className={cn(
                      "py-2 px-3 rounded-lg font-medium transition-colors text-sm whitespace-nowrap",
                      priority === p.priority
                        ? `${bgColors[p.color as keyof typeof bgColors]} text-white`
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    {t(`priority.${p.priority}`)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Data e Horário */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                <CalendarDays className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                {t("form.date")}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                min={todayStr}
                className="w-full h-10 px-3 text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              <p className="text-[10px] text-zinc-500 mt-1">{t("form.dateDefault")}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                {t("form.time")} <span className="text-zinc-400 font-normal">{t("form.optional")}</span>
              </label>
              <Input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          </div>

          {/* Descrição */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {t("form.description")} <span className="text-zinc-400 font-normal">{t("form.optional")}</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("form.descriptionPlaceholder")}
              maxLength={1000}
              rows={2}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
            />
          </div>

          {/* Subtarefas */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {t("form.subtasks")} <span className="text-zinc-400 font-normal">{t("form.optional")}</span>
            </label>
            {subtasks.length > 0 && (
              <div className="space-y-1.5 mb-2">
                {subtasks.map((st, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg px-3 py-1.5"
                  >
                    <span className="text-xs text-zinc-400">{i + 1}.</span>
                    <span className="flex-1 text-sm text-zinc-700 dark:text-zinc-300 truncate">
                      {st.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSubtask(i)}
                      className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-zinc-400" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                placeholder={t("form.subtaskPlaceholder")}
                className="flex-1"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                disabled={!newSubtask.trim()}
                className="p-2 rounded-lg bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-40 transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Recorrência */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                <Repeat className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                {t("form.recurrence")}
              </label>
              <button
                type="button"
                onClick={() => setRecurrenceEnabled(!recurrenceEnabled)}
                className={cn(
                  "w-10 h-5 rounded-full transition-colors relative",
                  recurrenceEnabled ? "bg-primary-600" : "bg-zinc-300 dark:bg-zinc-600"
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform",
                    recurrenceEnabled ? "translate-x-5" : "translate-x-0.5"
                  )}
                />
              </button>
            </div>
            {recurrenceEnabled && (
              <div className="space-y-3 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700">
                <div className="flex gap-2">
                  {(["daily", "weekly", "monthly"] as const).map((type) => {
                    const labels = {
                      daily: t("recurrence.dailyShort"),
                      weekly: t("recurrence.weeklyShort"),
                      monthly: t("recurrence.monthlyShort"),
                    };
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setRecurrence({ ...recurrence, type })}
                        className={cn(
                          "flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors",
                          recurrence.type === type
                            ? "bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 ring-1 ring-primary-500"
                            : "bg-zinc-100 dark:bg-zinc-700 text-zinc-500 dark:text-zinc-400"
                        )}
                      >
                        {labels[type]}
                      </button>
                    );
                  })}
                </div>
                {recurrence.type === "weekly" && (
                  <WeekdaySelector
                    value={recurrence.weekdays || [1, 2, 3, 4, 5]}
                    onChange={(days) => setRecurrence({ ...recurrence, weekdays: days })}
                  />
                )}
                {recurrence.type === "monthly" && (
                  <div>
                    <label className="text-xs text-zinc-500 dark:text-zinc-400 mb-1 block">
                      {t("form.dayOfMonth")}
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={31}
                      value={recurrence.dayOfMonth || 1}
                      onChange={(e) =>
                        setRecurrence({ ...recurrence, dayOfMonth: parseInt(e.target.value) || 1 })
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tag */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {t("form.category")} <span className="text-zinc-400 font-normal">{t("form.optional")}</span>
            </label>
            <TagSelector value={tag} onChange={setTag} />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading
              ? isEditing ? t("form.saving") : t("form.creating")
              : isEditing ? t("form.save") : t("form.createTask")}
          </Button>
        </form>
      </div>
    </div>
  );
}
