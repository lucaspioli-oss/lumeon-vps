"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WeekdaySelector } from "@/components/ui/weekday-selector";
import { TagSelector } from "@/components/ui/tag-selector";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { MicButton } from "@/components/voice/mic-button";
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
];

const ALL_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

interface HabitFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editingHabit?: Habit | null;
  defaultCategory?: string;
}

export function HabitForm({ isOpen, onClose, onSuccess, editingHabit, defaultCategory }: HabitFormProps) {
  const t = useTranslations("habits");
  const tCommon = useTranslations("common");
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("🎯");
  const [monthlyMeta, setMonthlyMeta] = useState(30);
  const [dailyFrequency, setDailyFrequency] = useState(1);
  const [category, setCategory] = useState("general");
  const [time, setTime] = useState("");
  const [weekdays, setWeekdays] = useState<number[]>(ALL_WEEKDAYS);
  const [notes, setNotes] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [manualGoal, setManualGoal] = useState(false);

  const isEditing = !!editingHabit;

  useEffect(() => {
    if (editingHabit) {
      setName(editingHabit.name);
      setIcon(editingHabit.icon);
      setMonthlyMeta(editingHabit.monthlyGoal);
      setDailyFrequency(editingHabit.dailyFrequency);
      setCategory(editingHabit.category);
      setTime(editingHabit.time || "");
      setWeekdays(editingHabit.weekdays || ALL_WEEKDAYS);
      setNotes(editingHabit.notes || "");
      setTag(editingHabit.tag || null);
      setManualGoal(true);
    } else if (defaultCategory) {
      setCategory(defaultCategory);
      if (defaultCategory === "medicine") setIcon("💊");
    }
  }, [editingHabit, defaultCategory]);

  const handleWeekdaysChange = (days: number[]) => {
    setWeekdays(days);
    if (!manualGoal) {
      setMonthlyMeta(days.length === 7 ? 30 : Math.round(days.length * 4.33));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (category === "medicine" && !time) return;

    setLoading(true);
    try {
      const payload = {
        name,
        icon,
        monthlyGoal: monthlyMeta,
        dailyFrequency,
        category,
        time: time || null,
        weekdays: weekdays.length === 7 ? null : weekdays,
        notes: notes.trim() || null,
        tag,
      };

      const url = isEditing ? `/api/habits/${editingHabit!.id}` : "/api/habits";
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
      console.error("Error saving habit:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setName("");
    setIcon("🎯");
    setMonthlyMeta(30);
    setDailyFrequency(1);
    setCategory("general");
    setTime("");
    setWeekdays(ALL_WEEKDAYS);
    setNotes("");
    setTag(null);
    setManualGoal(false);
    onClose();
  };

  if (!isOpen) return null;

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
            {isEditing ? t("editTitle") : t("newTitle")}
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Categoria: Geral / Remédio */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {t("typeLabel")}
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setCategory("general"); if (category === "medicine") setIcon("🎯"); }}
                className={cn(
                  "flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2",
                  category === "general"
                    ? "bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 ring-2 ring-primary-500"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                )}
              >
                🎯 {t("typeHabit")}
              </button>
              <button
                type="button"
                onClick={() => { setCategory("medicine"); setIcon("💊"); }}
                className={cn(
                  "flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2",
                  category === "medicine"
                    ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 ring-2 ring-blue-500"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                )}
              >
                💊 {t("typeMedicine")}
              </button>
            </div>
          </div>

          {/* Nome */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {category === "medicine" ? t("nameMedicineLabel") : t("nameHabitLabel")}
            </label>
            <div className="flex gap-2">
              <Input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={category === "medicine" ? t("nameMedicinePlaceholder") : t("nameHabitPlaceholder")}
                required
                className="flex-1"
              />
              <MicButton onTranscription={(t) => setName(t)} />
            </div>
          </div>

          {/* Ícone (apenas hábitos gerais) */}
          {category !== "medicine" && (
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                {t("iconLabel")}
              </label>
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-40 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-700 p-2">
                {EMOJI_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setIcon(emoji)}
                    className={cn(
                      "w-9 h-9 rounded-lg text-lg flex items-center justify-center transition-colors",
                      icon === emoji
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
            <WeekdaySelector value={weekdays} onChange={handleWeekdaysChange} />
            {weekdays.length < 7 && (
              <p className="text-[10px] text-zinc-400 mt-1.5">
                {t("estimatedMonthlyGoal", { days: weekdays.length === 7 ? 30 : Math.round(weekdays.length * 4.33) })}
              </p>
            )}
          </div>

          {/* Meta e Frequência */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                {t("monthlyGoalLabel")}
              </label>
              <Input
                type="number"
                min={1}
                max={31}
                value={monthlyMeta}
                onChange={(e) => { setMonthlyMeta(parseInt(e.target.value) || 30); setManualGoal(true); }}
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
                value={dailyFrequency}
                onChange={(e) => setDailyFrequency(Math.max(1, Math.min(10, parseInt(e.target.value) || 1)))}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              {dailyFrequency > 1 && (
                <p className="text-[10px] text-zinc-400 mt-1">
                  {t("timesPerDayHint", { count: dailyFrequency })}
                </p>
              )}
            </div>
          </div>

          {/* Horário */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {category === "medicine" ? (
                <>{t("timeLabel")} <span className="text-red-400">*</span></>
              ) : (
                <>{t("timePreferredLabel")} <span className="text-zinc-400 font-normal">{t("optionalSuffix")}</span></>
              )}
            </label>
            <Input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required={category === "medicine"}
              className={cn(
                category === "medicine" && !time && "ring-1 ring-red-500/50"
              )}
            />
            {category === "medicine" && (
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
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={category === "medicine" ? t("notesMedicinePlaceholder") : t("notesHabitPlaceholder")}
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
            <TagSelector value={tag} onChange={setTag} />
          </div>

          <Button type="submit" className="w-full" disabled={loading || (category === "medicine" && !time)}>
            {loading ? (isEditing ? tCommon("saving") : t("creating")) : (isEditing ? tCommon("save") : tCommon("create"))}
          </Button>
        </form>
      </div>
    </div>
  );
}
