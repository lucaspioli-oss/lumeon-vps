"use client";

import { useState, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Camera, Upload, Check, AlertCircle, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMealPhotoEstimate } from "@/lib/hooks/use-meal-photo-estimate";
import type { PlateSize, MealPhotoEstimateResult, MealPhotoEstimateItem } from "@/types/meal-estimate";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { MealItemsEditor, computeMealTotals } from "./meal-items-editor";

interface MealPhotoEstimateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (result: MealPhotoEstimateResult) => void;
}

const PLATE_SIZES: { value: PlateSize; labelKey: string; emoji: string }[] = [
  { value: "small", labelKey: "photo.plateSmall", emoji: "🍽️" },
  { value: "medium", labelKey: "photo.plateMedium", emoji: "🍽️" },
  { value: "large", labelKey: "photo.plateLarge", emoji: "🍽️" },
];

export function MealPhotoEstimateModal({ isOpen, onClose, onApply }: MealPhotoEstimateModalProps) {
  const t = useTranslations("meals");
  const tCommon = useTranslations("common");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [plateSize, setPlateSize] = useState<PlateSize>("medium");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { estimate, loading, error, result, reset } = useMealPhotoEstimate();

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [editableItems, setEditableItems] = useState<MealPhotoEstimateItem[]>([]);
  const [editBaseline, setEditBaseline] = useState<MealPhotoEstimateItem[] | undefined>(undefined);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      setImagePreview(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!imagePreview) return;
    await estimate({
      imageBase64: imagePreview,
      description: description || undefined,
      plateSize,
    });
  };

  const computedTotals = computeMealTotals(isEditing ? editableItems : (result?.items || []));

  const handleStartEdit = () => {
    if (result) {
      const cloned = result.items.map(item => ({
        ...item,
        macros: item.macros ? { ...item.macros } : undefined,
      }));
      setEditableItems(cloned);
      setEditBaseline(cloned);
      setIsEditing(true);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditableItems([]);
    setEditBaseline(undefined);
  };

  const handleApply = () => {
    if (!result) return;
    const finalResult: MealPhotoEstimateResult = isEditing
      ? { items: editableItems, totals: computedTotals, suggestedQuality: result.suggestedQuality }
      : result;
    onApply(finalResult);
    handleClose();
  };

  const handleClose = () => {
    setImagePreview(null);
    setDescription("");
    setPlateSize("medium");
    setIsEditing(false);
    setEditableItems([]);
    setEditBaseline(undefined);
    reset();
    onClose();
  };

  if (!isOpen) return null;

  const qualityLabels: Record<string, string> = {
    healthy: t("quality.healthy"),
    ok: t("quality.ok"),
    heavy: t("quality.heavyFem"),
  };

  const qualityColors: Record<string, string> = {
    healthy: "text-green-400",
    ok: "text-yellow-400",
    heavy: "text-orange-400",
  };

  const displayItems = isEditing ? editableItems : (result?.items || []);
  const displayTotals = isEditing ? computedTotals : result?.totals;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-md max-h-[85vh] overflow-hidden flex flex-col animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-2 flex-shrink-0">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {t("photo.title")}
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!result ? (
          <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-4">
            {/* Image upload */}
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                {t("photo.mealPhoto")}
              </label>

              {imagePreview ? (
                <div className="relative rounded-xl overflow-hidden border border-zinc-700">
                  <img
                    src={imagePreview}
                    alt={t("photo.previewAlt")}
                    className="w-full h-48 object-cover"
                  />
                  <button
                    onClick={() => {
                      setImagePreview(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-36 border-2 border-dashed border-zinc-300 dark:border-zinc-600 rounded-xl flex flex-col items-center justify-center gap-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:border-zinc-500 transition-colors"
                >
                  <Camera className="w-8 h-8" />
                  <span className="text-sm">{t("photo.tapToUpload")}</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                {t("photo.descriptionOptional")}
              </label>
              <Input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("photo.descriptionPlaceholder")}
              />
            </div>

            {/* Plate size */}
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                {t("photo.plateSize")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PLATE_SIZES.map((ps) => (
                  <button
                    key={ps.value}
                    type="button"
                    onClick={() => setPlateSize(ps.value)}
                    className={cn(
                      "py-2 px-3 rounded-lg font-medium transition-colors text-sm",
                      plateSize === ps.value
                        ? "bg-primary-600 text-white"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    {t(ps.labelKey)}
                  </button>
                ))}
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {error}
              </div>
            )}

            {/* Analyze button */}
            <Button
              onClick={handleAnalyze}
              disabled={!imagePreview || loading}
              className="w-full gap-2"
            >
              {loading ? (
                <>
                  <DotSpinner size="sm" />
                  {t("photo.analyzing")}
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  {t("photo.analyze")}
                </>
              )}
            </Button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-3">
            {/* Results — items list */}
            {isEditing ? (
              <>
                <MealItemsEditor
                  items={editableItems}
                  onItemsChange={setEditableItems}
                  baselineItems={editBaseline}
                />
                {editableItems.length === 0 && (
                  <p className="text-center text-sm text-zinc-500 py-4">
                    {t("form.allItemsRemoved")}
                  </p>
                )}
              </>
            ) : (
              <div className="space-y-2">
                {displayItems.map((item, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-lg bg-zinc-800/50 border border-zinc-700/50"
                  >
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100 truncate">{item.name}</p>
                        {item.estimatedPortion && (
                          <p className="text-xs text-zinc-500">{item.estimatedPortion}</p>
                        )}
                      </div>
                      <div className="text-right flex-shrink-0 ml-3">
                        <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                          {item.caloriesKcal} kcal
                        </p>
                        {item.macros && (
                          <p className="text-xs text-zinc-500">
                            P:{item.macros.proteinG}g C:{item.macros.carbsG}g G:{item.macros.fatG}g
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Totals */}
            {displayTotals && (
              <div className="p-3 rounded-xl bg-primary-500/10 border border-primary-500/20">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{t("photo.totalEstimated")}</span>
                  <span className="text-base font-bold text-primary-400">
                    {displayTotals.caloriesKcal} kcal
                  </span>
                </div>
                <div className="flex gap-3 text-xs text-zinc-400">
                  <span>P: <strong className="text-zinc-700 dark:text-zinc-200">{displayTotals.macros.proteinG}g</strong></span>
                  <span>C: <strong className="text-zinc-700 dark:text-zinc-200">{displayTotals.macros.carbsG}g</strong></span>
                  <span>G: <strong className="text-zinc-700 dark:text-zinc-200">{displayTotals.macros.fatG}g</strong></span>
                </div>
                {!isEditing && (
                  <div className="mt-1.5 text-xs">
                    <span className="text-zinc-500">{t("photo.suggestedQuality")}</span>
                    <span className={qualityColors[result.suggestedQuality] || "text-zinc-600 dark:text-zinc-300"}>
                      {qualityLabels[result.suggestedQuality] || result.suggestedQuality}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2">
              {isEditing ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={handleCancelEdit}
                    className="flex-1"
                    size="sm"
                  >
                    {tCommon("cancel")}
                  </Button>
                  <Button
                    onClick={handleApply}
                    className="flex-1 gap-1"
                    size="sm"
                    disabled={editableItems.length === 0}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {t("photo.applyEdited")}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      reset();
                      setIsEditing(false);
                      setEditableItems([]);
                      setImagePreview(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="flex-1"
                    size="sm"
                  >
                    {t("photo.redo")}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={handleStartEdit}
                    className="flex-1 gap-1"
                    size="sm"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {tCommon("edit")}
                  </Button>
                  <Button onClick={handleApply} className="flex-1 gap-1" size="sm">
                    <Check className="w-3.5 h-3.5" />
                    {t("photo.apply")}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
