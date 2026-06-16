"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Camera, ScanBarcode, Sparkles, Check, Pencil, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { MEAL_TYPES, MEAL_QUALITIES } from "@/lib/constants";
import { MealPhotoEstimateModal } from "./meal-photo-estimate-modal";
import { MealBarcodeEstimateModal } from "./meal-barcode-estimate-modal";
import {
  MealItemsEditor,
  MealItemsTotals,
  computeMealTotals,
  inferUnitFromItem,
  parsePortion,
  formatPortion,
} from "./meal-items-editor";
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
  caloriesKcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  estimateSource?: string | null;
  items?: Array<{
    name: string;
    portion?: string | null;
    caloriesKcal?: number | null;
    proteinG?: number | null;
    carbsG?: number | null;
    fatG?: number | null;
  }>;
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
  const t = useTranslations("meals");
  const tCommon = useTranslations("common");
  const tData = useTranslations("data");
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
  const [pendingTextBaseline, setPendingTextBaseline] = useState<MealPhotoEstimateItem[] | undefined>(undefined);
  const [pendingTextQuality, setPendingTextQuality] = useState<string>("ok");
  const [isEditingTextEstimate, setIsEditingTextEstimate] = useState(false);
  // Manual entry: user types macros directly (no AI), reusing the items editor.
  const [isManualEntry, setIsManualEntry] = useState(false);

  const pendingTextTotals = pendingTextItems.length > 0 ? computeMealTotals(pendingTextItems) : null;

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

        // Restore macros + items so they appear in the badge (and stay savable).
        if (editMeal.caloriesKcal != null) {
          const restoredItems: MealPhotoEstimateItem[] = (editMeal.items || []).map(it => ({
            name: it.name,
            estimatedPortion: it.portion || undefined,
            caloriesKcal: it.caloriesKcal ?? undefined,
            macros:
              it.proteinG != null || it.carbsG != null || it.fatG != null
                ? {
                    proteinG: it.proteinG ?? 0,
                    carbsG: it.carbsG ?? 0,
                    fatG: it.fatG ?? 0,
                  }
                : undefined,
          }));
          const qualityVal = (["healthy", "ok", "heavy"] as const).includes(editMeal.quality as "healthy" | "ok" | "heavy")
            ? (editMeal.quality as "healthy" | "ok" | "heavy")
            : "ok";
          setEstimateResult({
            items: restoredItems,
            totals: {
              caloriesKcal: editMeal.caloriesKcal,
              macros: {
                proteinG: editMeal.proteinG ?? 0,
                carbsG: editMeal.carbsG ?? 0,
                fatG: editMeal.fatG ?? 0,
              },
            },
            suggestedQuality: qualityVal,
          });
          const src = editMeal.estimateSource;
          setEstimateSource(
            src === "photo" || src === "text" || src === "barcode" ? src : "text",
          );
        }
      } else {
        setDate(defaultDate || new Date().toISOString().split("T")[0]);
      }
    }
  }, [editMeal, isOpen, defaultDate]);

  const handleShowTextEstimate = (result: MealPhotoEstimateResult) => {
    const normalizedItems: MealPhotoEstimateItem[] = result.items.map(item => {
      const parsed = parsePortion(item.estimatedPortion || "");
      const heuristicUnit = inferUnitFromItem(item.name, item.estimatedPortion || "");
      // If the item is clearly a liquid by name, force ml even when the AI returned "Xg".
      // (e.g. AI says "1000g de leite" when user typed "1 litro de leite" — assume 1g≈1ml.)
      const unit = heuristicUnit === "ml" ? "ml" : (parsed?.unit ?? "g");
      const value = parsed?.value ?? 0;
      return {
        ...item,
        estimatedPortion: value > 0 ? formatPortion(value, unit) : item.estimatedPortion,
        macros: item.macros ? { ...item.macros } : undefined,
      };
    });

    setPendingTextItems(normalizedItems);
    setPendingTextBaseline(normalizedItems);
    setPendingTextQuality(result.suggestedQuality);
    setIsEditingTextEstimate(true);
  };

  const handleApplyTextEstimate = () => {
    if (!pendingTextTotals || pendingTextItems.length === 0) return;
    // Manual entries can be left unnamed — give them a sensible fallback.
    const namedItems = pendingTextItems.map((it) => ({
      ...it,
      name: it.name?.trim() || t("form.manualItems"),
    }));
    const finalResult: MealPhotoEstimateResult = {
      items: namedItems,
      totals: pendingTextTotals,
      suggestedQuality: pendingTextQuality as "healthy" | "ok" | "heavy",
    };
    handleApplyEstimate(finalResult, "text");
    setPendingTextItems([]);
    setPendingTextBaseline(undefined);
    setIsEditingTextEstimate(false);
    setIsManualEntry(false);
  };

  const handleCancelTextEstimate = () => {
    setPendingTextItems([]);
    setPendingTextBaseline(undefined);
    setIsEditingTextEstimate(false);
    setIsManualEntry(false);
  };

  const makeBlankItem = (): MealPhotoEstimateItem => ({
    name: "",
    estimatedPortion: "",
    caloriesKcal: 0,
    macros: { proteinG: 0, carbsG: 0, fatG: 0 },
  });

  const handleStartManualEntry = () => {
    const blank = [makeBlankItem()];
    setPendingTextItems(blank);
    setPendingTextBaseline(undefined); // no proportional recalc — values are absolute
    setPendingTextQuality("ok");
    setIsManualEntry(true);
    setIsEditingTextEstimate(true);
  };

  const handleAddManualItem = () => {
    setPendingTextItems((prev) => [...prev, makeBlankItem()]);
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
          onSuccess(t("form.mealUpdated"));
        } else {
          const data = await res.json();
          onSuccess(t("form.mealLogged"), data.xp, data.coins);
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
    setPendingTextBaseline(undefined);
    setIsEditingTextEstimate(false);
    setIsManualEntry(false);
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
      >
        <div
          className="bg-white dark:bg-surface-card rounded-t-2xl sm:rounded-2xl w-full max-w-md h-[100dvh] sm:h-auto sm:max-h-[85vh] flex flex-col animate-in slide-in-from-bottom duration-300 overscroll-contain"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-5 pt-5 pb-2 flex-shrink-0">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {isEditing ? t("form.editTitle") : t("form.createTitle")}
            </h2>
            <button
              onClick={handleClose}
              className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 space-y-3.5 pt-1 pb-3">
              {/* === O QUE VOCÊ COMEU (campo principal — alimenta a IA) === */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {t("form.whatDidYouEat")}
                  </label>
                  <span className="text-[10px] uppercase tracking-wider text-primary-400 font-medium">
                    {t("form.aiCalculatesMacros")}
                  </span>
                </div>
                <div className="relative">
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t("form.notePlaceholder")}
                    rows={3}
                    className={cn(
                      "w-full px-4 py-3 pr-[88px] rounded-xl border resize-none transition-colors text-sm leading-snug",
                      "bg-white dark:bg-surface-elevated",
                      "border-zinc-300 dark:border-slate-600",
                      "text-zinc-900 dark:text-zinc-100",
                      "placeholder-zinc-400 dark:placeholder-zinc-500",
                      "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    )}
                  />
                  <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
                    <MicButton
                      onTranscription={(t) => setNote(t)}
                      disabled={textEstimate.loading}
                    />
                    <button
                      type="button"
                      disabled={!note.trim() || textEstimate.loading}
                      onClick={async () => {
                        const result = await textEstimate.estimate(note);
                        if (result) handleShowTextEstimate(result);
                      }}
                      className="h-9 w-9 flex items-center justify-center rounded-lg bg-primary-600 hover:bg-primary-500 text-white transition-colors disabled:opacity-30 disabled:pointer-events-none shadow-sm shadow-primary-500/20"
                      title={t("form.estimateMacros")}
                    >
                      {textEstimate.loading ? <DotSpinner size="sm" /> : <Sparkles className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                {textEstimate.error && (
                  <p className="text-xs text-red-400 mt-1.5">{textEstimate.error}</p>
                )}
              </div>

              {/* Items editor — used both for AI estimate review and manual entry */}
              {isEditingTextEstimate && pendingTextItems.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-primary-400">
                      {isManualEntry ? t("form.manualItems") : t("form.estimatedItems")}
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelTextEstimate}
                      className="text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                    >
                      {tCommon("cancel")}
                    </button>
                  </div>

                  <MealItemsEditor
                    items={pendingTextItems}
                    onItemsChange={setPendingTextItems}
                    baselineItems={isManualEntry ? undefined : pendingTextBaseline}
                    enableUnitToggle
                    editableName={isManualEntry}
                  />

                  {isManualEntry && (
                    <button
                      type="button"
                      onClick={handleAddManualItem}
                      className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t("form.addItem")}
                    </button>
                  )}

                  {pendingTextTotals && <MealItemsTotals totals={pendingTextTotals} />}

                  <Button
                    type="button"
                    onClick={handleApplyTextEstimate}
                    disabled={pendingTextItems.length === 0}
                    className="w-full gap-1"
                    size="sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {isManualEntry ? t("form.confirmManual") : t("form.applyEstimate")}
                  </Button>
                </div>
              )}

              {isEditingTextEstimate && pendingTextItems.length === 0 && (
                <div className="text-center py-3">
                  <p className="text-xs text-zinc-500">{t("form.allItemsRemoved")}</p>
                  <button type="button" onClick={handleCancelTextEstimate} className="text-xs text-primary-400 mt-1">
                    {tCommon("cancel")}
                  </button>
                </div>
              )}

              {/* Estimate badge if applied */}
              {estimateResult && !isEditingTextEstimate && (
                <div className="p-3 rounded-xl bg-primary-500/10 border border-primary-500/20">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-primary-400">{t("form.estimateApplied")}</span>
                    <div className="flex items-center gap-3">
                      {estimateResult.items.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            // Reopen inline editor with current items
                            const clonedItems = estimateResult.items.map(it => ({
                              ...it,
                              macros: it.macros ? { ...it.macros } : undefined,
                            }));
                            setPendingTextItems(clonedItems);
                            setPendingTextBaseline(clonedItems);
                            setPendingTextQuality(estimateResult.suggestedQuality);
                            setIsEditingTextEstimate(true);
                            setEstimateResult(null);
                          }}
                          className="text-xs text-primary-400 hover:text-primary-300"
                        >
                          {t("form.editItems")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEstimateResult(null);
                          setEstimateSource(null);
                          if (!isEditing) setNote("");
                        }}
                        className="text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                      >
                        {tCommon("remove")}
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 mt-1">
                    {estimateResult.totals.caloriesKcal} kcal — P:{estimateResult.totals.macros.proteinG}g C:{estimateResult.totals.macros.carbsG}g G:{estimateResult.totals.macros.fatG}g
                  </p>
                </div>
              )}

              {/* Estimation / manual-entry buttons (hidden while reviewing items) */}
              {!isEditingTextEstimate && !estimateResult && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEstimateModal(true)}
                      className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors"
                    >
                      <Camera className="w-4 h-4" />
                      {t("form.estimateByPhoto")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBarcodeModal(true)}
                      className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors"
                    >
                      <ScanBarcode className="w-4 h-4" />
                      {t("form.barcode")}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartManualEntry}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                    {t("form.enterManually")}
                  </button>
                </div>
              )}

              {/* === Metadados (tipo/qualidade/data/hora) === */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wider">
                    {t("form.typeLabel")}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MEAL_TYPES.map((mealType) => (
                      <button
                        key={mealType.type}
                        type="button"
                        onClick={() => setType(mealType.type)}
                        className={cn(
                          "py-2 px-1 rounded-lg font-medium transition-colors text-xs flex flex-col items-center gap-0.5",
                          type === mealType.type
                            ? "bg-primary-600 text-white"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                        )}
                        title={tData(`mealTypes.${mealType.type}`)}
                      >
                        <span className="text-base leading-none">{mealType.emoji}</span>
                        <span className="text-[10px] leading-tight truncate w-full">{tData(`mealTypes.${mealType.type}`)}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wider">
                    {t("form.qualityLabel")}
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
                            "py-2 px-3 rounded-lg font-medium transition-colors text-base",
                            quality === mealQuality.quality
                              ? `${bgColors[mealQuality.color as keyof typeof bgColors]} text-white`
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                          )}
                          aria-label={mealQuality.quality}
                        >
                          {mealQuality.emoji}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wider">
                      {t("form.dateLabel")}
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      max={new Date().toISOString().split("T")[0]}
                      className={cn(
                        "block w-full min-w-0 box-border px-2 py-2 text-sm rounded-xl border transition-colors min-h-[40px]",
                        "bg-white dark:bg-surface-elevated border-zinc-300 dark:border-slate-600 text-zinc-900 dark:text-zinc-100",
                        "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent",
                        "appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none",
                        "[&::-webkit-datetime-edit]:p-0 [&::-webkit-date-and-time-value]:text-left",
                      )}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5 uppercase tracking-wider">
                      {t("form.timeLabel")}
                    </label>
                    <input
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className={cn(
                        "block w-full min-w-0 box-border px-2 py-2 text-sm rounded-xl border transition-colors min-h-[40px]",
                        "bg-white dark:bg-surface-elevated border-zinc-300 dark:border-slate-600 text-zinc-900 dark:text-zinc-100",
                        "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent",
                        "appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none",
                        "[&::-webkit-datetime-edit]:p-0 [&::-webkit-date-and-time-value]:text-left",
                      )}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky footer - always visible on mobile */}
            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex-shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? t("form.savingMeal") : isEditing ? t("form.updateMeal") : t("form.saveMeal")}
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
