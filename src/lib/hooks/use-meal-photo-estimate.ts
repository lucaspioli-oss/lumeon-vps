"use client";

import { useState, useCallback } from "react";
import type { MealPhotoEstimateInput, MealPhotoEstimateResult } from "@/types/meal-estimate";

export function useMealPhotoEstimate() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MealPhotoEstimateResult | null>(null);

  const estimate = useCallback(async (input: MealPhotoEstimateInput) => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/meals/estimate-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        throw new Error(data.details || data.error || "Erro ao estimar refeição");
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
  }, []);

  return { estimate, loading, error, result, reset };
}
