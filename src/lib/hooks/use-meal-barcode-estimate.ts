"use client";

import { useState, useCallback } from "react";
import type { MealPhotoEstimateResult } from "@/types/meal-estimate";

export function useMealBarcodeEstimate() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MealPhotoEstimateResult | null>(null);
  const [lastBarcode, setLastBarcode] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const estimate = useCallback(async (barcode: string) => {
    setLoading(true);
    setError(null);
    setResult(null);
    setLastBarcode(barcode);
    setNotFound(false);

    try {
      const res = await fetch("/api/meals/estimate-barcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcode }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        if (data.notFound) setNotFound(true);
        throw new Error(data.details || data.error || "Erro ao buscar produto");
      }

      setResult(data.result);
      return data.result as MealPhotoEstimateResult;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro desconhecido";
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setLoading(false);
    setLastBarcode(null);
    setNotFound(false);
  }, []);

  return { estimate, loading, error, result, reset, lastBarcode, notFound };
}
