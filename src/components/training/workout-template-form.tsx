"use client";

import { useState, useEffect, useMemo } from "react";
import {
  X,
  Plus,
  GripVertical,
  Trash2,
  Loader2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ExercisePickerModal } from "./exercise-picker-modal";
import { MUSCLE_GROUP_LABELS } from "@/types/training";
import type { WorkoutTemplate } from "@/types/training";

interface WorkoutTemplateFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  editTemplate?: WorkoutTemplate;
}

interface FormExercise {
  id: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  targetSets: string;
  targetReps: string;
  targetRestSec: string;
  notes: string;
}

const LABEL_OPTIONS = ["A", "B", "C", "D", "E", "F"];

// `labelKey` resolves at render via templateForm.colors.* in the training namespace.
const COLOR_OPTIONS = [
  { value: "#8B5CF6", labelKey: "violet" },
  { value: "#3B82F6", labelKey: "blue" },
  { value: "#10B981", labelKey: "green" },
  { value: "#F59E0B", labelKey: "yellow" },
  { value: "#EF4444", labelKey: "red" },
  { value: "#EC4899", labelKey: "pink" },
];

export function WorkoutTemplateForm({
  isOpen,
  onClose,
  onSave,
  editTemplate,
}: WorkoutTemplateFormProps) {
  const t = useTranslations("training");
  const tCommon = useTranslations("common");
  const [name, setName] = useState("");
  const [label, setLabel] = useState("A");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#8B5CF6");
  const [exercises, setExercises] = useState<FormExercise[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  // Populate form when editing or reset on open
  useEffect(() => {
    if (editTemplate) {
      setName(editTemplate.name);
      setLabel(editTemplate.label || "A");
      setDescription(editTemplate.description || "");
      setColor(editTemplate.color || "#8B5CF6");
      setExercises(
        editTemplate.exercises.map((e) => ({
          id: e.id,
          exerciseId: e.exerciseId,
          exerciseName: e.exercise.name,
          muscleGroup: e.exercise.muscleGroup,
          targetSets: String(e.targetSets),
          targetReps: e.targetReps,
          targetRestSec: String(e.targetRestSec),
          notes: e.notes || "",
        }))
      );
    } else {
      setName("");
      setLabel("A");
      setDescription("");
      setColor("#8B5CF6");
      setExercises([]);
    }
  }, [editTemplate, isOpen]);

  const selectedExerciseIds = useMemo(
    () => new Set(exercises.map((e) => e.exerciseId)),
    [exercises]
  );

  const handleAddExercise = (exercise: {
    id: string;
    name: string;
    muscleGroup: string;
    equipment: string;
  }) => {
    setExercises((prev) => [
      ...prev,
      {
        id: `new-${Date.now()}-${Math.random()}`,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        muscleGroup: exercise.muscleGroup,
        targetSets: "3",
        targetReps: "12",
        targetRestSec: "60",
        notes: "",
      },
    ]);
  };

  const handleRemoveExercise = (index: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== index));
  };

  // Normaliza o texto de um campo numérico para um inteiro válido dentro do range.
  // Campo vazio/inválido cai no fallback. Usado no onBlur e na hora de salvar.
  const clampIntString = (
    raw: string,
    min: number,
    max: number,
    fallback: number
  ): string => {
    const n = parseInt(raw, 10);
    if (Number.isNaN(n)) return String(fallback);
    return String(Math.min(max, Math.max(min, n)));
  };

  const handleUpdateExercise = (
    index: number,
    field: keyof FormExercise,
    value: string | number
  ) => {
    setExercises((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleSave = async () => {
    if (!name.trim() || exercises.length === 0) return;
    setSaving(true);

    try {
      const isEditing = !!editTemplate;
      const url = isEditing
        ? `/api/training/templates/${editTemplate.id}`
        : "/api/training/templates";

      const body = {
        name: name.trim(),
        label: label.trim() || null,
        description: description.trim() || null,
        color,
        exercises: exercises.map((ex, i) => ({
          exerciseId: ex.exerciseId,
          position: i + 1,
          targetSets: parseInt(clampIntString(ex.targetSets, 1, 20, 3), 10),
          targetReps: ex.targetReps,
          targetRestSec: parseInt(clampIntString(ex.targetRestSec, 0, 999, 0), 10),
          notes: ex.notes.trim() || null,
        })),
      };

      const res = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        // When editing, also bulk-replace exercises
        if (isEditing) {
          await fetch(
            `/api/training/templates/${editTemplate.id}/exercises`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ exercises: body.exercises }),
            }
          );
        }
        onSave();
        onClose();
      }
    } catch (err) {
      console.error("Failed to save template:", err);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" />
      <div className="relative z-10 w-full max-w-lg bg-surface-elevated rounded-t-2xl sm:rounded-2xl border border-zinc-800 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-base font-bold text-zinc-100">
            {editTemplate ? t("templateForm.editTitle") : t("templateForm.newTitle")}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Name */}
          <Input
            label={t("templateForm.nameLabel")}
            placeholder={t("templateForm.namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          {/* Label + Color row */}
          <div className="grid grid-cols-2 gap-4">
            {/* Label selector */}
            <div className="space-y-1">
              <label className="block text-sm font-medium text-zinc-300">
                {t("templateForm.letterLabel")}
              </label>
              <div className="flex gap-1.5">
                {LABEL_OPTIONS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLabel(l)}
                    className={cn(
                      "w-8 h-8 rounded-lg text-xs font-bold transition-all",
                      label === l
                        ? "text-white"
                        : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700"
                    )}
                    style={
                      label === l ? { backgroundColor: color } : undefined
                    }
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {/* Color picker */}
            <div className="space-y-1">
              <label className="block text-sm font-medium text-zinc-300">
                {t("templateForm.colorLabel")}
              </label>
              <div className="flex gap-1.5">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setColor(c.value)}
                    className={cn(
                      "w-8 h-8 rounded-lg transition-all",
                      color === c.value
                        ? "ring-2 ring-white/50 scale-110"
                        : "hover:scale-105"
                    )}
                    style={{ backgroundColor: c.value }}
                    title={t(`templateForm.colors.${c.labelKey}`)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label className="block text-sm font-medium text-zinc-300">
              {t("templateForm.descriptionLabel")}
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("templateForm.descriptionPlaceholder")}
              maxLength={200}
              rows={2}
              className={cn(
                "w-full px-4 py-2 rounded-xl border transition-colors resize-none text-sm",
                "bg-white dark:bg-surface-elevated",
                "border-zinc-300 dark:border-zinc-700",
                "text-zinc-900 dark:text-zinc-100",
                "placeholder-zinc-400 dark:placeholder-zinc-500",
                "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              )}
            />
          </div>

          {/* Exercises */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-zinc-300">
                {t("templateForm.exercisesLabel", { count: exercises.length })}
              </label>
            </div>

            {exercises.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-zinc-700 rounded-xl">
                <p className="text-sm text-zinc-500 mb-3">
                  {t("templateForm.noExercises")}
                </p>
                <button
                  onClick={() => setShowPicker(true)}
                  className={cn(
                    "inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all",
                    "bg-primary-500/20 text-primary-400 hover:bg-primary-500/30"
                  )}
                >
                  <Plus className="w-4 h-4" />
                  {t("templateForm.addExercise")}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {exercises.map((ex, idx) => (
                  <div
                    key={ex.id}
                    className="bg-zinc-800/50 rounded-xl border border-zinc-700/50 p-3"
                  >
                    {/* Exercise header */}
                    <div className="flex items-center gap-2 mb-2">
                      <GripVertical className="w-4 h-4 text-zinc-600 flex-shrink-0 cursor-grab" />
                      <span className="text-xs font-bold text-zinc-500 w-5">
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <span className="text-sm font-medium text-zinc-100 truncate block">
                          {ex.exerciseName}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          {MUSCLE_GROUP_LABELS[ex.muscleGroup]
                            ? t(`muscleGroups.${ex.muscleGroup}`)
                            : ex.muscleGroup}
                        </span>
                      </div>
                      <button
                        onClick={() => handleRemoveExercise(idx)}
                        className="p-1.5 rounded-lg text-zinc-600 hover:text-red-400 hover:bg-red-900/20 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Exercise config: sets / reps / rest */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-zinc-500 mb-0.5">
                          {t("templateForm.setsLabel")}
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={ex.targetSets}
                          onChange={(e) =>
                            handleUpdateExercise(idx, "targetSets", e.target.value)
                          }
                          onBlur={(e) =>
                            handleUpdateExercise(
                              idx,
                              "targetSets",
                              clampIntString(e.target.value, 1, 20, 3)
                            )
                          }
                          min={1}
                          max={20}
                          className="w-full px-2 py-1.5 rounded-lg text-center text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-zinc-500 mb-0.5">
                          {t("templateForm.repsLabel")}
                        </label>
                        <input
                          type="text"
                          value={ex.targetReps}
                          onChange={(e) =>
                            handleUpdateExercise(
                              idx,
                              "targetReps",
                              e.target.value
                            )
                          }
                          placeholder="12"
                          className="w-full px-2 py-1.5 rounded-lg text-center text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-primary-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-zinc-500 mb-0.5">
                          {t("templateForm.restLabel")}
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={ex.targetRestSec}
                          onChange={(e) =>
                            handleUpdateExercise(idx, "targetRestSec", e.target.value)
                          }
                          onBlur={(e) =>
                            handleUpdateExercise(
                              idx,
                              "targetRestSec",
                              clampIntString(e.target.value, 0, 999, 0)
                            )
                          }
                          step={15}
                          min={0}
                          className="w-full px-2 py-1.5 rounded-lg text-center text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500"
                        />
                      </div>
                    </div>

                    {/* Notes field */}
                    <input
                      type="text"
                      value={ex.notes}
                      onChange={(e) =>
                        handleUpdateExercise(idx, "notes", e.target.value)
                      }
                      placeholder={t("templateForm.notesPlaceholder")}
                      className="mt-2 w-full px-2 py-1.5 rounded-lg text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder-zinc-600 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Add exercise button */}
            {exercises.length > 0 && (
              <button
                onClick={() => setShowPicker(true)}
                className={cn(
                  "w-full mt-3 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all",
                  "border border-dashed border-zinc-700 text-zinc-400",
                  "hover:border-primary-500/50 hover:text-primary-400"
                )}
              >
                <Plus className="w-4 h-4" />
                {t("templateForm.addExerciseMore")}
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-zinc-800 flex gap-3">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            {tCommon("cancel")}
          </Button>
          <Button
            onClick={handleSave}
            loading={saving}
            disabled={!name.trim() || exercises.length === 0}
            className="flex-1"
          >
            {editTemplate ? t("templateForm.saveEdit") : t("templateForm.createTemplate")}
          </Button>
        </div>

        {/* Exercise picker */}
        <ExercisePickerModal
          isOpen={showPicker}
          onClose={() => setShowPicker(false)}
          onSelect={handleAddExercise}
          selectedIds={selectedExerciseIds}
        />
      </div>
    </div>
  );
}
