"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Camera, ScanBarcode, Sparkles, Pencil, Trash2, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { MEAL_TYPES, MEAL_QUALITIES } from "@/lib/constants";
import { MealPhotoEstimateModal } from "./meal-photo-estimate-modal";
import { MealBarcodeEstimateModal } from "./meal-barcode-estimate-modal";
import { useMealTextEstimate } from "@/lib/hooks/use-meal-text-estimate";
import { MicButton } from "@/components/voice/mic-button";
import type { MealPhotoEstimateResult, MealPhotoEstimateItem } from "@/types/meal-estimate";
import { emitBadgeUnlock, emitLevelUp } from "@/lib/badge-events";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface EditMeal {
  id: string;
  type: string;
  quality: string;
  time?: string | null;
  note?: string | null;
  date?: string | null;
}

interface MealFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string, xp?: number, coins?: number) => void;
  onRefresh: () => void;
  editMeal?: EditMeal | null;
  defaultDate?: string;
}

const qualityMap: Record<string, string> = {
  healthy: "healthy",
  ok: "ok",
  heavy: "heavy",
  "saudável": "healthy",
  normal: "ok",
  pesada: "heavy",
};

export function MealForm({ isOpen, onClose, onSuccess, onRefresh, editMeal, defaultDate }: MealFormProps) {
  const [type, setType] = useState("lunch");
  const [quality, setQuality] = useState("healthy");
  const [date, setDate] = useState(() => defaultDate || new Date().toISOString().split("T")[0]);
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);

  // Estimation state
  const [showEstimateModal, setShowEstimateModal] = useState(false);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [estimateResult, setEstimateResult] = useState<MealPhotoEstimateResult | null>(null);
  const [estimateSource, setEstimateSource] = useState<"photo" | "text" | "barcode" | null>(null);
  const textEstimate = useMealTextEstimate();

  // Text estimate editing state (shown before applying)
  const [pendingTextItems, setPendingTextItems] = useState<MealPhotoEstimateItem[]>([]);
  const [pendingTextQuality, setPendingTextQuality] = useState<string>("ok");
  const [isEditingTextEstimate, setIsEditingTextEstimate] = useState(false);
  // Original AI values per item — used as base for proportional recalculation (avoids rounding drift)
  const originalEstimateRef = useRef<Map<number, { grams: number; cal: number; proteinG: number; carbsG: number; fatG: number }>>(new Map());

  const pendingTextTotals = useMemo(() => {
    if (pendingTextItems.length === 0) return null;
    return {
      caloriesKcal: Math.round(pendingTextItems.reduce((sum, item) => sum + (item.caloriesKcal || 0), 0)),
      macros: {
        proteinG: Math.round(pendingTextItems.reduce((sum, item) => sum + (item.macros?.proteinG || 0), 0) * 10) / 10,
        carbsG: Math.round(pendingTextItems.reduce((sum, item) => sum + (item.macros?.carbsG || 0), 0) * 10) / 10,
        fatG: Math.round(pendingTextItems.reduce((sum, item) => sum + (item.macros?.fatG || 0), 0) * 10) / 10,
      },
    };
  }, [pendingTextItems]);

  const isEditing = !!editMeal;
  const autoEstimateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAutoEstimatedNote = useRef<string>("");

  // Auto-estimate macros when note changes (2s debounce)
  useEffect(() => {
    if (autoEstimateTimer.current) {
      clearTimeout(autoEstimateTimer.current);
      autoEstimateTimer.current = null;
    }

    const trimmed = note.trim();
    if (
      trimmed.length >= 3 &&
      !textEstimate.loading &&
      !isEditingTextEstimate &&
      !estimateResult &&
      !isEditing &&
      trimmed !== lastAutoEstimatedNote.current
    ) {
      autoEstimateTimer.current = setTimeout(async () => {
        lastAutoEstimatedNote.current = trimmed;
        const result = await textEstimate.estimate(note);
        if (result) handleShowTextEstimate(result);
      }, 2000);
    }

    return () => {
      if (autoEstimateTimer.current) {
        clearTimeout(autoEstimateTimer.current);
        autoEstimateTimer.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note, textEstimate.loading, isEditingTextEstimate, estimateResult, isEditing]);

  // Pre-fill form when editing or set default date
  useEffect(() => {
    if (isOpen) {
      if (editMeal) {
        setType(editMeal.type);
        setQuality(editMeal.quality);
        setTime(editMeal.time || "");
        setNote(editMeal.note || "");
        setDate(editMeal.date || defaultDate || new Date().toISOString().split("T")[0]);
      } else {
        setDate(defaultDate || new Date().toISOString().split("T")[0]);
      }
    }
  }, [editMeal, isOpen, defaultDate]);

  const handleShowTextEstimate = (result: MealPhotoEstimateResult) => {
    const origMap = new Map<number, { grams: number; cal: number; proteinG: number; carbsG: number; fatG: number }>();
    result.items.forEach((item, i) => {
      const grams = parseGrams(item.estimatedPortion || "");
      origMap.set(i, {
        grams: grams || 0,
        cal: item.caloriesKcal || 0,
        proteinG: item.macros?.proteinG || 0,
        carbsG: item.macros?.carbsG || 0,
        fatG: item.macros?.fatG || 0,
      });
    });
    originalEstimateRef.current = origMap;
    setPendingTextItems(result.items.map(item => ({
      ...item,
      macros: item.macros ? { ...item.macros } : undefined,
    })));
    setPendingTextQuality(result.suggestedQuality);
    setIsEditingTextEstimate(true);
  };

  // Extract numeric grams from a portion string like "150g", "150 g", "150"
  const parseGrams = (portion: string): number | null => {
    const match = portion.match(/(\d+(?:[.,]\d+)?)\s*g?$/i);
    if (!match) return null;
    return parseFloat(match[1].replace(",", "."));
  };

  const handleUpdateTextItem = (index: number, field: string, value: string | number) => {
    setPendingTextItems(prev => {
      const updated = [...prev];
      const item = { ...updated[index] };

      if (field === "name") {
        item.name = value as string;
      } else if (field === "estimatedPortion") {
        const newGrams = parseGrams(value as string);
        item.estimatedPortion = value as string;

        // Always recalculate from ORIGINAL AI values to avoid rounding drift
        const orig = originalEstimateRef.current.get(index);
        if (orig && orig.grams > 0 && newGrams && newGrams > 0) {
          const ratio = newGrams / orig.grams;
          item.caloriesKcal = Math.round(orig.cal * ratio);
          item.macros = {
            proteinG: Math.round(orig.proteinG * ratio * 10) / 10,
            carbsG: Math.round(orig.carbsG * ratio * 10) / 10,
            fatG: Math.round(orig.fatG * ratio * 10) / 10,
          };
        }
      } else if (field === "caloriesKcal") {
        item.caloriesKcal = Number(value) || 0;
        // Update originals so gram ratio still works after manual calorie edit
        const orig = originalEstimateRef.current.get(index);
        if (orig) orig.cal = item.caloriesKcal;
      } else if (field === "proteinG") {
        const v = Number(value) || 0;
        item.macros = { ...(item.macros || { proteinG: 0, carbsG: 0, fatG: 0 }), proteinG: v };
        const orig = originalEstimateRef.current.get(index);
        if (orig) orig.proteinG = v;
      } else if (field === "carbsG") {
        const v = Number(value) || 0;
        item.macros = { ...(item.macros || { proteinG: 0, carbsG: 0, fatG: 0 }), carbsG: v };
        const orig = originalEstimateRef.current.get(index);
        if (orig) orig.carbsG = v;
      } else if (field === "fatG") {
        const v = Number(value) || 0;
        item.macros = { ...(item.macros || { proteinG: 0, carbsG: 0, fatG: 0 }), fatG: v };
        const orig = originalEstimateRef.current.get(index);
        if (orig) orig.fatG = v;
      }

      updated[index] = item;
      return updated;
    });
  };

  const handleRemoveTextItem = (index: number) => {
    setPendingTextItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleApplyTextEstimate = () => {
    if (!pendingTextTotals || pendingTextItems.length === 0) return;
    const finalResult: MealPhotoEstimateResult = {
      items: pendingTextItems,
      totals: pendingTextTotals,
      suggestedQuality: pendingTextQuality as "healthy" | "ok" | "heavy",
    };
    handleApplyEstimate(finalResult, "text");
    setPendingTextItems([]);
    setIsEditingTextEstimate(false);
  };

  const handleCancelTextEstimate = () => {
    setPendingTextItems([]);
    setIsEditingTextEstimate(false);
  };

  const handleApplyEstimate = (result: MealPhotoEstimateResult, source: "photo" | "text" | "barcode" = "photo") => {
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
        date,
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
          if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);
          if (data.leveledUp) emitLevelUp(data.newLevel, data.newTitle);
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
    setDate(defaultDate || new Date().toISOString().split("T")[0]);
    setTime("");
    setNote("");
    setEstimateResult(null);
    setEstimateSource(null);
    setShowBarcodeModal(false);
    setPendingTextItems([]);
    setIsEditingTextEstimate(false);
    lastAutoEstimatedNote.current = "";
    if (autoEstimateTimer.current) {
      clearTimeout(autoEstimateTimer.current);
      autoEstimateTimer.current = null;
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm"
        onClick={handleClose}
      >
        <div
          className="bg-white dark:bg-surface-card rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[92vh] sm:max-h-[85vh] flex flex-col animate-in slide-in-from-bottom duration-300"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-5 pt-5 pb-2 flex-shrink-0">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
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
            <div className="flex-1 overflow-y-auto px-5 space-y-3.5 pb-2">
              {/* Data */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Data
                </label>
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  max={new Date().toISOString().split("T")[0]}
                />
              </div>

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
                  <MicButton
                    onTranscription={(t) => setNote(t)}
                    disabled={textEstimate.loading}
                    className="mt-0.5"
                  />
                  <button
                    type="button"
                    disabled={!note.trim() || textEstimate.loading}
                    onClick={async () => {
                      const result = await textEstimate.estimate(note);
                      if (result) handleShowTextEstimate(result);
                    }}
                    className="mt-0.5 p-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-400 hover:text-primary-400 hover:border-primary-500/50 transition-colors disabled:opacity-30 disabled:pointer-events-none"
                    title="Estimar macros do texto"
                  >
                    {textEstimate.loading ? <DotSpinner size="sm" /> : <Sparkles className="w-4 h-4" />}
                  </button>
                </div>
                {textEstimate.error && (
                  <p className="text-xs text-red-400 mt-1">{textEstimate.error}</p>
                )}
              </div>

              {/* Text estimate items editor (before applying) */}
              {isEditingTextEstimate && pendingTextItems.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-primary-400">Itens estimados</span>
                    <button
                      type="button"
                      onClick={handleCancelTextEstimate}
                      className="text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                    >
                      Cancelar
                    </button>
                  </div>

                  {pendingTextItems.map((item, i) => (
                    <div key={i} className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/50 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100 flex-1 truncate">{item.name}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTextItem(i)}
                          className="p-1 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors flex-shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Porção (g)</label>
                          <input
                            type="number"
                            value={parseGrams(item.estimatedPortion || "") || ""}
                            onChange={(e) => handleUpdateTextItem(i, "estimatedPortion", e.target.value ? `${e.target.value}g` : "")}
                            placeholder="150"
                            className="w-full bg-zinc-100 dark:bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Calorias</label>
                          <input
                            type="number"
                            value={item.caloriesKcal || 0}
                            onChange={(e) => handleUpdateTextItem(i, "caloriesKcal", e.target.value)}
                            className="w-full bg-zinc-100 dark:bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Prot (g)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={item.macros?.proteinG || 0}
                            onChange={(e) => handleUpdateTextItem(i, "proteinG", e.target.value)}
                            className="w-full bg-zinc-100 dark:bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Carb (g)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={item.macros?.carbsG || 0}
                            onChange={(e) => handleUpdateTextItem(i, "carbsG", e.target.value)}
                            className="w-full bg-zinc-100 dark:bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Gord (g)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={item.macros?.fatG || 0}
                            onChange={(e) => handleUpdateTextItem(i, "fatG", e.target.value)}
                            className="w-full bg-zinc-100 dark:bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Totals + Apply */}
                  {pendingTextTotals && (
                    <div className="p-3 rounded-xl bg-primary-500/10 border border-primary-500/20">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">Total</span>
                        <span className="text-sm font-bold text-primary-400">
                          {pendingTextTotals.caloriesKcal} kcal
                        </span>
                      </div>
                      <div className="flex gap-3 text-[11px] text-zinc-400">
                        <span>P: <strong className="text-zinc-700 dark:text-zinc-200">{pendingTextTotals.macros.proteinG}g</strong></span>
                        <span>C: <strong className="text-zinc-700 dark:text-zinc-200">{pendingTextTotals.macros.carbsG}g</strong></span>
                        <span>G: <strong className="text-zinc-700 dark:text-zinc-200">{pendingTextTotals.macros.fatG}g</strong></span>
                      </div>
                    </div>
                  )}

                  <Button
                    type="button"
                    onClick={handleApplyTextEstimate}
                    disabled={pendingTextItems.length === 0}
                    className="w-full gap-1"
                    size="sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Aplicar estimativa
                  </Button>
                </div>
              )}

              {isEditingTextEstimate && pendingTextItems.length === 0 && (
                <div className="text-center py-3">
                  <p className="text-xs text-zinc-500">Todos os itens foram removidos</p>
                  <button type="button" onClick={handleCancelTextEstimate} className="text-xs text-primary-400 mt-1">
                    Cancelar
                  </button>
                </div>
              )}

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
                      className="text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                    >
                      Remover
                    </button>
                  </div>
                  <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 mt-1">
                    {estimateResult.totals.caloriesKcal} kcal — P:{estimateResult.totals.macros.proteinG}g C:{estimateResult.totals.macros.carbsG}g G:{estimateResult.totals.macros.fatG}g
                  </p>
                </div>
              )}

              {/* Estimation buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowEstimateModal(true)}
                  className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  Estimar por foto
                </button>
                <button
                  type="button"
                  onClick={() => setShowBarcodeModal(true)}
                  className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors"
                >
                  <ScanBarcode className="w-4 h-4" />
                  Código de barras
                </button>
              </div>
            </div>

            {/* Sticky footer - always visible on mobile */}
            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex-shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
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
      <MealBarcodeEstimateModal
        isOpen={showBarcodeModal}
        onClose={() => setShowBarcodeModal(false)}
        onApply={(result) => handleApplyEstimate(result, "barcode")}
      />
    </>
  );
}
