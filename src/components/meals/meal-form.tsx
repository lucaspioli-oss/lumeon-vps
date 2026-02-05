"use client";

import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { MEAL_TYPES, MEAL_QUALITIES } from "@/lib/constants";

interface MealFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string, xp?: number, coins?: number) => void;
  onRefresh: () => void;
}

export function MealForm({ isOpen, onClose, onSuccess, onRefresh }: MealFormProps) {
  const [type, setType] = useState("lunch");
  const [quality, setQuality] = useState("healthy");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const today = new Date().toISOString().split("T")[0];
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: today,
          type,
          quality,
          time,
          note,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        onSuccess("Refeição registrada!", data.xp, data.coins);
        onRefresh();
        handleClose();
      }
    } catch (error) {
      console.error("Error creating meal:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setType("lunch");
    setQuality("healthy");
    setTime("");
    setNote("");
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
            Registrar Refeição
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Tipo de Refeição
            </label>
            <div className="grid grid-cols-2 gap-2">
              {MEAL_TYPES.map((mealType) => (
                <button
                  key={mealType.type}
                  type="button"
                  onClick={() => setType(mealType.type)}
                  className={cn(
                    "py-3 px-4 rounded-lg font-medium transition-colors",
                    type === mealType.type
                      ? "bg-primary-600 text-white"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                  )}
                >
                  {mealType.emoji} {mealType.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Qualidade
            </label>
            <div className="grid grid-cols-3 gap-2">
              {MEAL_QUALITIES.map((mealQuality) => {
                const bgColors = {
                  green: "bg-green-600",
                  yellow: "bg-yellow-600",
                  red: "bg-red-600",
                };
                return (
                  <button
                    key={mealQuality.quality}
                    type="button"
                    onClick={() => setQuality(mealQuality.quality)}
                    className={cn(
                      "py-2 px-3 rounded-lg font-medium transition-colors text-sm",
                      quality === mealQuality.quality
                        ? `${bgColors[mealQuality.color as keyof typeof bgColors]} text-white`
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    {mealQuality.emoji}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Horário (opcional)
            </label>
            <Input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Observação (opcional)
            </label>
            <Input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex: Salada com frango"
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Salvando..." : "Salvar Refeição"}
          </Button>
        </form>
      </div>
    </div>
  );
}
