"use client";

import { useState, useCallback } from "react";
import type { MealPhotoEstimateResult } from "@/types/meal-estimate";

export interface LabelExtractionResult {
  productName: string;
  brand?: string;
  servingSize?: string;
  per100g: boolean;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export function useBarcodeLabelEstimate() {
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [labelData, setLabelData] = useState<LabelExtractionResult | null>(null);

  const extractFromLabel = useCallback(async (imageBase64: string) => {
    setExtracting(true);
    setError(null);
    setLabelData(null);

    try {
      const res = await fetch("/api/meals/estimate-label", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64 }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.details || "Erro ao ler tabela nutricional");
      }

      setLabelData(data.result);
      return data.result as LabelExtractionResult;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro desconhecido";
      setError(message);
      return null;
    } finally {
      setExtracting(false);
    }
  }, []);

  const saveProduct = useCallback(async (
    barcode: string,
    product: LabelExtractionResult
  ): Promise<MealPhotoEstimateResult | null> => {
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/meals/barcode-product", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barcode,
          name: product.productName,
          brand: product.brand,
          servingSize: product.servingSize,
          per100g: product.per100g,
          caloriesKcal: product.caloriesKcal,
          proteinG: product.proteinG,
          carbsG: product.carbsG,
          fatG: product.fatG,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.details || "Erro ao salvar produto");
      }

      return data.result as MealPhotoEstimateResult;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro desconhecido";
      setError(message);
      return null;
    } finally {
      setSaving(false);
    }
  }, []);

  const reset = useCallback(() => {
    setLabelData(null);
    setError(null);
    setExtracting(false);
    setSaving(false);
  }, []);

  return { extractFromLabel, saveProduct, extracting, saving, error, labelData, reset };
}
