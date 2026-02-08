"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const EMOJI_OPTIONS = ["🎯", "💪", "📚", "🏃", "🧘", "💧", "🥗", "😴", "✍️", "🎨", "🎵", "💰"];

interface HabitFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function HabitForm({ isOpen, onClose, onSuccess }: HabitFormProps) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("🎯");
  const [monthlyMeta, setMonthlyMeta] = useState(30);
  const [dailyFrequency, setDailyFrequency] = useState(1);
  const [category, setCategory] = useState("general");
  const [time, setTime] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);

    try {
      const res = await fetch("/api/habits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          icon,
          monthlyMeta,
          dailyFrequency,
          category,
          time: time || null,
        }),
      });

      if (res.ok) {
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error("Error creating habit:", error);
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
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-zinc-900 rounded-t-2xl sm:rounded-2xl w-full max-w-md p-6 animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            Novo Hábito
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
              Tipo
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
                🎯 Hábito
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
                💊 Remédio
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              {category === "medicine" ? "Nome do Remédio" : "Nome do Hábito"}
            </label>
            <Input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={category === "medicine" ? "ex.: Vitamina D" : "ex.: Exercício Matinal"}
              required
            />
          </div>

          {category !== "medicine" && (
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Ícone
              </label>
              <div className="flex flex-wrap gap-2">
                {EMOJI_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setIcon(emoji)}
                    className={cn(
                      "w-10 h-10 rounded-lg text-xl flex items-center justify-center transition-colors",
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Meta Mensal
              </label>
              <Input
                type="number"
                min={1}
                max={31}
                value={monthlyMeta}
                onChange={(e) => setMonthlyMeta(parseInt(e.target.value) || 30)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Vezes por dia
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
                  Precisa marcar {dailyFrequency}x para completar o dia
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Horário Preferido <span className="text-zinc-400 font-normal">(opcional)</span>
            </label>
            <Input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="ex.: 07:00"
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Criando..." : "Criar"}
          </Button>
        </form>
      </div>
    </div>
  );
}
