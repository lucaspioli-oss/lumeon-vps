"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface WorkoutSetRowProps {
  setNumber: number;
  targetReps?: string;
  previousWeight?: number | null;
  previousReps?: number | null;
  reps: number | null;
  weightKg: number | null;
  isCompleted: boolean;
  isWarmup: boolean;
  prWeightKg?: number | null;
  onUpdate: (data: { reps?: number; weightKg?: number }) => void;
  onComplete: () => void;
}

export function WorkoutSetRow({
  setNumber,
  targetReps,
  previousWeight,
  previousReps,
  reps,
  weightKg,
  isCompleted,
  isWarmup,
  prWeightKg,
  onUpdate,
  onComplete,
}: WorkoutSetRowProps) {
  const t = useTranslations("training");
  const isPR =
    isCompleted &&
    !isWarmup &&
    weightKg != null &&
    prWeightKg != null &&
    weightKg > prWeightKg;
  return (
    <div
      className={cn(
        "flex items-center gap-2 py-2 px-2 rounded-lg transition-colors",
        isCompleted && "bg-green-950/20",
        isWarmup && !isCompleted && "bg-zinc-800/30"
      )}
    >
      {/* Set number */}
      <div className="w-8 flex-shrink-0 text-center">
        {isWarmup ? (
          <span className="text-[10px] font-bold text-amber-400 uppercase">
            {t("setRow.warmup")}
          </span>
        ) : (
          <span
            className={cn(
              "text-sm font-bold",
              isCompleted ? "text-green-400" : "text-zinc-500"
            )}
          >
            {setNumber}
          </span>
        )}
      </div>

      {/* Previous data hint */}
      <div className="w-16 flex-shrink-0 text-center">
        {previousReps != null || previousWeight != null ? (
          <span className="text-[10px] text-zinc-600">
            {previousReps ?? "-"}&times;{previousWeight ?? "-"}kg
          </span>
        ) : (
          <span className="text-[10px] text-zinc-700">-</span>
        )}
      </div>

      {/* Reps input */}
      <input
        type="number"
        inputMode="numeric"
        placeholder={targetReps || (previousReps?.toString() ?? t("setRow.repsPlaceholder"))}
        value={reps ?? ""}
        onChange={(e) => {
          const val = e.target.value;
          onUpdate({ reps: val ? Number(val) : undefined });
        }}
        readOnly={isCompleted}
        className={cn(
          "w-16 px-2 py-1.5 rounded-lg text-center text-sm font-medium transition-colors",
          "bg-zinc-800 border border-zinc-700 text-zinc-100 placeholder-zinc-600",
          "focus:outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500",
          isCompleted && "opacity-60 cursor-default"
        )}
      />

      {/* Weight input */}
      <div className="flex items-center gap-1">
        <input
          type="number"
          inputMode="decimal"
          step="0.5"
          placeholder={previousWeight?.toString() ?? "kg"}
          value={weightKg ?? ""}
          onChange={(e) => {
            const val = e.target.value;
            onUpdate({ weightKg: val ? Number(val) : undefined });
          }}
          readOnly={isCompleted}
          className={cn(
            "w-16 px-2 py-1.5 rounded-lg text-center text-sm font-medium transition-colors",
            "bg-zinc-800 border border-zinc-700 text-zinc-100 placeholder-zinc-600",
            "focus:outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500",
            isCompleted && "opacity-60 cursor-default"
          )}
        />
        <span className="text-xs text-zinc-500 flex-shrink-0">kg</span>
      </div>

      {/* Complete button */}
      <button
        onClick={onComplete}
        disabled={isCompleted}
        className={cn(
          "w-9 h-9 rounded-lg flex items-center justify-center transition-all flex-shrink-0",
          isCompleted
            ? "bg-green-600 text-white cursor-default"
            : "bg-zinc-800 border border-zinc-700 text-zinc-500 hover:border-green-600 hover:text-green-400 active:scale-95"
        )}
      >
        <Check className="w-4 h-4" />
      </button>

      {/* PR indicator */}
      {isPR && (
        <span className="text-[10px] font-black text-amber-400 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 rounded-full animate-bounce flex-shrink-0">
          {t("setRow.pr")}
        </span>
      )}
    </div>
  );
}
