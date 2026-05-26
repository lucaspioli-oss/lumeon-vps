"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Plus, Minus, CalendarDays, Repeat, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeKey } from "@/hooks/use-escape-key";
import { MicButton } from "@/components/voice/mic-button";
import type { Category } from "@/types";
import { emitBadgeUnlock } from "@/lib/badge-events";
import { TagSelector } from "@/components/finance/tag-selector";

type RecurringFrequency =
  | "daily"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "quarterly"
  | "yearly";

interface TransactionFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string, xp?: number, coins?: number) => void;
  onRefresh: () => void;
  prefillAmount?: number;
  prefillNote?: string;
  /** Pré-seleciona "Única" (default) ou "Recorrente" ao abrir o modal */
  defaultMode?: "single" | "recurring";
}

const EMOJI_OPTIONS = ["🏠", "🚗", "🎮", "💊", "📚", "🛒", "🎬", "✈️", "💅", "🐾", "☕", "📱", "🏋️", "🎵", "👕", "🔧", "💰", "📌"];

const FREQUENCY_KEYS: Record<RecurringFrequency, string> = {
  daily: "transactionForm.freqDaily",
  weekly: "transactionForm.freqWeekly",
  biweekly: "transactionForm.freqBiweekly",
  monthly: "transactionForm.freqMonthly",
  quarterly: "transactionForm.freqQuarterly",
  yearly: "transactionForm.freqYearly",
};

const WEEKDAY_KEYS = [
  "transactionForm.weekdays.sunday",
  "transactionForm.weekdays.monday",
  "transactionForm.weekdays.tuesday",
  "transactionForm.weekdays.wednesday",
  "transactionForm.weekdays.thursday",
  "transactionForm.weekdays.friday",
  "transactionForm.weekdays.saturday",
];

function getToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

interface BankAccountLite {
  id: string;
  name: string;
  emoji: string | null;
  color: string;
  isDefault: boolean;
}

export function TransactionForm({ isOpen, onClose, onSuccess, onRefresh, prefillAmount, prefillNote, defaultMode = "single" }: TransactionFormProps) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const [mode, setMode] = useState<"single" | "recurring">(defaultMode);
  const [type, setType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(getToday());
  const [categoryId, setCategoryId] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountLite[]>([]);
  const [bankAccountId, setBankAccountId] = useState<string>("");

  // Campos da recorrência
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [recurringDay, setRecurringDay] = useState("1");
  const [weekDay, setWeekDay] = useState<number | null>(null);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);

  // Nova categoria
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatEmoji, setNewCatEmoji] = useState("📌");
  const [creatingCat, setCreatingCat] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadCategories();
      loadBankAccounts();
      setDate(getToday());
      setMode(defaultMode);
      if (prefillAmount) setAmount(String(prefillAmount));
      if (prefillNote) setNote(prefillNote);
    }
  }, [isOpen, prefillAmount, prefillNote, defaultMode]);

  const loadCategories = async () => {
    try {
      const res = await fetch("/api/categories");
      const data = await res.json();
      setCategories(data);
      if (data.length > 0) {
        setCategoryId(data[0].id);
      }
    } catch (error) {
      console.error("Error loading categories:", error);
    }
  };

  const loadBankAccounts = async () => {
    try {
      const res = await fetch("/api/finance/bank-accounts");
      if (!res.ok) return;
      const data = await res.json();
      const accs: BankAccountLite[] = data.accounts || [];
      setBankAccounts(accs);
      const def = accs.find((a) => a.isDefault) || accs[0];
      if (def) setBankAccountId(def.id);
    } catch (error) {
      console.error("Error loading bank accounts:", error);
    }
  };

  const handleCreateCategory = async () => {
    if (!newCatName.trim()) return;
    setCreatingCat(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCatName.trim(), emoji: newCatEmoji, color: "#6366f1" }),
      });
      const data = await res.json();
      if (res.ok || res.status === 409) {
        const cat = data.category || data;
        setCategories((prev) => [...prev, cat]);
        setCategoryId(cat.id);
        setShowNewCategory(false);
        setNewCatName("");
        setNewCatEmoji("📌");
      }
    } catch (error) {
      console.error("Error creating category:", error);
    } finally {
      setCreatingCat(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Valor precisa ser um número positivo (vale para os dois modos)
    const parsedAmount = parseFloat(amount.replace(",", "."));
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError(t("transactionForm.errorAmount"));
      return;
    }

    // Validações específicas por modo
    if (mode === "recurring") {
      if ((frequency === "weekly" || frequency === "biweekly") && weekDay === null) {
        setError(t("transactionForm.errorWeekDay"));
        return;
      }
      if (startDate && endDate && endDate < startDate) {
        setError(t("transactionForm.errorEndDate"));
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === "recurring") {
        const res = await fetch("/api/recurring-transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type,
            amount: parsedAmount,
            note,
            categoryId,
            dayOfMonth: parseInt(recurringDay) || 1,
            frequency,
            weekDay,
            monthWeek: null,
            startDate,
            endDate,
            active: true,
          }),
        });
        if (res.ok) {
          onSuccess(
            type === "income" ? t("transactionForm.recurringIncomeCreated") : t("transactionForm.recurringExpenseCreated"),
          );
          onRefresh();
          handleClose();
        } else {
          const data = await res.json().catch(() => ({}));
          setError(data?.error ?? t("transactionForm.errorRecurringCreate"));
        }
        return;
      }

      // Modo "Única" — cria transação normal
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          amount: parsedAmount,
          note,
          categoryId,
          date,
          ...(bankAccountId ? { bankAccountId } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        // Atribui tags se houver
        if (selectedTagIds.length > 0 && data.transaction?.id) {
          await fetch(`/api/transactions/${data.transaction.id}/tags`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tagIds: selectedTagIds }),
          }).catch(() => {});
        }

        onSuccess(t("transactionForm.transactionSaved"), data.xp, data.coins);
        if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);
        onRefresh();
        handleClose();
      } else {
        setError(data?.error ?? t("transactionForm.errorTransactionCreate"));
      }
    } catch (err) {
      console.error("Error creating transaction:", err);
      setError(t("transactionForm.errorConnection"));
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setType("expense");
    setAmount("");
    setNote("");
    setDate(getToday());
    setCategoryId(categories[0]?.id || "");
    setMode(defaultMode);
    setFrequency("monthly");
    setRecurringDay("1");
    setWeekDay(null);
    setStartDate(null);
    setEndDate(null);
    setShowNewCategory(false);
    setSelectedTagIds([]);
    setError(null);
    onClose();
  };

  useEscapeKey(handleClose, isOpen);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-t-2xl sm:rounded-2xl w-full max-w-md p-6 animate-in slide-in-from-bottom duration-300 max-h-[92vh] sm:max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {mode === "recurring" ? t("transactionForm.newRecurringTitle") : t("transactionForm.newTransactionTitle")}
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Mode Toggle: Única / Recorrente */}
          <div className="flex gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-900/60 p-1 border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setMode("single")}
              className={cn(
                "flex-1 py-1.5 px-3 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1.5",
                mode === "single"
                  ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              )}
            >
              <Zap className="w-3.5 h-3.5" />
              {t("transactionForm.single")}
            </button>
            <button
              type="button"
              onClick={() => setMode("recurring")}
              className={cn(
                "flex-1 py-1.5 px-3 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1.5",
                mode === "recurring"
                  ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              )}
            >
              <Repeat className="w-3.5 h-3.5" />
              {t("transactionForm.recurring")}
            </button>
          </div>

          {/* Type Toggle */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setType("expense")}
              className={cn(
                "flex-1 py-3 px-4 rounded-lg font-medium transition-colors flex items-center justify-center gap-2",
                type === "expense"
                  ? "bg-red-600 text-white"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
              )}
            >
              <Minus className="w-4 h-4" />
              {mode === "recurring" ? t("transactionForm.fixedExpense") : t("transactionForm.expense")}
            </button>
            <button
              type="button"
              onClick={() => setType("income")}
              className={cn(
                "flex-1 py-3 px-4 rounded-lg font-medium transition-colors flex items-center justify-center gap-2",
                type === "income"
                  ? "bg-green-600 text-white"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
              )}
            >
              <Plus className="w-4 h-4" />
              {mode === "recurring" ? t("transactionForm.fixedIncome") : t("transactionForm.income")}
            </button>
          </div>

          {/* Amount */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {t("transactionForm.amount")}
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">
                R$
              </span>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-10"
                placeholder="0.00"
                required
              />
            </div>
          </div>

          {/* Bank Account selector — visível só se tiver 2+ contas */}
          {mode === "single" && bankAccounts.length >= 2 && (
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                {t("transactionForm.account")}
              </label>
              <select
                value={bankAccountId}
                onChange={(e) => setBankAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {bankAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.emoji || "💰"} {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Data (modo Única) ou Frequência (modo Recorrente) */}
          {mode === "single" ? (
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                <CalendarDays className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                {t("transactionForm.date")}
              </label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                max={getToday()}
                className="w-full"
                required
              />
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  {t("transactionForm.frequency")}
                </label>
                <select
                  value={frequency}
                  onChange={(e) => {
                    const f = e.target.value as RecurringFrequency;
                    setFrequency(f);
                    // Pre-fill weekDay com o dia atual ao escolher weekly/biweekly
                    if ((f === "weekly" || f === "biweekly") && weekDay === null) {
                      setWeekDay(new Date().getDay());
                    }
                  }}
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  {(Object.keys(FREQUENCY_KEYS) as RecurringFrequency[]).map((f) => (
                    <option key={f} value={f}>
                      {t(FREQUENCY_KEYS[f])}
                    </option>
                  ))}
                </select>
              </div>

              {(frequency === "weekly" || frequency === "biweekly") && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    {t("transactionForm.weekDay")}
                  </label>
                  <select
                    value={weekDay ?? ""}
                    onChange={(e) =>
                      setWeekDay(e.target.value === "" ? null : Number(e.target.value))
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    required
                  >
                    <option value="">{t("transactionForm.choose")}</option>
                    {WEEKDAY_KEYS.map((key, idx) => (
                      <option key={idx} value={idx}>
                        {t(key)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(frequency === "monthly" ||
                frequency === "quarterly" ||
                frequency === "yearly") && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    {t("transactionForm.dayOfMonth")}
                  </label>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    value={recurringDay}
                    onChange={(e) => setRecurringDay(e.target.value)}
                    className="w-full"
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    {t("transactionForm.startOptional")}
                  </label>
                  <Input
                    type="date"
                    value={startDate ?? ""}
                    onChange={(e) => setStartDate(e.target.value || null)}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    {t("transactionForm.endOptional")}
                  </label>
                  <Input
                    type="date"
                    value={endDate ?? ""}
                    onChange={(e) => setEndDate(e.target.value || null)}
                    min={startDate ?? undefined}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Category */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {t("transactionForm.category")}
            </label>
            <div className="flex gap-2">
              <select
                value={categoryId}
                onChange={(e) => {
                  if (e.target.value === "__new__") {
                    setShowNewCategory(true);
                  } else {
                    setCategoryId(e.target.value);
                  }
                }}
                className="flex-1 px-3 py-2.5 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                required
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.emoji} {cat.name}
                  </option>
                ))}
                <option value="__new__">{t("transactionForm.newCategory")}</option>
              </select>
            </div>

            {/* Inline new category form */}
            {showNewCategory && (
              <div className="mt-3 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-3">
                <div className="flex gap-2">
                  <div className="relative">
                    <select
                      value={newCatEmoji}
                      onChange={(e) => setNewCatEmoji(e.target.value)}
                      className="w-14 h-10 text-center text-lg bg-white dark:bg-zinc-700 border border-zinc-300 dark:border-zinc-600 rounded-lg appearance-none cursor-pointer"
                    >
                      {EMOJI_OPTIONS.map((e) => (
                        <option key={e} value={e}>{e}</option>
                      ))}
                    </select>
                  </div>
                  <Input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder={t("transactionForm.newCategoryPlaceholder")}
                    maxLength={40}
                    className="flex-1"
                    autoFocus
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleCreateCategory}
                    disabled={creatingCat || !newCatName.trim()}
                    className="flex-1"
                  >
                    {creatingCat ? tc("saving") : tc("create")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setShowNewCategory(false);
                      setNewCatName("");
                    }}
                  >
                    {tc("cancel")}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Note */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {t("transactionForm.noteOptional")}
            </label>
            <div className="flex gap-2">
              <Input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("transactionForm.notePlaceholder")}
                className="flex-1"
              />
              <MicButton onTranscription={(t) => setNote(t)} />
            </div>
          </div>

          {/* Tags — só faz sentido em lançamento único */}
          {mode === "single" && (
            <TagSelector selected={selectedTagIds} onChange={setSelectedTagIds} />
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading
              ? t("transactionForm.saving")
              : mode === "recurring"
              ? t("transactionForm.createRecurring")
              : t("transactionForm.saveTransaction")}
          </Button>
        </form>
      </div>
    </div>
  );
}
