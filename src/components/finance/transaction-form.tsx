"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Plus, Minus, CalendarDays, Repeat, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { MicButton } from "@/components/voice/mic-button";
import type { Category } from "@/types";
import { emitBadgeUnlock } from "@/lib/badge-events";

interface TransactionFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string, xp?: number, coins?: number) => void;
  onRefresh: () => void;
  prefillAmount?: number;
  prefillNote?: string;
}

const EMOJI_OPTIONS = ["🏠", "🚗", "🎮", "💊", "📚", "🛒", "🎬", "✈️", "💅", "🐾", "☕", "📱", "🏋️", "🎵", "👕", "🔧", "💰", "📌"];

function getToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function TransactionForm({ isOpen, onClose, onSuccess, onRefresh, prefillAmount, prefillNote }: TransactionFormProps) {
  const [type, setType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(getToday());
  const [categoryId, setCategoryId] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringDay, setRecurringDay] = useState("1");

  // Nova categoria
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatEmoji, setNewCatEmoji] = useState("📌");
  const [creatingCat, setCreatingCat] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadCategories();
      setDate(getToday());
      if (prefillAmount) setAmount(String(prefillAmount));
      if (prefillNote) setNote(prefillNote);
    }
  }, [isOpen, prefillAmount, prefillNote]);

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
    setLoading(true);

    try {
      // Cria a transação normal
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          amount: parseFloat(amount),
          note,
          categoryId,
          date,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        // Se recorrente, cria também a recorrência
        if (isRecurring) {
          await fetch("/api/recurring-transactions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type,
              amount: parseFloat(amount),
              note,
              categoryId,
              dayOfMonth: parseInt(recurringDay),
            }),
          }).catch(() => {});
        }

        onSuccess("Transação registrada!", data.xp, data.coins);
        if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);
        onRefresh();
        handleClose();
      }
    } catch (error) {
      console.error("Error creating transaction:", error);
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
    setIsRecurring(false);
    setRecurringDay("1");
    setShowNewCategory(false);
    onClose();
  };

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
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            Nova Transação
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
              Despesa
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
              Receita
            </button>
          </div>

          {/* Amount */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Valor
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">
                R$
              </span>
              <Input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-10"
                placeholder="0.00"
                required
              />
            </div>
          </div>

          {/* Date */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              <CalendarDays className="w-4 h-4 inline mr-1.5 -mt-0.5" />
              Data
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

          {/* Category */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Categoria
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
                <option value="__new__">+ Nova categoria...</option>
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
                    placeholder="Nome da categoria"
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
                    {creatingCat ? "Criando..." : "Criar"}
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
                    Cancelar
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Note */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Observação (opcional)
            </label>
            <div className="flex gap-2">
              <Input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex: Almoço no restaurante"
                className="flex-1"
              />
              <MicButton onTranscription={(t) => setNote(t)} />
            </div>
          </div>

          {/* Recurring toggle */}
          <div className="flex items-center gap-3 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-700/50">
            <button
              type="button"
              onClick={() => setIsRecurring(!isRecurring)}
              className={cn(
                "w-10 h-6 rounded-full transition-colors relative flex-shrink-0",
                isRecurring ? "bg-primary-600" : "bg-zinc-300 dark:bg-zinc-600"
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform",
                  isRecurring ? "translate-x-[18px]" : "translate-x-0.5"
                )}
              />
            </button>
            <div className="flex-1 min-w-0">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                <Repeat className="w-3.5 h-3.5" />
                Repetir todo mês
              </span>
              {isRecurring && (
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs text-zinc-500">Todo dia</span>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    value={recurringDay}
                    onChange={(e) => setRecurringDay(e.target.value)}
                    className="w-16 h-8 text-center text-sm"
                  />
                  <span className="text-xs text-zinc-500">de cada mês</span>
                </div>
              )}
            </div>
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Salvando..." : "Salvar Transação"}
          </Button>
        </form>
      </div>
    </div>
  );
}
