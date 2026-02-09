"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Plus, Pencil, Trash2, X, Check, Pill } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Habit } from "@/types";

const EMOJI_OPTIONS = ["🎯", "💪", "📚", "🏃", "🧘", "💧", "🥗", "😴", "✍️", "🎨", "🎵", "💰", "💊"];

interface HabitFormData {
  name: string;
  icon: string;
  monthlyMeta: number;
  dailyFrequency: number;
  category: string;
  time: string;
}

interface HabitManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function HabitManagementModal({ isOpen, onClose, onSuccess }: HabitManagementModalProps) {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<HabitFormData>({
    name: "",
    icon: "🎯",
    monthlyMeta: 30,
    dailyFrequency: 1,
    category: "general",
    time: "",
  });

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
    setFormData({ name: "", icon: "🎯", monthlyMeta: 30, dailyFrequency: 1, category: "general", time: "" });
    setShowForm(false);
    setEditingId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    try {
      if (editingId) {
        await fetch(`/api/habits/${editingId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formData.name,
            icon: formData.icon,
            monthlyGoal: formData.monthlyMeta,
            dailyFrequency: formData.dailyFrequency,
            category: formData.category,
            time: formData.time || null,
          }),
        });
      } else {
        await fetch("/api/habits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formData.name,
            icon: formData.icon,
            monthlyGoal: formData.monthlyMeta,
            dailyFrequency: formData.dailyFrequency,
            category: formData.category,
            time: formData.time || null,
          }),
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
    });
    setEditingId(habit.id);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    const confirmed = window.confirm("Tem certeza que deseja excluir este hábito?");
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

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-zinc-900 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            Gerenciar Hábitos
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
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent" />
            </div>
          ) : (
            <>
              {/* Add button */}
              {!showForm && (
                <Button onClick={() => setShowForm(true)} className="w-full gap-2">
                  <Plus className="w-5 h-5" />
                  Adicionar Novo Hábito
                </Button>
              )}

              {/* Form */}
              {showForm && (
                <Card className="p-4">
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {editingId ? "Editar Hábito" : "Novo Hábito"}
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
                        Tipo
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
                          🎯 Hábito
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
                          💊 Remédio
                        </button>
                      </div>
                    </div>

                    <Input
                      label={formData.category === "medicine" ? "Nome do Remédio" : "Nome do Hábito"}
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder={formData.category === "medicine" ? "ex.: Vitamina D" : "ex.: Exercício Matinal"}
                      required
                    />

                    {formData.category !== "medicine" && (
                      <div>
                        <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                          Ícone
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {EMOJI_OPTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => setFormData({ ...formData, icon: emoji })}
                              className={`w-10 h-10 rounded-lg text-xl flex items-center justify-center transition-colors ${
                                formData.icon === emoji
                                  ? "bg-primary-100 dark:bg-primary-900/30 ring-2 ring-primary-500"
                                  : "bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                              }`}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        label="Meta Mensal"
                        type="number"
                        min={1}
                        max={31}
                        value={formData.monthlyMeta}
                        onChange={(e) =>
                          setFormData({ ...formData, monthlyMeta: parseInt(e.target.value) || 30 })
                        }
                      />
                      <div>
                        <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                          Vezes por dia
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
                            Precisa marcar {formData.dailyFrequency}x para completar o dia
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Horário Preferido <span className="text-zinc-400 font-normal">(opcional)</span>
                      </label>
                      <input
                        type="time"
                        value={formData.time}
                        onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                        className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
                      />
                    </div>

                    <div className="flex gap-2">
                      <Button type="button" variant="secondary" onClick={resetForm} className="flex-1">
                        Cancelar
                      </Button>
                      <Button type="submit" className="flex-1 gap-2">
                        <Check className="w-4 h-4" />
                        {editingId ? "Atualizar" : "Criar"}
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              {/* Habits list */}
              <div className="space-y-3">
                {habits.length === 0 ? (
                  <Card className="p-8 text-center">
                    <p className="text-zinc-500">Nenhum hábito ainda. Crie seu primeiro hábito!</p>
                  </Card>
                ) : (
                  habits.map((habit) => (
                    <Card key={habit.id} className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-2xl">{habit.icon}</span>
                          <div>
                            <h3 className="font-medium text-zinc-900 dark:text-zinc-100">
                              {habit.name}
                            </h3>
                            <p className="text-sm text-zinc-500">
                              Meta: {habit.monthlyGoal}/mês
                              {(habit.dailyFrequency ?? 1) > 1 ? ` · ${habit.dailyFrequency}x/dia` : ""}
                              {habit.category === "medicine" ? " · 💊" : ""}
                              {habit.time ? ` · ${habit.time}` : ""}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleEdit(habit)}
                            className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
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
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
