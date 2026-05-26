"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { X, Save, Loader2 } from "lucide-react";

interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

export type RecurringFrequency =
  | "daily"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "quarterly"
  | "yearly";

export interface RecurringFormData {
  id?: string;
  type: "income" | "expense";
  amount: number;
  note: string | null;
  dayOfMonth: number;
  categoryId: string;
  active: boolean;
  frequency: RecurringFrequency;
  weekDay: number | null;
  monthWeek: number | null;
  startDate: string | null;
  endDate: string | null;
}

const FREQUENCY_KEYS: Record<RecurringFrequency, string> = {
  daily: "recurringForm.freqDaily",
  weekly: "recurringForm.freqWeekly",
  biweekly: "recurringForm.freqBiweekly",
  monthly: "recurringForm.freqMonthly",
  quarterly: "recurringForm.freqQuarterly",
  yearly: "recurringForm.freqYearly",
};

const WEEKDAY_KEYS = [
  "recurringForm.weekdays.sunday",
  "recurringForm.weekdays.monday",
  "recurringForm.weekdays.tuesday",
  "recurringForm.weekdays.wednesday",
  "recurringForm.weekdays.thursday",
  "recurringForm.weekdays.friday",
  "recurringForm.weekdays.saturday",
];

interface RecurringFormModalProps {
  open: boolean;
  initialData?: Partial<RecurringFormData>;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}

export function RecurringFormModal({
  open,
  initialData,
  categories,
  onClose,
  onSaved,
}: RecurringFormModalProps) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const [form, setForm] = useState<RecurringFormData>({
    type: "expense",
    amount: 0,
    note: null,
    dayOfMonth: 1,
    categoryId: "",
    active: true,
    frequency: "monthly",
    weekDay: null,
    monthWeek: null,
    startDate: null,
    endDate: null,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm({
      type: initialData?.type ?? "expense",
      amount: initialData?.amount ?? 0,
      note: initialData?.note ?? null,
      dayOfMonth: initialData?.dayOfMonth ?? 1,
      categoryId: initialData?.categoryId ?? categories[0]?.id ?? "",
      active: initialData?.active ?? true,
      frequency: initialData?.frequency ?? "monthly",
      weekDay: initialData?.weekDay ?? null,
      monthWeek: initialData?.monthWeek ?? null,
      startDate: initialData?.startDate ?? null,
      endDate: initialData?.endDate ?? null,
    });
  }, [open, initialData, categories]);

  if (!open) return null;
  if (typeof document === "undefined") return null;

  const isEdit = !!initialData?.id;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.amount <= 0) {
      setError(t("recurringForm.errorAmount"));
      return;
    }
    if (!form.categoryId) {
      setError(t("recurringForm.errorCategory"));
      return;
    }
    if ((form.frequency === "weekly" || form.frequency === "biweekly") && form.weekDay === null) {
      setError(t("recurringForm.errorWeekDay"));
      return;
    }
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      setError(t("recurringForm.errorEndDate"));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        type: form.type,
        amount: form.amount,
        note: form.note?.trim() || null,
        dayOfMonth: form.dayOfMonth,
        categoryId: form.categoryId,
        active: form.active,
        frequency: form.frequency,
        weekDay: form.weekDay,
        monthWeek: form.monthWeek,
        startDate: form.startDate,
        endDate: form.endDate,
        ...(isEdit ? { id: initialData!.id } : {}),
      };
      const res = await fetch("/api/recurring-transactions", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error ?? t("recurringForm.errorSave"));
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("recurringForm.errorSave"));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="relative w-full max-w-md overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-950 sm:rounded-3xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-emerald-500/15 blur-3xl"
        />
        <div className="relative flex items-center justify-between border-b border-zinc-800/70 p-4">
          <h2 className="text-base font-semibold text-zinc-100">
            {isEdit ? t("recurringForm.editTitle") : t("recurringForm.newTitle")}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-200"
            aria-label={tc("close")}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setForm({ ...form, type: "expense" })}
              className={`rounded-xl border px-3 py-2 text-xs transition ${
                form.type === "expense"
                  ? "border-rose-500 bg-rose-500/10 text-rose-300"
                  : "border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700"
              }`}
            >
              {t("recurringForm.fixedExpense")}
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, type: "income" })}
              className={`rounded-xl border px-3 py-2 text-xs transition ${
                form.type === "income"
                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-300"
                  : "border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700"
              }`}
            >
              {t("recurringForm.fixedIncome")}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t("recurringForm.amount")}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.amount || ""}
                onChange={(e) =>
                  setForm({ ...form, amount: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t("recurringForm.frequency")}
              </label>
              <select
                value={form.frequency}
                onChange={(e) =>
                  setForm({
                    ...form,
                    frequency: e.target.value as RecurringFrequency,
                    // reset campos não relevantes
                    weekDay:
                      e.target.value === "weekly" || e.target.value === "biweekly"
                        ? form.weekDay ?? new Date().getDay()
                        : null,
                  })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              >
                {(Object.keys(FREQUENCY_KEYS) as RecurringFrequency[]).map((f) => (
                  <option key={f} value={f}>
                    {t(FREQUENCY_KEYS[f])}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(form.frequency === "weekly" || form.frequency === "biweekly") && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t("recurringForm.weekDay")}
              </label>
              <select
                value={form.weekDay ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    weekDay: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
                required
              >
                <option value="">{t("recurringForm.choose")}</option>
                {WEEKDAY_KEYS.map((key, idx) => (
                  <option key={idx} value={idx}>
                    {t(key)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(form.frequency === "monthly" ||
            form.frequency === "quarterly" ||
            form.frequency === "yearly") && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t("recurringForm.dayOfMonth")}
              </label>
              <input
                type="number"
                min="1"
                max="31"
                value={form.dayOfMonth}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dayOfMonth: Math.min(31, Math.max(1, parseInt(e.target.value) || 1)),
                  })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
                required
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t("recurringForm.startOptional")}
              </label>
              <input
                type="date"
                value={form.startDate ?? ""}
                onChange={(e) =>
                  setForm({ ...form, startDate: e.target.value || null })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t("recurringForm.endOptional")}
              </label>
              <input
                type="date"
                value={form.endDate ?? ""}
                onChange={(e) =>
                  setForm({ ...form, endDate: e.target.value || null })
                }
                min={form.startDate ?? undefined}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {t("recurringForm.category")}
            </label>
            <select
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              required
            >
              <option value="">{t("recurringForm.chooseCategory")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {t("recurringForm.descriptionOptional")}
            </label>
            <input
              type="text"
              value={form.note ?? ""}
              onChange={(e) =>
                setForm({ ...form, note: e.target.value || null })
              }
              placeholder={t("recurringForm.descriptionPlaceholder")}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
              maxLength={500}
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) =>
                setForm({ ...form, active: e.target.checked })
              }
              className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-violet-500 focus:ring-violet-500"
            />
            {t("recurringForm.activeHint")}
          </label>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-700 bg-zinc-900/40 px-4 py-2 text-sm text-zinc-300 transition hover:border-zinc-600"
            >
              {tc("cancel")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-xl bg-violet-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-400 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
              {isEdit ? tc("save") : tc("create")}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
