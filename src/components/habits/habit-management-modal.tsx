"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { WeekdaySelector } from "@/components/ui/weekday-selector";
import { TagSelector } from "@/components/ui/tag-selector";
import { Plus, Pencil, Trash2, X, Check, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { PREDEFINED_TAGS, WEEKDAY_LABELS } from "@/lib/constants";
import type { Habit } from "@/types";

const EMOJI_OPTIONS = [
  "🎯", "💪", "🏃", "🚴", "🏋️", "🧘", "🤸", "⚽", "🏊", "🥊", "🧗", "🏄",
  "🥗", "🍎", "🥦", "🍳", "💧", "🫖", "☕",
  "📚", "✍️", "💻", "🧠", "📖", "🎓", "📝",
  "🎨", "🎵", "🎸", "📷", "🎮", "🎬",
  "😴", "🌅", "🧹", "🪥", "🛁", "🌿", "🧴",
  "🙏", "❤️", "👨‍👩‍👧", "🤝", "💬",
  "💰", "📊", "⏰", "📅", "✅",
  "🐕", "🐈", "🌱", "🌻",
  "💊",
];

const ALL_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

interface HabitFormData {
  name: string;
  icon: string;
  monthlyMeta: number;
  dailyFrequency: number;
  category: string;
  time: string;
  weekdays: number[];
  notes: string;
  tag: string | null;
}

const defaultFormData: HabitFormData = {
  name: "",
  icon: "🎯",
  monthlyMeta: 30,
  dailyFrequency: 1,
  category: "general",
  time: "",
  weekdays: ALL_WEEKDAYS,
  notes: "",
  tag: null,
};

interface HabitManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function HabitManagementModal({ isOpen, onClose, onSuccess }: HabitManagementModalProps) {
  const t = useTranslations("habits");
  const tCommon = useTranslations("common");
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [manualGoal, setManualGoal] = useState(false);
  const [formData, setFormData] = useState<HabitFormData>({ ...defaultFormData });
  const inlineFormRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editingId && inlineFormRef.current) {
      inlineFormRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [editingId]);

  const loadHabits = useCallback(async () => {
    try {
      const res = await fetch("/api/habits");
      const data = await res.json();
      setHabits(data);
    } catch (error) {
      console.error("Error loading habits:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadHabits();
    }
  }, [isOpen, loadHabits]);

  const resetForm = () => {
    setFormData({ ...defaultFormData });
    setShowForm(false);
    setEditingId(null);
    setManualGoal(false);
  };

  const handleWeekdaysChange = (days: number[]) => {
    setFormData((prev) => ({
      ...prev,
      weekdays: days,
      monthlyMeta: manualGoal ? prev.monthlyMeta : (days.length === 7 ? 30 : Math.round(days.length * 4.33)),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    if (formData.category === "medicine" && !formData.time) return;

    try {
      const payload = {
        name: formData.name,
        icon: formData.icon,
        monthlyGoal: formData.monthlyMeta,
        dailyFrequency: formData.dailyFrequency,
        category: formData.category,
        time: formData.time || null,
        weekdays: formData.weekdays.length === 7 ? null : formData.weekdays,
        notes: formData.notes.trim() || null,
        tag: formData.tag,
      };

      if (editingId) {
        await fetch(`/api/habits/${editingId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await fetch("/api/habits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      resetForm();
      loadHabits();
      onSuccess();
    } catch (error) {
      console.error("Error saving habit:", error);
    }
  };

  const handleEdit = (habit: Habit) => {
    setFormData({
      name: habit.name,
      icon: habit.icon,
      monthlyMeta: habit.monthlyGoal,
      dailyFrequency: habit.dailyFrequency ?? 1,
      category: habit.category ?? "general",
      time: habit.time || "",
      weekdays: habit.weekdays || ALL_WEEKDAYS,
      notes: habit.notes || "",
      tag: habit.tag || null,
    });
    setEditingId(habit.id);
    setManualGoal(true);
    setShowForm(false);
  };

  const handleDelete = async (id: string) => {
    const confirmed = window.confirm(t("deleteConfirm"));
    if (!confirmed) return;

    try {
      await fetch(`/api/habits/${id}`, { method: "DELETE" });
      loadHabits();
      onSuccess();
    } catch (error) {
      console.error("Error deleting habit:", error);
    }
  };

  const handleClose = () => {
    resetForm();
    setLoading(true);
    onClose();
  };

  const getWeekdaysLabel = (weekdays?: number[] | null) => {
    if (!weekdays || weekdays.length === 7) return null;
    return weekdays
      .sort((a, b) => a - b)
      .map((d) => WEEKDAY_LABELS.find((w) => w.value === d)?.short || "")
      .join(" ");
  };

  const getTagInfo = (tagId: string | null | undefined) => {
    if (!tagId) return null;
    return PREDEFINED_TAGS.find((t) => t.id === tagId);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-t-2xl sm:rounded-2xl w-full max-w-lg lg:max-w-2xl max-h-[92vh] sm:max-h-[85vh] overflow-hidden flex flex-col animate-in slide-in-from-bottom sm:animate-in sm:zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {t("manageTitle")}
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-500" />
          </button>
        </div>

        {/* Content - Scrollable */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="dot-spinner">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="dot-spinner__dot" style={{ animationDelay: `${i * 0.15}s`, transform: `rotate(${i * 45}deg) translateY(-18px)` }} />
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Add button */}
              {!showForm && (
                <Button onClick={() => setShowForm(true)} className="w-full gap-2">
                  <Plus className="w-5 h-5" />
                  {t("addNew")}
                </Button>
              )}

              {/* Form */}
              {showForm && (
                <Card className="p-4">
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {editingId ? t("editTitle") : t("newTitle")}
                      </h3>
                      <button
                        type="button"
                        onClick={resetForm}
                        className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded"
                      >
                        <X className="w-5 h-5 text-zinc-500" />
                      </button>
                    </div>

                    {/* Categoria: Geral / Remédio */}
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                        {t("typeLabel")}
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, category: "general", icon: formData.category === "medicine" ? "🎯" : formData.icon })}
                          className={cn(
                            "flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2",
                            formData.category === "general"
                              ? "bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 ring-2 ring-primary-500"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                          )}
                        >
                          🎯 {t("typeHabit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, category: "medicine", icon: "💊" })}
                          className={cn(
                            "flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2",
                            formData.category === "medicine"
                              ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 ring-2 ring-blue-500"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                          )}
                        >
                          💊 {t("typeMedicine")}
                        </button>
                      </div>
                    </div>

                    <Input
                      label={formData.category === "medicine" ? t("nameMedicineLabel") : t("nameHabitLabel")}
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder={formData.category === "medicine" ? t("nameMedicinePlaceholder") : t("nameHabitPlaceholder")}
                      required
                    />

                    {formData.category !== "medicine" && (
                      <div>
                        <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                          {t("iconLabel")}
                        </label>
                        <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-40 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-700 p-2">
                          {EMOJI_OPTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => setFormData({ ...formData, icon: emoji })}
                              className={cn(
                                "w-9 h-9 rounded-lg text-lg flex items-center justify-center transition-colors",
                                formData.icon === emoji
                                  ? "bg-primary-100 dark:bg-primary-900/30 ring-2 ring-primary-500"
                                  : "bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                              )}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Dias da semana */}
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                        {t("weekdaysLabel")}
                      </label>
                      <WeekdaySelector value={formData.weekdays} onChange={handleWeekdaysChange} />
                      {formData.weekdays.length < 7 && (
                        <p className="text-[10px] text-zinc-400 mt-1.5">
                          {t("estimatedMonthlyGoal", { days: Math.round(formData.weekdays.length * 4.33) })}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                          {t("monthlyGoalLabel")}
                        </label>
                        <Input
                          type="number"
                          min={1}
                          max={31}
                          value={formData.monthlyMeta}
                          onChange={(e) => {
                            setFormData({ ...formData, monthlyMeta: parseInt(e.target.value) || 30 });
                            setManualGoal(true);
                          }}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                          {t("timesPerDayLabel")}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={formData.dailyFrequency}
                          onChange={(e) =>
                            setFormData({ ...formData, dailyFrequency: Math.max(1, Math.min(10, parseInt(e.target.value) || 1)) })
                          }
                          className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                        {formData.dailyFrequency > 1 && (
                          <p className="text-[10px] text-zinc-400 mt-1">
                            {t("timesPerDayHint", { count: formData.dailyFrequency })}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Horário */}
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        {formData.category === "medicine" ? (
                          <>{t("timeLabel")} <span className="text-red-400">*</span></>
                        ) : (
                          <>{t("timePreferredLabel")} <span className="text-zinc-400 font-normal">{t("optionalSuffix")}</span></>
                        )}
                      </label>
                      <input
                        type="time"
                        value={formData.time}
                        onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                        required={formData.category === "medicine"}
                        className={cn(
                          "w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500",
                          formData.category === "medicine" && !formData.time && "ring-1 ring-red-500/50"
                        )}
                      />
                      {formData.category === "medicine" && (
                        <p className="text-[10px] text-zinc-400 mt-1">
                          {t("timeMedicineHint")}
                        </p>
                      )}
                    </div>

                    {/* Observações */}
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                        {t("notesLabel")} <span className="text-zinc-400 font-normal">{t("optionalSuffix")}</span>
                      </label>
                      <textarea
                        value={formData.notes}
                        onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                        placeholder={formData.category === "medicine" ? t("notesMedicinePlaceholder") : t("notesHabitPlaceholder")}
                        maxLength={500}
                        rows={2}
                        className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                      />
                    </div>

                    {/* Tag */}
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                        {t("tagLabel")} <span className="text-zinc-400 font-normal">{t("optionalSuffix")}</span>
                      </label>
                      <TagSelector value={formData.tag} onChange={(tag) => setFormData({ ...formData, tag })} />
                    </div>

                    <div className="flex gap-2">
                      <Button type="button" variant="secondary" onClick={resetForm} className="flex-1">
                        {tCommon("cancel")}
                      </Button>
                      <Button
                        type="submit"
                        className="flex-1 gap-2"
                        disabled={formData.category === "medicine" && !formData.time}
                      >
                        <Check className="w-4 h-4" />
                        {editingId ? t("update") : tCommon("create")}
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              {/* Habits list */}
              <div className="space-y-3">
                {habits.length === 0 ? (
                  <Card className="p-8 text-center">
                    <p className="text-zinc-500">{t("emptyManageState")}</p>
                  </Card>
                ) : (
                  habits.map((habit) => {
                    const weekdaysLabel = getWeekdaysLabel(habit.weekdays);
                    const tagInfo = getTagInfo(habit.tag);

                    return (
                      <div key={habit.id}>
                        <Card className={cn("p-4", editingId === habit.id && "ring-2 ring-primary-500/50")}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="text-2xl mt-0.5">{habit.icon}</span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="font-medium text-zinc-900 dark:text-zinc-100">
                                    {habit.name}
                                  </h3>
                                  {tagInfo && (
                                    <span
                                      className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                                      style={{
                                        backgroundColor: `${tagInfo.color}20`,
                                        color: tagInfo.color,
                                      }}
                                    >
                                      {tagInfo.label}
                                    </span>
                                  )}
                                </div>
                                <p className="text-sm text-zinc-500">
                                  {t("goalShort", { goal: habit.monthlyGoal })}
                                  {(habit.dailyFrequency ?? 1) > 1 ? ` · ${t("perDayShort", { count: habit.dailyFrequency ?? 1 })}` : ""}
                                  {habit.category === "medicine" ? " · 💊" : ""}
                                  {habit.time ? ` · ${habit.time}` : ""}
                                </p>
                                {weekdaysLabel && (
                                  <p className="text-[11px] text-zinc-400 mt-0.5">
                                    📅 {weekdaysLabel}
                                  </p>
                                )}
                                {habit.notes && (
                                  <p className="text-[11px] text-zinc-400 mt-0.5 truncate max-w-[250px]">
                                    📝 {habit.notes}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => editingId === habit.id ? resetForm() : handleEdit(habit)}
                                className={cn(
                                  "p-2 rounded-lg transition-colors",
                                  editingId === habit.id
                                    ? "bg-primary-500/10 text-primary-400"
                                    : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                )}
                              >
                                <Pencil className="w-4 h-4 text-zinc-500" />
                              </button>
                              <button
                                onClick={() => handleDelete(habit.id)}
                                className="p-2 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-4 h-4 text-red-500" />
                              </button>
                            </div>
                          </div>
                        </Card>

                        {/* Inline edit form */}
                        {editingId === habit.id && (
                          <div ref={inlineFormRef} className="mt-1">
                            <Card className="p-4 border-primary-500/30">
                              <form onSubmit={handleSubmit} className="space-y-4">
                                <div className="flex items-center justify-between">
                                  <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                                    {t("editTitle")}
                                  </h3>
                                  <button
                                    type="button"
                                    onClick={resetForm}
                                    className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded"
                                  >
                                    <X className="w-5 h-5 text-zinc-500" />
                                  </button>
                                </div>

                                {/* Categoria */}
                                <div>
                                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">{t("typeLabel")}</label>
                                  <div className="flex gap-2">
                                    <button type="button" onClick={() => setFormData({ ...formData, category: "general", icon: formData.category === "medicine" ? "🎯" : formData.icon })}
                                      className={cn("flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2", formData.category === "general" ? "bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 ring-2 ring-primary-500" : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700")}>
                                      🎯 {t("typeHabit")}
                                    </button>
                                    <button type="button" onClick={() => setFormData({ ...formData, category: "medicine", icon: "💊" })}
                                      className={cn("flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2", formData.category === "medicine" ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 ring-2 ring-blue-500" : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700")}>
                                      💊 {t("typeMedicine")}
                                    </button>
                                  </div>
                                </div>

                                <Input label={formData.category === "medicine" ? t("nameMedicineLabel") : t("nameHabitLabel")} value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder={formData.category === "medicine" ? t("nameMedicinePlaceholder") : t("nameHabitPlaceholder")} required />

                                {formData.category !== "medicine" && (
                                  <div>
                                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">{t("iconLabel")}</label>
                                    <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-40 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-700 p-2">
                                      {EMOJI_OPTIONS.map((emoji) => (
                                        <button key={emoji} type="button" onClick={() => setFormData({ ...formData, icon: emoji })}
                                          className={cn("w-9 h-9 rounded-lg text-lg flex items-center justify-center transition-colors", formData.icon === emoji ? "bg-primary-100 dark:bg-primary-900/30 ring-2 ring-primary-500" : "bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700")}>
                                          {emoji}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div>
                                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">{t("weekdaysLabel")}</label>
                                  <WeekdaySelector value={formData.weekdays} onChange={handleWeekdaysChange} />
                                  {formData.weekdays.length < 7 && <p className="text-[10px] text-zinc-400 mt-1.5">{t("estimatedMonthlyGoal", { days: Math.round(formData.weekdays.length * 4.33) })}</p>}
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">{t("monthlyGoalLabel")}</label>
                                    <Input type="number" min={1} max={31} value={formData.monthlyMeta} onChange={(e) => { setFormData({ ...formData, monthlyMeta: parseInt(e.target.value) || 30 }); setManualGoal(true); }} />
                                  </div>
                                  <div>
                                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">{t("timesPerDayLabel")}</label>
                                    <input type="number" min={1} max={10} value={formData.dailyFrequency} onChange={(e) => setFormData({ ...formData, dailyFrequency: Math.max(1, Math.min(10, parseInt(e.target.value) || 1)) })}
                                      className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500" />
                                    {formData.dailyFrequency > 1 && <p className="text-[10px] text-zinc-400 mt-1">{t("timesPerDayHint", { count: formData.dailyFrequency })}</p>}
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                                    {formData.category === "medicine" ? (<>{t("timeLabel")} <span className="text-red-400">*</span></>) : (<>{t("timePreferredLabel")} <span className="text-zinc-400 font-normal">{t("optionalSuffix")}</span></>)}
                                  </label>
                                  <input type="time" value={formData.time} onChange={(e) => setFormData({ ...formData, time: e.target.value })} required={formData.category === "medicine"}
                                    className={cn("w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500", formData.category === "medicine" && !formData.time && "ring-1 ring-red-500/50")} />
                                  {formData.category === "medicine" && <p className="text-[10px] text-zinc-400 mt-1">{t("timeMedicineHint")}</p>}
                                </div>

                                <div>
                                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">{t("notesLabel")} <span className="text-zinc-400 font-normal">{t("optionalSuffix")}</span></label>
                                  <textarea value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder={formData.category === "medicine" ? t("notesMedicinePlaceholder") : t("notesHabitPlaceholder")} maxLength={500} rows={2}
                                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none" />
                                </div>

                                <div>
                                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">{t("tagLabel")} <span className="text-zinc-400 font-normal">{t("optionalSuffix")}</span></label>
                                  <TagSelector value={formData.tag} onChange={(tag) => setFormData({ ...formData, tag })} />
                                </div>

                                <div className="flex gap-2">
                                  <Button type="button" variant="secondary" onClick={resetForm} className="flex-1">{tCommon("cancel")}</Button>
                                  <Button type="submit" className="flex-1 gap-2" disabled={formData.category === "medicine" && !formData.time}>
                                    <Check className="w-4 h-4" />
                                    {t("update")}
                                  </Button>
                                </div>
                              </form>
                            </Card>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
