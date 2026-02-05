"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout";
import { Button, Card, Input } from "@/components/ui";
import { Plus, Pencil, Trash2, X, Check } from "lucide-react";
import type { Habit } from "@/types";

const EMOJI_OPTIONS = ["🎯", "💪", "📚", "🏃", "🧘", "💧", "🥗", "😴", "✍️", "🎨", "🎵", "💰"];

interface HabitFormData {
  name: string;
  icon: string;
  monthlyMeta: number;
}

export default function HabitsPage() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<HabitFormData>({
    name: "",
    icon: "🎯",
    monthlyMeta: 30,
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
    loadHabits();
  }, [loadHabits]);

  const resetForm = () => {
    setFormData({ name: "", icon: "🎯", monthlyMeta: 30 });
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
          body: JSON.stringify(formData),
        });
      } else {
        await fetch("/api/habits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        });
      }
      resetForm();
      loadHabits();
    } catch (error) {
      console.error("Error saving habit:", error);
    }
  };

  const handleEdit = (habit: Habit) => {
    setFormData({
      name: habit.name,
      icon: habit.icon,
      monthlyMeta: habit.monthlyGoal,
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
    } catch (error) {
      console.error("Error deleting habit:", error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <>
      <Header title="Gerenciar Hábitos" />

      <main className="max-w-md mx-auto px-4 py-6 space-y-6">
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

              <Input
                label="Nome do Hábito"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="ex.: Exercício Matinal"
                required
              />

              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Icon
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
                        Meta: {habit.monthlyGoal} vezes/mês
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
      </main>
    </>
  );
}
