"use client";

import { useState, useEffect, useCallback } from "react";
import type { MealPlanData, MealPlanOnboarding, MealPlanJson } from "@/types/meal-plan";

interface UseMealPlanReturn {
  loading: boolean;
  generating: boolean;
  adjusting: boolean;
  error: string | null;
  data: MealPlanData;
  generatePlan: (payload: MealPlanOnboarding) => Promise<MealPlanJson | null>;
  adjustPlan: (adjustmentText: string) => Promise<MealPlanJson | null>;
  deletePlan: (keepGoals?: boolean) => Promise<boolean>;
  refetch: () => Promise<void>;
}

export function useMealPlan(): UseMealPlanReturn {
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<MealPlanData>({
    hasPlan: false,
    plan: null,
    onboarding: null,
  });

  const fetchPlan = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch("/api/meals/plan");
      if (!res.ok) {
        if (res.status === 401) return;
        throw new Error("Erro ao carregar plano");
      }
      const json = await res.json();
      setData({
        hasPlan: json.hasPlan,
        plan: json.plan,
        onboarding: json.onboarding,
        monthlyUsed: json.monthlyUsed,
        monthlyLimit: json.monthlyLimit,
        monthlyRemaining: json.monthlyRemaining,
        dailyCalories: json.dailyCalories,
        dailyProteinG: json.dailyProteinG,
        dailyCarbsG: json.dailyCarbsG,
        dailyFatG: json.dailyFatG,
      });
    } catch (err) {
      console.error("[useMealPlan] fetch error:", err);
      setError(err instanceof Error ? err.message : "Erro desconhecido");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  const generatePlan = useCallback(async (payload: MealPlanOnboarding): Promise<MealPlanJson | null> => {
    try {
      setGenerating(true);
      setError(null);
      const res = await fetch("/api/meals/plan/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || "Erro ao gerar plano");
      }

      // Refetch to get full data with limits and TDEE
      await fetchPlan();
      return json.plan;
    } catch (err) {
      console.error("[useMealPlan] generate error:", err);
      const msg = err instanceof Error ? err.message : "Erro ao gerar plano";
      setError(msg);
      throw err;
    } finally {
      setGenerating(false);
    }
  }, [fetchPlan]);

  const adjustPlan = useCallback(async (adjustmentText: string): Promise<MealPlanJson | null> => {
    try {
      setAdjusting(true);
      setError(null);
      const res = await fetch("/api/meals/plan/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adjustmentText }),
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || "Erro ao ajustar plano");
      }

      // Refetch to get updated monthly usage
      await fetchPlan();

      return json.plan;
    } catch (err) {
      console.error("[useMealPlan] adjust error:", err);
      const msg = err instanceof Error ? err.message : "Erro ao ajustar plano";
      setError(msg);
      throw err;
    } finally {
      setAdjusting(false);
    }
  }, []);

  const deletePlan = useCallback(async (keepGoals?: boolean): Promise<boolean> => {
    try {
      setError(null);
      const url = keepGoals ? "/api/meals/plan?keepGoals=true" : "/api/meals/plan";
      const res = await fetch(url, { method: "DELETE" });
      if (!res.ok) throw new Error("Erro ao excluir plano");

      if (keepGoals) {
        setData(prev => ({ ...prev, hasPlan: false, plan: null }));
      } else {
        setData({ hasPlan: false, plan: null, onboarding: null });
      }
      return true;
    } catch (err) {
      console.error("[useMealPlan] delete error:", err);
      setError(err instanceof Error ? err.message : "Erro ao excluir");
      return false;
    }
  }, []);

  return {
    loading,
    generating,
    adjusting,
    error,
    data,
    generatePlan,
    adjustPlan,
    deletePlan,
    refetch: fetchPlan,
  };
}
