"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { X, AlertCircle, ScanBarcode, Trash2, Check, RotateCcw, Minus, Plus, Camera, Upload } from "lucide-react";
import { useMealBarcodeEstimate } from "@/lib/hooks/use-meal-barcode-estimate";
import { useBarcodeLabelEstimate, type LabelExtractionResult } from "@/lib/hooks/use-barcode-label-estimate";
import type { MealPhotoEstimateResult, MealPhotoEstimateItem } from "@/types/meal-estimate";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface MealBarcodeEstimateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (result: MealPhotoEstimateResult) => void;
}

type Phase = "scanning" | "loading" | "result" | "error" | "label-capture" | "label-loading" | "label-review";

export function MealBarcodeEstimateModal({ isOpen, onClose, onApply }: MealBarcodeEstimateModalProps) {
  const [phase, setPhase] = useState<Phase>("scanning");
  const [scanError, setScanError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const scannerRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { estimate, loading, error, result, reset, lastBarcode, notFound } = useMealBarcodeEstimate();

  // Editable items state
  const [editableItems, setEditableItems] = useState<MealPhotoEstimateItem[]>([]);

  // Label photo states
  const labelFileInputRef = useRef<HTMLInputElement>(null);
  const [labelImage, setLabelImage] = useState<string | null>(null);
  const [editableLabelData, setEditableLabelData] = useState<LabelExtractionResult | null>(null);
  const {
    extractFromLabel,
    saveProduct,
    extracting,
    saving,
    error: labelError,
    reset: resetLabel,
  } = useBarcodeLabelEstimate();

  // Start scanner when modal opens in scanning phase
  useEffect(() => {
    if (!isOpen || phase !== "scanning") return;

    let scanner: any = null;
    let stopped = false;

    const startScanner = async () => {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");

        if (stopped) return;

        scanner = new Html5Qrcode("barcode-reader", {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
          ],
          verbose: false,
        });
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 280, height: 150 } },
          (decodedText: string) => {
            scanner.stop().catch(() => {});
            scannerRef.current = null;
            handleBarcodeScan(decodedText);
          },
          () => {}
        );
      } catch {
        if (!stopped) {
          setScanError("Não foi possível acessar a câmera. Verifique as permissões.");
        }
      }
    };

    // Small delay to ensure DOM element is ready
    const timer = setTimeout(startScanner, 100);

    return () => {
      stopped = true;
      clearTimeout(timer);
      if (scanner) {
        scanner.stop().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [isOpen, phase]);

  const handleBarcodeScan = useCallback(async (barcode: string) => {
    setPhase("loading");
    const res = await estimate(barcode);
    if (res) {
      setEditableItems(res.items.map(item => ({
        ...item,
        macros: item.macros ? { ...item.macros } : undefined,
      })));
      setQuantity(1);
      setPhase("result");
    } else {
      setPhase("error");
    }
  }, [estimate]);

  // Computed totals based on editable items * quantity
  const computedTotals = useMemo(() => {
    return {
      caloriesKcal: Math.round(editableItems.reduce((sum, item) => sum + (item.caloriesKcal || 0), 0) * quantity),
      macros: {
        proteinG: Math.round(editableItems.reduce((sum, item) => sum + (item.macros?.proteinG || 0), 0) * quantity * 10) / 10,
        carbsG: Math.round(editableItems.reduce((sum, item) => sum + (item.macros?.carbsG || 0), 0) * quantity * 10) / 10,
        fatG: Math.round(editableItems.reduce((sum, item) => sum + (item.macros?.fatG || 0), 0) * quantity * 10) / 10,
      },
    };
  }, [editableItems, quantity]);

  const handleUpdateItem = (index: number, field: string, value: string | number) => {
    setEditableItems(prev => {
      const updated = [...prev];
      const item = { ...updated[index] };

      if (field === "caloriesKcal") {
        item.caloriesKcal = Number(value) || 0;
      } else if (field === "proteinG") {
        item.macros = { ...(item.macros || { proteinG: 0, carbsG: 0, fatG: 0 }), proteinG: Number(value) || 0 };
      } else if (field === "carbsG") {
        item.macros = { ...(item.macros || { proteinG: 0, carbsG: 0, fatG: 0 }), carbsG: Number(value) || 0 };
      } else if (field === "fatG") {
        item.macros = { ...(item.macros || { proteinG: 0, carbsG: 0, fatG: 0 }), fatG: Number(value) || 0 };
      }

      updated[index] = item;
      return updated;
    });
  };

  const handleRemoveItem = (index: number) => {
    setEditableItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleApply = () => {
    if (editableItems.length === 0) return;

    const finalItems = editableItems.map(item => ({
      ...item,
      caloriesKcal: Math.round((item.caloriesKcal || 0) * quantity),
      estimatedPortion: quantity !== 1
        ? `${quantity}x ${item.estimatedPortion || "1 porção"}`
        : item.estimatedPortion,
      macros: item.macros
        ? {
            proteinG: Math.round((item.macros.proteinG || 0) * quantity * 10) / 10,
            carbsG: Math.round((item.macros.carbsG || 0) * quantity * 10) / 10,
            fatG: Math.round((item.macros.fatG || 0) * quantity * 10) / 10,
          }
        : undefined,
    }));

    const finalResult: MealPhotoEstimateResult = {
      items: finalItems,
      totals: computedTotals,
      suggestedQuality: result?.suggestedQuality || "ok",
    };

    onApply(finalResult);
    handleClose();
  };

  const handleRetry = () => {
    reset();
    resetLabel();
    setScanError(null);
    setEditableItems([]);
    setQuantity(1);
    setLabelImage(null);
    setEditableLabelData(null);
    setPhase("scanning");
  };

  const handleClose = () => {
    // Stop scanner if running
    if (scannerRef.current) {
      scannerRef.current.stop().catch(() => {});
      scannerRef.current = null;
    }
    reset();
    resetLabel();
    setScanError(null);
    setEditableItems([]);
    setQuantity(1);
    setLabelImage(null);
    setEditableLabelData(null);
    setPhase("scanning");
    onClose();
  };

  // Label photo handlers
  const handleLabelFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (ev) => setLabelImage(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleAnalyzeLabel = async () => {
    if (!labelImage) return;
    setPhase("label-loading");
    const data = await extractFromLabel(labelImage);
    if (data) {
      setEditableLabelData({ ...data });
      setPhase("label-review");
    } else {
      setPhase("label-capture");
    }
  };

  const handleUpdateLabelField = (field: keyof LabelExtractionResult, value: string | number | boolean) => {
    setEditableLabelData(prev => {
      if (!prev) return prev;
      return { ...prev, [field]: value };
    });
  };

  const handleSaveAndApply = async () => {
    if (!lastBarcode || !editableLabelData) return;
    const result = await saveProduct(lastBarcode, editableLabelData);
    if (result) {
      onApply(result);
      handleClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-md max-h-[85vh] flex flex-col animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-2">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <ScanBarcode className="w-5 h-5 text-primary-400" />
            Código de Barras
          </h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-4">
          {/* Phase: Scanning */}
          {phase === "scanning" && (
            <>
              <div
                ref={containerRef}
                className="relative rounded-xl overflow-hidden border border-zinc-700 bg-black"
                style={{ minHeight: 280 }}
              >
                <div id="barcode-reader" className="w-full" />

                {!scanError && (
                  <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                    <p className="text-xs text-center text-zinc-600 dark:text-zinc-300">
                      Aponte a câmera para o código de barras
                    </p>
                  </div>
                )}
              </div>

              {scanError && (
                <div className="flex items-start gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                  <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm text-red-300">{scanError}</p>
                    <button
                      onClick={handleRetry}
                      className="text-xs text-primary-400 hover:text-primary-300 mt-1"
                    >
                      Tentar novamente
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Phase: Loading */}
          {phase === "loading" && (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <DotSpinner size="md" className="text-primary-400" />
              <p className="text-sm text-zinc-400">Buscando produto...</p>
            </div>
          )}

          {/* Phase: Error */}
          {phase === "error" && (
            <div className="flex flex-col items-center justify-center py-8 gap-3">
              <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-red-400" />
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 text-center">
                {error || "Produto não encontrado"}
              </p>

              {notFound ? (
                <>
                  <p className="text-xs text-zinc-500 text-center">
                    Você pode cadastrar este produto fotografando a tabela nutricional
                  </p>
                  <Button
                    onClick={() => setPhase("label-capture")}
                    size="sm"
                    className="mt-1 gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Fotografar tabela nutricional
                  </Button>
                  <Button onClick={handleRetry} variant="secondary" size="sm" className="gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" />
                    Escanear novamente
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-xs text-zinc-500 text-center">
                    Tente escanear novamente ou use a estimativa por foto/texto
                  </p>
                  <Button onClick={handleRetry} variant="secondary" size="sm" className="mt-2 gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" />
                    Escanear novamente
                  </Button>
                </>
              )}
            </div>
          )}

          {/* Phase: Label Capture */}
          {phase === "label-capture" && (
            <>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 text-center">
                Fotografe a tabela nutricional do produto
              </p>

              {labelImage ? (
                <div className="relative rounded-xl overflow-hidden border border-zinc-700">
                  <img src={labelImage} alt="Tabela nutricional" className="w-full h-48 object-cover" />
                  <button
                    onClick={() => {
                      setLabelImage(null);
                      if (labelFileInputRef.current) labelFileInputRef.current.value = "";
                    }}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => labelFileInputRef.current?.click()}
                  className="w-full h-36 border-2 border-dashed border-zinc-300 dark:border-zinc-600 rounded-xl flex flex-col items-center justify-center gap-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:border-zinc-500 transition-colors"
                >
                  <Camera className="w-8 h-8" />
                  <span className="text-sm">Toque para fotografar</span>
                </button>
              )}

              <input
                ref={labelFileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleLabelFileChange}
              />

              {labelError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                  <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-red-300">{labelError}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Button onClick={handleRetry} variant="secondary" size="sm" className="gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" />
                  Voltar
                </Button>
                <Button
                  onClick={handleAnalyzeLabel}
                  disabled={!labelImage || extracting}
                  size="sm"
                  className="gap-1.5"
                >
                  {extracting ? (
                    <><DotSpinner size="xs" /> Lendo...</>
                  ) : (
                    <><Upload className="w-3.5 h-3.5" /> Analisar</>
                  )}
                </Button>
              </div>
            </>
          )}

          {/* Phase: Label Loading */}
          {phase === "label-loading" && (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <DotSpinner size="md" className="text-primary-400" />
              <p className="text-sm text-zinc-400">Lendo tabela nutricional...</p>
            </div>
          )}

          {/* Phase: Label Review */}
          {phase === "label-review" && editableLabelData && (
            <>
              <p className="text-xs text-zinc-400 text-center">
                Confira os dados extraídos e corrija se necessário
              </p>

              {/* Product name */}
              <div>
                <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Nome do produto</label>
                <input
                  type="text"
                  value={editableLabelData.productName}
                  onChange={(e) => handleUpdateLabelField("productName", e.target.value)}
                  className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-sm text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                />
              </div>

              {/* Brand + Serving size */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Marca</label>
                  <input
                    type="text"
                    value={editableLabelData.brand || ""}
                    onChange={(e) => handleUpdateLabelField("brand", e.target.value)}
                    placeholder="Opcional"
                    className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none placeholder:text-zinc-600"
                  />
                </div>
                <div>
                  <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Porção</label>
                  <input
                    type="text"
                    value={editableLabelData.servingSize || ""}
                    onChange={(e) => handleUpdateLabelField("servingSize", e.target.value)}
                    placeholder="ex: 30g"
                    className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none placeholder:text-zinc-600"
                  />
                </div>
              </div>

              {/* Nutritional values */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                <div>
                  <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Calorias</label>
                  <input
                    type="number"
                    value={editableLabelData.caloriesKcal}
                    onChange={(e) => handleUpdateLabelField("caloriesKcal", Number(e.target.value) || 0)}
                    className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Prot (g)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editableLabelData.proteinG}
                    onChange={(e) => handleUpdateLabelField("proteinG", Number(e.target.value) || 0)}
                    className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Carb (g)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editableLabelData.carbsG}
                    onChange={(e) => handleUpdateLabelField("carbsG", Number(e.target.value) || 0)}
                    className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Gord (g)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editableLabelData.fatG}
                    onChange={(e) => handleUpdateLabelField("fatG", Number(e.target.value) || 0)}
                    className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Per 100g indicator */}
              <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editableLabelData.per100g}
                  onChange={(e) => handleUpdateLabelField("per100g", e.target.checked)}
                  className="rounded border-zinc-300 dark:border-zinc-600 bg-zinc-700 text-primary-500 focus:ring-primary-500"
                />
                Valores por 100g (não por porção)
              </label>

              {labelError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                  <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-red-300">{labelError}</p>
                </div>
              )}

              {/* Action buttons */}
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => setPhase("label-capture")} variant="secondary" size="sm" className="gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" />
                  Refazer foto
                </Button>
                <Button onClick={handleSaveAndApply} disabled={saving} size="sm" className="gap-1.5">
                  {saving ? (
                    <><DotSpinner size="xs" /> Salvando...</>
                  ) : (
                    <><Check className="w-3.5 h-3.5" /> Salvar e Aplicar</>
                  )}
                </Button>
              </div>
            </>
          )}

          {/* Phase: Result */}
          {phase === "result" && editableItems.length > 0 && (
            <>
              {/* Product items */}
              {editableItems.map((item, i) => (
                <div key={i} className="p-3 rounded-lg bg-zinc-800/50 border border-zinc-700/50 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100 flex-1">{item.name}</span>
                    {editableItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(i)}
                        className="p-1 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors flex-shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {item.estimatedPortion && (
                    <p className="text-xs text-zinc-500">Porção: {item.estimatedPortion}</p>
                  )}

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    <div>
                      <label className="text-zinc-500 text-[10px] uppercase tracking-wider">Calorias</label>
                      <input
                        type="number"
                        value={item.caloriesKcal || 0}
                        onChange={(e) => handleUpdateItem(i, "caloriesKcal", e.target.value)}
                        className="w-full bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                      />
                    </div>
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
              ))}

              {/* Quantity selector */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-800/30 border border-zinc-700/50">
                <span className="text-sm text-zinc-600 dark:text-zinc-300">Quantidade</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity(q => Math.max(0.5, q - 0.5))}
                    className="w-10 h-10 rounded-lg bg-zinc-700 hover:bg-zinc-300 dark:hover:bg-zinc-600 flex items-center justify-center transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300" />
                  </button>
                  <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 w-12 text-center">
                    {quantity}x
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity(q => Math.min(5, q + 0.5))}
                    className="w-10 h-10 rounded-lg bg-zinc-700 hover:bg-zinc-300 dark:hover:bg-zinc-600 flex items-center justify-center transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300" />
                  </button>
                </div>
              </div>

              {/* Totals */}
              <div className="p-3 rounded-xl bg-primary-500/10 border border-primary-500/20">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">Total</span>
                  <span className="text-sm font-bold text-primary-400">
                    {computedTotals.caloriesKcal} kcal
                  </span>
                </div>
                <div className="flex gap-3 text-[11px] text-zinc-400">
                  <span>P: <strong className="text-zinc-700 dark:text-zinc-200">{computedTotals.macros.proteinG}g</strong></span>
                  <span>C: <strong className="text-zinc-700 dark:text-zinc-200">{computedTotals.macros.carbsG}g</strong></span>
                  <span>G: <strong className="text-zinc-700 dark:text-zinc-200">{computedTotals.macros.fatG}g</strong></span>
                </div>
              </div>

              {/* Action buttons */}
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={handleRetry} variant="secondary" size="sm" className="gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" />
                  Escanear outro
                </Button>
                <Button onClick={handleApply} size="sm" className="gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  Aplicar
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
