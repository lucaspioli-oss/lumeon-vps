"use client";

import { useState } from "react";
import { Play, Pencil, Trash2, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ExerciseRow } from "./exercise-row";
import { SwapExerciseSheet } from "./swap-exercise-sheet";
import { formatDistanceToNowStrict } from "date-fns";
import type { WorkoutTemplate, WorkoutTemplateExercise } from "@/types/training";
import { useDateLocale } from "@/lib/hooks/use-date-locale";

interface WorkoutTemplateCardProps {
  template: WorkoutTemplate;
  lastSessionDate?: string | null;
  isTodayTemplate?: boolean;
  onStart: (templateId: string) => void;
  onEdit: (templateId: string) => void;
  onDelete: (templateId: string) => void;
  onExerciseSwapped?: () => void;
}

export function WorkoutTemplateCard({
  template,
  lastSessionDate,
  isTodayTemplate,
  onStart,
  onEdit,
  onDelete,
  onExerciseSwapped,
}: WorkoutTemplateCardProps) {
  const t = useTranslations("training");
  const dfLocale = useDateLocale();
  const sessionCount = template._count?.sessions ?? 0;
  const visibleExercises = template.exercises.slice(0, 5);
  const remainingCount = template.exercises.length - visibleExercises.length;
  const [swapExercise, setSwapExercise] = useState<WorkoutTemplateExercise | null>(null);

  const handleTemplateSwap = async (
    newExerciseId: string,
    _newExerciseName: string,
    _newMuscleGroup: string
  ) => {
    if (!swapExercise) return;
    try {
      const res = await fetch(`/api/training/templates/${template.id}/swap-exercise`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workoutExerciseId: swapExercise.id,
          newExerciseId,
        }),
      });
      if (res.ok) {
        onExerciseSwapped?.();
      }
    } catch (err) {
      console.error("Failed to swap template exercise:", err);
    }
  };

  return (
    <div className="bg-white dark:bg-surface-card rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      {/* Header */}
      <div className="px-4 pt-4 pb-2 flex items-center gap-3">
        {/* Label badge */}
        {template.label && (
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold text-white flex-shrink-0"
            style={{ backgroundColor: template.color || "#8B5CF6" }}
          >
            {template.label}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-zinc-100 truncate">
              {template.name}
            </h3>
            {isTodayTemplate && (
              <span className="text-[10px] font-bold text-green-400 bg-green-500/15 border border-green-500/30 px-1.5 py-0.5 rounded-full flex-shrink-0">
                {t("templateCard.today")}
              </span>
            )}
            {template.isAiGenerated && (
              <span className="flex items-center gap-1 text-[10px] font-semibold text-primary-400 bg-primary-500/10 border border-primary-500/20 px-1.5 py-0.5 rounded-full flex-shrink-0">
                <Sparkles className="w-3 h-3" />
                {t("templateCard.aiBadge")}
              </span>
            )}
          </div>
          {template.description && (
            <p className="text-xs text-zinc-500 truncate mt-0.5">
              {template.description}
            </p>
          )}
        </div>

        {/* Session count + last date */}
        <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
          {sessionCount > 0 && (
            <span className="text-xs font-medium text-zinc-500 bg-zinc-800 px-2 py-1 rounded-lg">
              {sessionCount} {sessionCount === 1 ? t("templateCard.session") : t("templateCard.sessions")}
            </span>
          )}
          {lastSessionDate && (
            <span className="text-[10px] text-zinc-600 px-1">
              {t("templateCard.last", { time: formatDistanceToNowStrict(new Date(lastSessionDate), { locale: dfLocale, addSuffix: false }) })}
            </span>
          )}
        </div>
      </div>

      {/* Exercise list */}
      <div className="px-4 divide-y divide-zinc-800/50">
        {visibleExercises.map((ex) => (
          <ExerciseRow
            key={ex.id}
            exerciseName={ex.exercise.name}
            muscleGroup={ex.exercise.muscleGroup}
            targetSets={ex.targetSets}
            targetReps={ex.targetReps}
            targetRestSec={ex.targetRestSec}
            notes={ex.notes}
            position={ex.position}
            onSwap={() => setSwapExercise(ex)}
          />
        ))}
      </div>

      {remainingCount > 0 && (
        <p className="px-4 py-2 text-xs text-zinc-500">
          {remainingCount === 1
            ? t("templateCard.moreExercise", { count: remainingCount })
            : t("templateCard.moreExercises", { count: remainingCount })}
        </p>
      )}

      {/* Footer */}
      <div className="px-4 py-3 border-t border-zinc-800/50 flex items-center gap-2">
        <button
          onClick={() => onStart(template.id)}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm transition-all",
            "bg-primary-600 text-white hover:bg-primary-700 active:scale-[0.98]"
          )}
        >
          <Play className="w-4 h-4" />
          {t("templateCard.start")}
        </button>

        <button
          onClick={() => onEdit(template.id)}
          className={cn(
            "p-2.5 rounded-xl transition-all",
            "bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200 active:scale-[0.98]"
          )}
        >
          <Pencil className="w-4 h-4" />
        </button>

        <button
          onClick={() => onDelete(template.id)}
          className={cn(
            "p-2.5 rounded-xl transition-all",
            "bg-zinc-800 text-zinc-400 hover:bg-red-900/50 hover:text-red-400 active:scale-[0.98]"
          )}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Swap exercise sheet */}
      <SwapExerciseSheet
        isOpen={!!swapExercise}
        onClose={() => setSwapExercise(null)}
        currentExerciseName={swapExercise?.exercise.name || ""}
        muscleGroup={swapExercise?.exercise.muscleGroup || ""}
        substitutions={swapExercise?.substitutions || []}
        onSwap={handleTemplateSwap}
      />
    </div>
  );
}
