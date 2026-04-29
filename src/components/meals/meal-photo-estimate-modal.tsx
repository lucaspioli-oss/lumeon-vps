"use client";

import { useState, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Camera, Upload, Check, AlertCircle, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMealPhotoEstimate } from "@/lib/hooks/use-meal-photo-estimate";
import type { PlateSize, MealPhotoEstimateResult, MealPhotoEstimateItem } from "@/types/meal-estimate";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface MealPhotoEstimateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (result: MealPhotoEstimateResult) => void;
}

const PLATE_SIZES: { value: PlateSize; label: string; emoji: string }[] = [
  { value: "small", label: "Pequeno", emoji: "🍽️" },
  { value: "medium", label: "Médio", emoji: "🍽️" },
  { value: "large", label: "Grande", emoji: "🍽️" },
];

export function MealPhotoEstimateModal({ isOpen, onClose, onApply }: MealPhotoEstimateModalProps) {
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [plateSize, setPlateSize] = useState<PlateSize>("medium");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { estimate, loading, error, result, reset } = useMealPhotoEstimate();

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [editableItems, setEditableItems] = useState<MealPhotoEstimateItem[]>([]);
  // Original AI values per item — used as base for proportional recalculation (avoids rounding drift)
  const originalEstimateRef = useRef<Map<number, { grams: number; cal: number; proteinG: number; carbsG: number; fatG: number }>>(new Map());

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

  // Computed totals (recalculate from editable items or original result)
  const computedTotals = useMemo(() => {
    const items = isEditing ? editableItems : (result?.items || []);
    return {
      caloriesKcal: Math.round(items.reduce((sum, item) => sum + (item.caloriesKcal || 0), 0)),
      macros: {
        proteinG: Math.round(items.reduce((sum, item) => sum + (item.macros?.proteinG || 0), 0) * 10) / 10,
        carbsG: Math.round(items.reduce((sum, item) => sum + (item.macros?.carbsG || 0), 0) * 10) / 10,
        fatG: Math.round(items.reduce((sum, item) => sum + (item.macros?.fatG || 0), 0) * 10) / 10,
      },
    };
  }, [isEditing, editableItems, result]);

  const handleStartEdit = () => {
    if (result) {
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
      setEditableItems(result.items.map(item => ({
        ...item,
        macros: item.macros ? { ...item.macros } : undefined,
      })));
      setIsEditing(true);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditableItems([]);
  };

  // Extract numeric grams from a portion string like "150g", "150 g", "150"
  const parseGrams = (portion: string): number | null => {
    const match = portion.match(/(\d+(?:[.,]\d+)?)\s*g?$/i);
    if (!match) return null;
    return parseFloat(match[1].replace(",", "."));
  };

  const handleUpdateItem = (index: number, field: string, value: string | number) => {
    setEditableItems(prev => {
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

  const handleRemoveItem = (index: number) => {
    setEditableItems(prev => prev.filter((_, i) => i !== index));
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
    reset();
    onClose();
  };

  if (!isOpen) return null;

  const qualityLabels: Record<string, string> = {
    healthy: "Saudável",
    ok: "Normal",
    heavy: "Pesada",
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
            Analisar Prato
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
                Foto da refeição
              </label>

              {imagePreview ? (
                <div className="relative rounded-xl overflow-hidden border border-zinc-700">
                  <img
                    src={imagePreview}
                    alt="Preview"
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
                  <span className="text-sm">Toque para enviar foto</span>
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
                Descrição (opcional)
              </label>
              <Input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: arroz, feijão, frango grelhado"
              />
            </div>

            {/* Plate size */}
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Tamanho do prato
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
                    {ps.label}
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
                  Analisando...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Analisar
                </>
              )}
            </Button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-3">
            {/* Results — items list */}
            <div className="space-y-2">
              {displayItems.map((item, i) => (
                <div
                  key={i}
                  className="p-3 rounded-lg bg-zinc-800/50 border border-zinc-700/50"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => handleUpdateItem(i, "name", e.target.value)}
                          className="flex-1 bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-sm text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                        />
                        <button
                          onClick={() => handleRemoveItem(i)}
                          className="p-1.5 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Porção (g)</label>
                          <input
                            type="number"
                            value={parseGrams(item.estimatedPortion || "") || ""}
                            onChange={(e) => handleUpdateItem(i, "estimatedPortion", e.target.value ? `${e.target.value}g` : "")}
                            placeholder="150"
                            className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Calorias</label>
                          <input
                            type="number"
                            value={item.caloriesKcal || 0}
                            onChange={(e) => handleUpdateItem(i, "caloriesKcal", e.target.value)}
                            className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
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
                            onChange={(e) => handleUpdateItem(i, "proteinG", e.target.value)}
                            className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Carb (g)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={item.macros?.carbsG || 0}
                            onChange={(e) => handleUpdateItem(i, "carbsG", e.target.value)}
                            className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Gord (g)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={item.macros?.fatG || 0}
                            onChange={(e) => handleUpdateItem(i, "fatG", e.target.value)}
                            className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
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
                  )}
                </div>
              ))}

              {isEditing && editableItems.length === 0 && (
                <p className="text-center text-sm text-zinc-500 py-4">
                  Todos os itens foram removidos
                </p>
              )}
            </div>

            {/* Totals */}
            {displayTotals && (
              <div className="p-3 rounded-xl bg-primary-500/10 border border-primary-500/20">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Total estimado</span>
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
                    <span className="text-zinc-500">Qualidade sugerida: </span>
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
                    Cancelar
                  </Button>
                  <Button
                    onClick={handleApply}
                    className="flex-1 gap-1"
                    size="sm"
                    disabled={editableItems.length === 0}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Aplicar editado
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
                    Refazer
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={handleStartEdit}
                    className="flex-1 gap-1"
                    size="sm"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </Button>
                  <Button onClick={handleApply} className="flex-1 gap-1" size="sm">
                    <Check className="w-3.5 h-3.5" />
                    Aplicar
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
