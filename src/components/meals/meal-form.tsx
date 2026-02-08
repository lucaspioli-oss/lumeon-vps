"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Camera, Sparkles, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { MEAL_TYPES, MEAL_QUALITIES } from "@/lib/constants";
import { MealPhotoEstimateModal } from "./meal-photo-estimate-modal";
import { useMealTextEstimate } from "@/lib/hooks/use-meal-text-estimate";
import type { MealPhotoEstimateResult } from "@/types/meal-estimate";

interface EditMeal {
  id: string;
  type: string;
  quality: string;
  time?: string | null;
  note?: string | null;
}

interface MealFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string, xp?: number, coins?: number) => void;
  onRefresh: () => void;
  editMeal?: EditMeal | null;
}

const qualityMap: Record<string, string> = {
  healthy: "healthy",
  ok: "ok",
  heavy: "heavy",
  "saudável": "healthy",
  normal: "ok",
  pesada: "heavy",
};

export function MealForm({ isOpen, onClose, onSuccess, onRefresh, editMeal }: MealFormProps) {
  const [type, setType] = useState("lunch");
  const [quality, setQuality] = useState("healthy");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);

  // Estimation state
  const [showEstimateModal, setShowEstimateModal] = useState(false);
  const [estimateResult, setEstimateResult] = useState<MealPhotoEstimateResult | null>(null);
  const [estimateSource, setEstimateSource] = useState<"photo" | "text" | null>(null);
  const textEstimate = useMealTextEstimate();

  const isEditing = !!editMeal;

  // Pre-fill form when editing
  useEffect(() => {
    if (editMeal && isOpen) {
      setType(editMeal.type);
      setQuality(editMeal.quality);
      setTime(editMeal.time || "");
      setNote(editMeal.note || "");
    }
  }, [editMeal, isOpen]);

  const handleApplyEstimate = (result: MealPhotoEstimateResult, source: "photo" | "text" = "photo") => {
    setEstimateResult(result);
    setEstimateSource(source);

    // Set quality from suggestion
    const mappedQuality = qualityMap[result.suggestedQuality] || "ok";
    setQuality(mappedQuality);

    // Build notes from items
    const itemsSummary = result.items
      .map((item) => {
        let s = item.name;
        if (item.estimatedPortion) s += ` (${item.estimatedPortion})`;
        return s;
      })
      .join(", ");

    const totalsStr = `${result.totals.caloriesKcal}kcal | P:${result.totals.macros.proteinG}g C:${result.totals.macros.carbsG}g G:${result.totals.macros.fatG}g`;
    setNote(`${itemsSummary} — ${totalsStr}`);

    setShowEstimateModal(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const payload: Record<string, unknown> = {
        type,
        quality,
        time,
        note,
      };

      // Include macros if estimate was applied
      if (estimateResult) {
        payload.caloriesKcal = estimateResult.totals.caloriesKcal;
        payload.proteinG = estimateResult.totals.macros.proteinG;
        payload.carbsG = estimateResult.totals.macros.carbsG;
        payload.fatG = estimateResult.totals.macros.fatG;
        payload.estimateSource = estimateSource || "photo";
        payload.estimateJson = estimateResult;
        payload.items = estimateResult.items.map((item) => ({
          name: item.name,
          portion: item.estimatedPortion || null,
          caloriesKcal: item.caloriesKcal,
          proteinG: item.macros?.proteinG,
          carbsG: item.macros?.carbsG,
          fatG: item.macros?.fatG,
        }));
      }

      const url = isEditing ? `/api/meals/${editMeal!.id}` : "/api/meals";
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        if (isEditing) {
          onSuccess("Refeição atualizada!");
        } else {
          const data = await res.json();
          onSuccess("Refeição registrada!", data.xp, data.coins);
        }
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
    setEstimateResult(null);
    setEstimateSource(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
        onClick={handleClose}
      >
        <div
          className="bg-white dark:bg-zinc-900 rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-300"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-6 pt-6 pb-2">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
              {isEditing ? "Editar Refeição" : "Registrar Refeição"}
            </h2>
            <button
              onClick={handleClose}
              className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 space-y-4 pb-2">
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
                <div className="flex gap-2 items-start">
                  <div className="flex-1">
                    <Input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Ex: 5 ovos, 1 tomate picado"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!note.trim() || textEstimate.loading}
                    onClick={async () => {
                      const result = await textEstimate.estimate(note);
                      if (result) handleApplyEstimate(result, "text");
                    }}
                    className="mt-0.5 p-2.5 rounded-xl border border-zinc-700 text-zinc-400 hover:text-primary-400 hover:border-primary-500/50 transition-colors disabled:opacity-30 disabled:pointer-events-none"
                    title="Estimar macros do texto"
                  >
                    {textEstimate.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  </button>
                </div>
                {textEstimate.error && (
                  <p className="text-xs text-red-400 mt-1">{textEstimate.error}</p>
                )}
              </div>

              {/* Estimate badge if applied */}
              {estimateResult && (
                <div className="p-3 rounded-xl bg-primary-500/10 border border-primary-500/20">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-primary-400">Estimativa aplicada</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEstimateResult(null);
                        setEstimateSource(null);
                        setNote("");
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-300"
                    >
                      Remover
                    </button>
                  </div>
                  <p className="text-sm font-semibold text-zinc-100 mt-1">
                    {estimateResult.totals.caloriesKcal} kcal — P:{estimateResult.totals.macros.proteinG}g C:{estimateResult.totals.macros.carbsG}g G:{estimateResult.totals.macros.fatG}g
                  </p>
                </div>
              )}

              {/* Estimate by photo button */}
              <button
                type="button"
                onClick={() => setShowEstimateModal(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-zinc-700 text-sm text-zinc-400 hover:text-zinc-200 hover:border-zinc-500 transition-colors"
              >
                <Camera className="w-4 h-4" />
                Estimar por foto (opcional)
              </button>
            </div>

            {/* Sticky footer - always visible on mobile */}
            <div className="px-6 py-4 border-t border-zinc-800">
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Salvando..." : isEditing ? "Atualizar Refeição" : "Salvar Refeição"}
              </Button>
            </div>
          </form>
        </div>
      </div>

      <MealPhotoEstimateModal
        isOpen={showEstimateModal}
        onClose={() => setShowEstimateModal(false)}
        onApply={(result) => handleApplyEstimate(result, "photo")}
      />
    </>
  );
}
