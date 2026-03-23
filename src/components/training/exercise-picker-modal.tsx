"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, X, Plus, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { MUSCLE_GROUP_LABELS, EQUIPMENT_LABELS } from "@/types/training";
import type { ExerciseCatalog } from "@/types/training";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface ExercisePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (exercise: {
    id: string;
    name: string;
    muscleGroup: string;
    equipment: string;
  }) => void;
  selectedIds?: Set<string>;
}

const MUSCLE_GROUPS = [
  { value: "", label: "Todos" },
  { value: "peito", label: "Peito" },
  { value: "costas", label: "Costas" },
  { value: "ombros", label: "Ombros" },
  { value: "biceps", label: "Biceps" },
  { value: "triceps", label: "Triceps" },
  { value: "pernas", label: "Pernas" },
  { value: "gluteos", label: "Gluteos" },
  { value: "abdomen", label: "Abdomen" },
  { value: "cardio", label: "Cardio" },
  { value: "corpo_inteiro", label: "Corpo Inteiro" },
];

export function ExercisePickerModal({
  isOpen,
  onClose,
  onSelect,
  selectedIds,
}: ExercisePickerModalProps) {
  const [query, setQuery] = useState("");
  const [muscleGroup, setMuscleGroup] = useState("");
  const [exercises, setExercises] = useState<ExerciseCatalog[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState("");
  const [newExerciseMuscle, setNewExerciseMuscle] = useState("peito");
  const [creating, setCreating] = useState(false);

  const fetchExercises = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (muscleGroup) params.set("muscleGroup", muscleGroup);
      params.set("limit", "50");

      const res = await fetch(`/api/training/exercises?${params}`);
      if (res.ok) {
        const data = await res.json();
        setExercises(data.exercises || []);
      }
    } catch {
      setExercises([]);
    } finally {
      setLoading(false);
    }
  }, [query, muscleGroup]);

  useEffect(() => {
    if (!isOpen) return;
    const timeout = setTimeout(fetchExercises, 300);
    return () => clearTimeout(timeout);
  }, [isOpen, fetchExercises]);

  const handleCreateExercise = async () => {
    if (!newExerciseName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/training/exercises/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newExerciseName.trim(),
          muscleGroup: newExerciseMuscle,
        }),
      });
      if (res.ok) {
        const exercise = await res.json();
        onSelect({
          id: exercise.id,
          name: exercise.name,
          muscleGroup: exercise.muscleGroup,
          equipment: exercise.equipment || "nenhum",
        });
        onClose();
      }
    } catch (err) {
      console.error("Failed to create exercise:", err);
    } finally {
      setCreating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-surface-elevated rounded-t-2xl sm:rounded-2xl border border-zinc-800 overflow-hidden max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-base font-bold text-zinc-100">
            Adicionar exercício
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 py-3 border-b border-zinc-800 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder="Buscar exercício..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
              className={cn(
                "w-full pl-9 pr-4 py-2.5 rounded-xl text-sm transition-colors",
                "bg-zinc-800 border border-zinc-700 text-zinc-100 placeholder-zinc-500",
                "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              )}
            />
          </div>

          {/* Muscle group filter chips */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {MUSCLE_GROUPS.map((mg) => (
              <button
                key={mg.value}
                onClick={() => setMuscleGroup(mg.value)}
                className={cn(
                  "px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap transition-colors flex-shrink-0",
                  muscleGroup === mg.value
                    ? "bg-primary-600 text-white"
                    : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
                )}
              >
                {mg.label}
              </button>
            ))}
          </div>
        </div>

        {/* Exercise list */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-10">
              <DotSpinner size="md" className="text-zinc-500" />
            </div>
          ) : exercises.length === 0 ? (
            <p className="text-sm text-zinc-500 text-center py-10">
              Nenhum exercício encontrado
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/50">
              {exercises.map((exercise) => {
                const isSelected = selectedIds?.has(exercise.id);
                return (
                  <button
                    key={exercise.id}
                    onClick={() => {
                      if (!isSelected) {
                        onSelect({
                          id: exercise.id,
                          name: exercise.name,
                          muscleGroup: exercise.muscleGroup,
                          equipment: exercise.equipment,
                        });
                        onClose();
                      }
                    }}
                    disabled={isSelected}
                    className={cn(
                      "w-full px-4 py-3 flex items-center gap-3 text-left transition-colors",
                      isSelected
                        ? "opacity-50 cursor-default"
                        : "hover:bg-zinc-800/50"
                    )}
                  >
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-medium text-zinc-100 block truncate">
                        {exercise.name}
                      </span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-zinc-500">
                          {MUSCLE_GROUP_LABELS[exercise.muscleGroup] ||
                            exercise.muscleGroup}
                        </span>
                        {exercise.equipment && exercise.equipment !== "nenhum" && (
                          <>
                            <span className="text-zinc-700">|</span>
                            <span className="text-xs text-zinc-500">
                              {EQUIPMENT_LABELS[exercise.equipment] ||
                                exercise.equipment}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    {isSelected ? (
                      <Check className="w-4 h-4 text-green-400 flex-shrink-0" />
                    ) : (
                      <Plus className="w-4 h-4 text-primary-400 flex-shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Create exercise */}
        <div className="border-t border-zinc-800 px-4 py-3">
          {!showCreateForm ? (
            <button
              onClick={() => setShowCreateForm(true)}
              className="w-full text-center text-xs font-medium text-primary-400 hover:text-primary-300 transition-colors"
            >
              <Plus className="w-3 h-3 inline mr-1" />
              Criar exercício personalizado
            </button>
          ) : (
            <div className="space-y-2">
              <input
                type="text"
                placeholder="Nome do exercício"
                value={newExerciseName}
                onChange={(e) => setNewExerciseName(e.target.value)}
                className={cn(
                  "w-full px-3 py-2 rounded-xl text-sm",
                  "bg-zinc-800 border border-zinc-700 text-zinc-100 placeholder-zinc-500",
                  "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                )}
              />
              <div className="flex gap-2">
                <select
                  value={newExerciseMuscle}
                  onChange={(e) => setNewExerciseMuscle(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl text-sm bg-zinc-800 border border-zinc-700 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  {MUSCLE_GROUPS.filter((mg) => mg.value).map((mg) => (
                    <option key={mg.value} value={mg.value}>
                      {mg.label}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleCreateExercise}
                  disabled={!newExerciseName.trim() || creating}
                  className={cn(
                    "px-4 py-2 rounded-xl text-sm font-medium transition-all",
                    "bg-primary-600 text-white hover:bg-primary-700",
                    "disabled:opacity-50 disabled:cursor-not-allowed"
                  )}
                >
                  {creating ? (
                    <DotSpinner size="sm" />
                  ) : (
                    "Criar"
                  )}
                </button>
              </div>
              <button
                onClick={() => {
                  setShowCreateForm(false);
                  setNewExerciseName("");
                }}
                className="w-full text-center text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
