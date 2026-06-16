"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Target,
  Plus,
  ChevronDown,
  ChevronUp,
  ArrowLeftRight,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { WorkoutSetRow } from "./workout-set-row";
import { RestTimer } from "./rest-timer";
import { ExerciseHistoryPopover } from "./exercise-history-popover";
import { SwapExerciseSheet } from "./swap-exercise-sheet";
import { MUSCLE_GROUP_LABELS } from "@/types/training";
import type { WorkoutSetLog, ExercisePR } from "@/types/training";

interface ActiveWorkoutExercise {
  workoutExerciseId: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  targetSets: number;
  targetReps: string;
  targetRestSec: number;
  notes?: string | null;
  substitutions?: string[] | null;
}

interface ActiveWorkoutProps {
  sessionId: string;
  templateId?: string;
  templateName?: string;
  startedAt: string;
  exercises: ActiveWorkoutExercise[];
  onFinish: (summary: {
    xp: number;
    coins: number;
    newBadges: unknown[];
    durationSec: number;
    totalSets: number;
    totalVolume: number;
    exerciseCount: number;
  }) => void;
  onAbandon: () => void;
}

interface LocalSet {
  id: string;
  setNumber: number;
  reps: number | null;
  weightKg: number | null;
  isCompleted: boolean;
  isWarmup: boolean;
}

type ViewMode = "list" | "focus";

export function ActiveWorkout({
  sessionId,
  templateId,
  templateName,
  startedAt,
  exercises,
  onFinish,
  onAbandon,
}: ActiveWorkoutProps) {
  const t = useTranslations("training");
  const tCommon = useTranslations("common");
  // Sets state: keyed by workoutExerciseId
  const [setsMap, setSetsMap] = useState<Map<string, LocalSet[]>>(() => {
    const map = new Map<string, LocalSet[]>();
    exercises.forEach((ex) => {
      const sets: LocalSet[] = Array.from(
        { length: ex.targetSets },
        (_, i) => ({
          id: `${ex.workoutExerciseId}-${i + 1}`,
          setNumber: i + 1,
          reps: null,
          weightKg: null,
          isCompleted: false,
          isWarmup: false,
        })
      );
      map.set(ex.workoutExerciseId, sets);
    });
    return map;
  });

  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [focusExerciseIndex, setFocusExerciseIndex] = useState(0);
  const [expandedExercises, setExpandedExercises] = useState<Set<string>>(
    () => new Set(exercises.map((e) => e.workoutExerciseId))
  );
  const [showRestTimer, setShowRestTimer] = useState(false);
  const [restTimerSeconds, setRestTimerSeconds] = useState(60);
  const [elapsed, setElapsed] = useState(0);
  const [historyExerciseId, setHistoryExerciseId] = useState<string | null>(
    null
  );
  const [historyExerciseName, setHistoryExerciseName] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [showAbandonConfirm, setShowAbandonConfirm] = useState(false);
  const [prMap, setPrMap] = useState<Map<string, number>>(new Map());
  const [swapExercise, setSwapExercise] = useState<ActiveWorkoutExercise | null>(null);
  const [localExercises, setLocalExercises] = useState<ActiveWorkoutExercise[]>(exercises);

  const elapsedRef = useRef(0);
  const touchStartX = useRef(0);
  const startedAtMs = useRef(new Date(startedAt).getTime());

  useEffect(() => {
    startedAtMs.current = new Date(startedAt).getTime();
  }, [startedAt]);

  // Elapsed time — derived from wall-clock so it stays correct across tab throttling,
  // screen lock, and device sleep (setInterval gets paused/throttled in background).
  useEffect(() => {
    const tick = () => {
      const sec = Math.max(0, Math.floor((Date.now() - startedAtMs.current) / 1000));
      elapsedRef.current = sec;
      setElapsed(sec);
    };
    tick();
    const interval = setInterval(tick, 1000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, []);

  // Fetch PRs for all exercises
  useEffect(() => {
    async function fetchPRs() {
      try {
        const ids = exercises.map((e) => e.exerciseId);
        const uniqueIds = [...new Set(ids)];
        const res = await fetch("/api/training/exercises/prs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ exerciseIds: uniqueIds }),
        });
        if (res.ok) {
          const data = await res.json();
          const map = new Map<string, number>();
          (data.prs as ExercisePR[])?.forEach((pr) => {
            map.set(pr.exerciseId, pr.maxWeightKg);
          });
          setPrMap(map);
        }
      } catch {
        // ignore
      }
    }
    if (exercises.length > 0) fetchPRs();
  }, [exercises]);

  const formatElapsed = useCallback((sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }, []);

  const toggleExpanded = (exerciseId: string) => {
    setExpandedExercises((prev) => {
      const next = new Set(prev);
      if (next.has(exerciseId)) {
        next.delete(exerciseId);
      } else {
        next.add(exerciseId);
      }
      return next;
    });
  };

  const handleUpdateSet = (
    workoutExerciseId: string,
    setIndex: number,
    data: { reps?: number; weightKg?: number }
  ) => {
    setSetsMap((prev) => {
      const map = new Map(prev);
      const sets = [...(map.get(workoutExerciseId) || [])];
      const set = { ...sets[setIndex] };
      if (data.reps !== undefined) set.reps = data.reps ?? null;
      if (data.weightKg !== undefined) set.weightKg = data.weightKg ?? null;
      sets[setIndex] = set;
      map.set(workoutExerciseId, sets);
      return map;
    });
  };

  const handleCompleteSet = async (
    workoutExerciseId: string,
    setIndex: number,
    exercise: ActiveWorkoutExercise
  ) => {
    const sets = setsMap.get(workoutExerciseId);
    if (!sets || sets[setIndex].isCompleted) return;

    const set = sets[setIndex];

    // Optimistic update
    setSetsMap((prev) => {
      const map = new Map(prev);
      const updatedSets = [...(map.get(workoutExerciseId) || [])];
      updatedSets[setIndex] = { ...updatedSets[setIndex], isCompleted: true };
      map.set(workoutExerciseId, updatedSets);
      return map;
    });

    // Show rest timer
    setRestTimerSeconds(exercise.targetRestSec);
    setShowRestTimer(true);

    // POST to API
    try {
      await fetch(`/api/training/sessions/${sessionId}/sets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workoutExerciseId,
          exerciseId: exercise.exerciseId,
          exerciseName: exercise.exerciseName,
          setNumber: set.setNumber,
          reps: set.reps,
          weightKg: set.weightKg,
          isWarmup: set.isWarmup,
        }),
      });
    } catch (err) {
      console.error("Failed to save set:", err);
    }
  };

  const handleAddSet = (workoutExerciseId: string) => {
    setSetsMap((prev) => {
      const map = new Map(prev);
      const sets = [...(map.get(workoutExerciseId) || [])];
      const nextNumber = sets.length + 1;
      sets.push({
        id: `${workoutExerciseId}-${nextNumber}`,
        setNumber: nextNumber,
        reps: null,
        weightKg: null,
        isCompleted: false,
        isWarmup: false,
      });
      map.set(workoutExerciseId, sets);
      return map;
    });
  };

  const handleSwapExercise = async (
    oldExercise: ActiveWorkoutExercise,
    newExerciseId: string,
    newExerciseName: string,
    newMuscleGroup: string
  ) => {
    // Update local state
    setLocalExercises((prev) =>
      prev.map((ex) =>
        ex.workoutExerciseId === oldExercise.workoutExerciseId
          ? {
              ...ex,
              exerciseId: newExerciseId,
              exerciseName: newExerciseName,
              muscleGroup: newMuscleGroup,
              substitutions: [],
            }
          : ex
      )
    );

    // Call API to update session sets
    try {
      await fetch(`/api/training/sessions/${sessionId}/swap-exercise`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workoutExerciseId: oldExercise.workoutExerciseId,
          newExerciseId,
        }),
      });
    } catch (err) {
      console.error("Failed to swap exercise:", err);
    }
  };

  const handleFinish = async () => {
    setFinishing(true);
    try {
      const res = await fetch(`/api/training/sessions/${sessionId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "completed", durationSec: elapsedRef.current }),
      });
      if (res.ok) {
        const data = await res.json();

        // Calculate totals from local state
        const allSets = Array.from(setsMap.values()).flat();
        const completedSets = allSets.filter((s) => s.isCompleted);
        const totalVolume = completedSets.reduce(
          (sum, s) => sum + (s.reps ?? 0) * (s.weightKg ?? 0),
          0
        );

        onFinish({
          xp: data.xp ?? 0,
          coins: data.coins ?? 0,
          newBadges: data.newBadges ?? [],
          durationSec: elapsedRef.current,
          totalSets: completedSets.length,
          totalVolume,
          exerciseCount: localExercises.length,
        });
      }
    } catch (err) {
      console.error("Failed to finish workout:", err);
    } finally {
      setFinishing(false);
    }
  };

  // Sai do treino sem salvar nada: descarta a sessão (e suas séries) do banco.
  const handleDiscard = async () => {
    try {
      await fetch(`/api/training/sessions/${sessionId}`, { method: "DELETE" });
    } catch (err) {
      console.error("Failed to discard workout:", err);
    }
    onAbandon();
  };

  // Clique no "voltar": se a sessão está totalmente vazia (nenhuma série marcada e
  // nenhum reps/peso digitado), sai direto — provável toque sem querer. Se houver
  // qualquer progresso, confirma antes de descartar pra não perder dado sem aviso.
  const handleBack = () => {
    const hasProgress = Array.from(setsMap.values())
      .flat()
      .some((s) => s.isCompleted || s.reps !== null || s.weightKg !== null);
    if (!hasProgress) {
      handleDiscard();
    } else {
      setShowAbandonConfirm(true);
    }
  };

  const focusExercise = localExercises[focusExerciseIndex];
  const focusSets = focusExercise
    ? setsMap.get(focusExercise.workoutExerciseId) || []
    : [];

  const totalCompletedSets = Array.from(setsMap.values()).reduce(
    (acc, sets) => acc + sets.filter((s) => s.isCompleted).length,
    0
  );

  return (
    <div className="flex flex-col h-full min-h-screen bg-surface-base">
      {/* Top bar */}
      <div className="sticky top-0 z-30 bg-surface-base/90 backdrop-blur-md border-b border-zinc-800 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={handleBack}
              aria-label={t("activeWorkout.back")}
              className="p-2 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-sm font-bold text-zinc-100">
                {templateName || t("freeWorkout")}
              </h2>
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <Clock className="w-3 h-3" />
                <span className="tabular-nums">{formatElapsed(elapsed)}</span>
                <span>|</span>
                <span>{t("activeWorkout.setsCount", { count: totalCompletedSets })}</span>
              </div>
            </div>
          </div>

          {/* Mode toggle */}
          <div className="flex items-center gap-1 bg-zinc-800 rounded-lg p-0.5">
            <button
              onClick={() => setViewMode("list")}
              className={cn(
                "p-1.5 rounded-md transition-colors",
                viewMode === "list"
                  ? "bg-primary-600 text-white"
                  : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("focus")}
              className={cn(
                "p-1.5 rounded-md transition-colors",
                viewMode === "focus"
                  ? "bg-primary-600 text-white"
                  : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              <Target className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto pb-36 lg:pb-24">
        {/* List mode */}
        {viewMode === "list" && (
          <div className="px-4 py-3 space-y-3">
            {localExercises.map((exercise) => {
              const sets = setsMap.get(exercise.workoutExerciseId) || [];
              const isExpanded = expandedExercises.has(
                exercise.workoutExerciseId
              );
              const completedCount = sets.filter((s) => s.isCompleted).length;

              return (
                <div
                  key={exercise.workoutExerciseId}
                  className="bg-surface-card rounded-xl border border-zinc-800 overflow-hidden"
                >
                  {/* Exercise header */}
                  <div className="flex items-center gap-1 px-4 py-3">
                    <button
                      onClick={() =>
                        toggleExpanded(exercise.workoutExerciseId)
                      }
                      className="flex-1 flex items-center gap-3 text-left min-w-0"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-zinc-100 truncate">
                            {exercise.exerciseName}
                          </span>
                          <span className="text-[10px] font-semibold text-primary-400 bg-primary-500/10 border border-primary-500/20 px-1.5 py-0.5 rounded-full flex-shrink-0">
                            {MUSCLE_GROUP_LABELS[exercise.muscleGroup]
                              ? t(`muscleGroups.${exercise.muscleGroup}`)
                              : exercise.muscleGroup}
                          </span>
                        </div>
                        <span className="text-xs text-zinc-500">
                          {completedCount}/{sets.length} séries
                        </span>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-zinc-500 flex-shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-zinc-500 flex-shrink-0" />
                      )}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSwapExercise(exercise);
                      }}
                      className="p-1.5 rounded-lg text-zinc-600 hover:text-primary-400 hover:bg-zinc-800 transition-colors flex-shrink-0"
                      title={t("activeWorkout.swapTitle")}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Sets */}
                  {isExpanded && (
                    <div className="px-3 pb-3 space-y-1">
                      {/* Column headers */}
                      <div className="flex items-center gap-2 px-2 py-1 text-[10px] font-bold text-zinc-600 uppercase">
                        <span className="w-8 text-center">{t("activeWorkout.colSet")}</span>
                        <span className="w-16 text-center">{t("activeWorkout.colPrevious")}</span>
                        <span className="w-16 text-center">{t("activeWorkout.colReps")}</span>
                        <span className="w-[4.5rem] text-center">{t("activeWorkout.colWeight")}</span>
                        <span className="w-9" />
                      </div>

                      {sets.map((set, idx) => (
                        <WorkoutSetRow
                          key={set.id}
                          setNumber={set.setNumber}
                          targetReps={exercise.targetReps}
                          reps={set.reps}
                          weightKg={set.weightKg}
                          isCompleted={set.isCompleted}
                          isWarmup={set.isWarmup}
                          prWeightKg={prMap.get(exercise.exerciseId) ?? null}
                          onUpdate={(data) =>
                            handleUpdateSet(
                              exercise.workoutExerciseId,
                              idx,
                              data
                            )
                          }
                          onComplete={() =>
                            handleCompleteSet(
                              exercise.workoutExerciseId,
                              idx,
                              exercise
                            )
                          }
                        />
                      ))}

                      {/* Add set button */}
                      <button
                        onClick={() =>
                          handleAddSet(exercise.workoutExerciseId)
                        }
                        className="w-full flex items-center justify-center gap-1 py-2 text-xs font-medium text-zinc-500 hover:text-primary-400 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        {t("activeWorkout.addSet")}
                      </button>

                      {/* Notes */}
                      {exercise.notes && (
                        <p className="text-xs text-zinc-500 italic px-2 pt-1 border-t border-zinc-800">
                          {exercise.notes}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Focus mode */}
        {viewMode === "focus" && focusExercise && (
          <div
            className="px-4 py-4"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              const delta = e.changedTouches[0].clientX - touchStartX.current;
              if (delta < -50)
                setFocusExerciseIndex((i) =>
                  Math.min(localExercises.length - 1, i + 1)
                );
              if (delta > 50)
                setFocusExerciseIndex((i) => Math.max(0, i - 1));
            }}
          >
            {/* Exercise info */}
            <div className="text-center mb-6">
              <h3 className="text-xl font-bold text-zinc-100 mb-1">
                {focusExercise.exerciseName}
              </h3>
              <span className="text-xs font-semibold text-primary-400 bg-primary-500/10 border border-primary-500/20 px-2 py-0.5 rounded-full">
                {MUSCLE_GROUP_LABELS[focusExercise.muscleGroup]
                  ? t(`muscleGroups.${focusExercise.muscleGroup}`)
                  : focusExercise.muscleGroup}
              </span>

              {/* History button */}
              <button
                onClick={() => {
                  setHistoryExerciseId(focusExercise.exerciseId);
                  setHistoryExerciseName(focusExercise.exerciseName);
                }}
                className="ml-3 text-xs text-zinc-500 hover:text-zinc-300 transition-colors underline"
              >
                <Clock className="w-3 h-3 inline mr-1" />
                {t("activeWorkout.history")}
              </button>

              {/* Swap button */}
              <button
                onClick={() => setSwapExercise(focusExercise)}
                className="ml-3 text-xs text-zinc-500 hover:text-primary-400 transition-colors underline"
              >
                <ArrowLeftRight className="w-3 h-3 inline mr-1" />
                {t("activeWorkout.swap")}
              </button>

              {focusExercise.notes && (
                <p className="text-xs text-zinc-500 italic mt-2">
                  {focusExercise.notes}
                </p>
              )}
            </div>

            {/* Sets */}
            <div className="bg-surface-card rounded-xl border border-zinc-800 p-3 space-y-1">
              {/* Column headers */}
              <div className="flex items-center gap-2 px-2 py-1 text-[10px] font-bold text-zinc-600 uppercase">
                <span className="w-8 text-center">{t("activeWorkout.colSet")}</span>
                <span className="w-16 text-center">{t("activeWorkout.colPrevious")}</span>
                <span className="w-16 text-center">{t("activeWorkout.colReps")}</span>
                <span className="w-[4.5rem] text-center">{t("activeWorkout.colWeight")}</span>
                <span className="w-9" />
              </div>

              {focusSets.map((set, idx) => (
                <WorkoutSetRow
                  key={set.id}
                  setNumber={set.setNumber}
                  targetReps={focusExercise.targetReps}
                  reps={set.reps}
                  weightKg={set.weightKg}
                  isCompleted={set.isCompleted}
                  isWarmup={set.isWarmup}
                  prWeightKg={prMap.get(focusExercise.exerciseId) ?? null}
                  onUpdate={(data) =>
                    handleUpdateSet(
                      focusExercise.workoutExerciseId,
                      idx,
                      data
                    )
                  }
                  onComplete={() =>
                    handleCompleteSet(
                      focusExercise.workoutExerciseId,
                      idx,
                      focusExercise
                    )
                  }
                />
              ))}

              <button
                onClick={() =>
                  handleAddSet(focusExercise.workoutExerciseId)
                }
                className="w-full flex items-center justify-center gap-1 py-2 text-xs font-medium text-zinc-500 hover:text-primary-400 transition-colors"
              >
                <Plus className="w-3 h-3" />
                {t("activeWorkout.addSet")}
              </button>
            </div>

            {/* Focus navigation */}
            <div className="flex items-center justify-between mt-6">
              <button
                onClick={() =>
                  setFocusExerciseIndex(Math.max(0, focusExerciseIndex - 1))
                }
                disabled={focusExerciseIndex === 0}
                className={cn(
                  "flex items-center gap-1 px-4 py-2 rounded-xl text-sm font-medium transition-all",
                  focusExerciseIndex === 0
                    ? "text-zinc-600 cursor-not-allowed"
                    : "text-zinc-300 bg-zinc-800 hover:bg-zinc-700 active:scale-[0.98]"
                )}
              >
                <ChevronLeft className="w-4 h-4" />
                {tCommon("previous")}
              </button>

              <span className="text-xs text-zinc-500">
                {focusExerciseIndex + 1} / {localExercises.length}
              </span>

              <button
                onClick={() =>
                  setFocusExerciseIndex(
                    Math.min(localExercises.length - 1, focusExerciseIndex + 1)
                  )
                }
                disabled={focusExerciseIndex === localExercises.length - 1}
                className={cn(
                  "flex items-center gap-1 px-4 py-2 rounded-xl text-sm font-medium transition-all",
                  focusExerciseIndex === localExercises.length - 1
                    ? "text-zinc-600 cursor-not-allowed"
                    : "text-zinc-300 bg-zinc-800 hover:bg-zinc-700 active:scale-[0.98]"
                )}
              >
                {tCommon("next")}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom bar — above bottom-nav (h-16 on mobile) */}
      <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] lg:bottom-0 left-0 right-0 z-30 bg-surface-base/90 backdrop-blur-md border-t border-zinc-800 px-4 py-3">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          <div className="flex items-center gap-2 text-sm text-zinc-400">
            <Clock className="w-4 h-4" />
            <span className="tabular-nums font-medium">
              {formatElapsed(elapsed)}
            </span>
          </div>

          <button
            onClick={handleFinish}
            disabled={finishing}
            className={cn(
              "flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-sm transition-all",
              "bg-primary-600 text-white hover:bg-primary-700 active:scale-[0.98]",
              "disabled:opacity-50 disabled:cursor-not-allowed"
            )}
          >
            {finishing ? t("activeWorkout.finishing") : t("activeWorkout.finish")}
          </button>
        </div>
      </div>

      {/* Rest timer */}
      {showRestTimer && (
        <RestTimer
          initialSeconds={restTimerSeconds}
          onDismiss={() => setShowRestTimer(false)}
          onFinish={() => setShowRestTimer(false)}
        />
      )}

      {/* Exercise history popover */}
      {historyExerciseId && (
        <ExerciseHistoryPopover
          exerciseId={historyExerciseId}
          exerciseName={historyExerciseName}
          isOpen={!!historyExerciseId}
          onClose={() => setHistoryExerciseId(null)}
        />
      )}

      {/* Swap exercise sheet */}
      <SwapExerciseSheet
        isOpen={!!swapExercise}
        onClose={() => setSwapExercise(null)}
        currentExerciseName={swapExercise?.exerciseName || ""}
        muscleGroup={swapExercise?.muscleGroup || ""}
        substitutions={swapExercise?.substitutions || []}
        onSwap={(newId, newName, newMuscleGroup) => {
          if (swapExercise) {
            handleSwapExercise(swapExercise, newId, newName, newMuscleGroup);
          }
        }}
      />

      {/* Discard (sair sem salvar) confirmation */}
      {showAbandonConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-surface-card rounded-2xl p-6 w-full max-w-sm border border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-100 mb-2">
              {t("activeWorkout.discardTitle")}
            </h3>
            <p className="text-sm text-zinc-400 mb-6">
              {t("activeWorkout.discardBody")}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowAbandonConfirm(false)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700 transition-colors"
              >
                {t("activeWorkout.keepTraining")}
              </button>
              <button
                onClick={handleDiscard}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                {t("activeWorkout.discardConfirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
