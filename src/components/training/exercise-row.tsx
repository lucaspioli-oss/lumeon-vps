"use client";

import { Clock, ArrowLeftRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { MUSCLE_GROUP_LABELS } from "@/types/training";

interface ExerciseRowProps {
  exerciseName: string;
  muscleGroup: string;
  targetSets: number;
  targetReps: string;
  targetRestSec: number;
  notes?: string | null;
  position: number;
  onSwap?: () => void;
}

const MUSCLE_COLORS: Record<string, string> = {
  peito: "bg-red-500/15 text-red-400 border-red-500/20",
  costas: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  ombros: "bg-orange-500/15 text-orange-400 border-orange-500/20",
  biceps: "bg-purple-500/15 text-purple-400 border-purple-500/20",
  triceps: "bg-pink-500/15 text-pink-400 border-pink-500/20",
  pernas: "bg-green-500/15 text-green-400 border-green-500/20",
  gluteos: "bg-rose-500/15 text-rose-400 border-rose-500/20",
  abdomen: "bg-yellow-500/15 text-yellow-400 border-yellow-500/20",
  cardio: "bg-cyan-500/15 text-cyan-400 border-cyan-500/20",
  corpo_inteiro: "bg-violet-500/15 text-violet-400 border-violet-500/20",
};

export function ExerciseRow({
  exerciseName,
  muscleGroup,
  targetSets,
  targetReps,
  targetRestSec,
  notes,
  position,
  onSwap,
}: ExerciseRowProps) {
  const t = useTranslations("training");
  const muscleColor =
    MUSCLE_COLORS[muscleGroup] ||
    "bg-zinc-500/15 text-zinc-400 border-zinc-500/20";
  const muscleLabel = MUSCLE_GROUP_LABELS[muscleGroup]
    ? t(`muscleGroups.${muscleGroup}`)
    : muscleGroup;

  const formatRest = (sec: number) => {
    if (sec >= 60) {
      const min = Math.floor(sec / 60);
      const remaining = sec % 60;
      return remaining > 0 ? `${min}:${String(remaining).padStart(2, "0")}` : `${min}min`;
    }
    return `${sec}s`;
  };

  return (
    <div className="py-2">
      <div className="flex items-center gap-3">
        {/* Position number */}
        <span className="text-xs font-bold text-zinc-500 w-5 text-right flex-shrink-0">
          {position}
        </span>

        {/* Exercise name */}
        <span className="text-sm font-medium text-zinc-100 flex-1 min-w-0 truncate">
          {exerciseName}
        </span>

        {/* Sets x Reps badge */}
        <span className="text-xs font-semibold text-primary-400 bg-primary-500/10 border border-primary-500/20 px-2 py-0.5 rounded-lg flex-shrink-0">
          {targetSets}&times;{targetReps}
        </span>

        {/* Rest time */}
        <span className="flex items-center gap-1 text-xs text-zinc-500 flex-shrink-0">
          <Clock className="w-3 h-3" />
          {formatRest(targetRestSec)}
        </span>

        {/* Muscle group badge */}
        <span
          className={cn(
            "text-[10px] font-semibold px-1.5 py-0.5 rounded-full border flex-shrink-0",
            muscleColor
          )}
        >
          {muscleLabel}
        </span>

        {/* Swap button */}
        {onSwap && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onSwap();
            }}
            className="p-1 rounded-md text-zinc-600 hover:text-primary-400 hover:bg-zinc-800 transition-colors flex-shrink-0"
            title={t("exerciseRow.swapTitle")}
          >
            <ArrowLeftRight className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Notes */}
      {notes && (
        <p className="text-xs text-zinc-500 mt-1 ml-8 italic">{notes}</p>
      )}
    </div>
  );
}
