"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Utensils, Plus, Sparkles } from "lucide-react";
import type { MealSummary } from "@/types";

interface MealQuickCardProps {
  onAddMeal: () => void;
  refreshKey?: number;
  onNavigate?: () => void;
  onOpenMealPlan?: () => void;
}

export function MealQuickCard({ onAddMeal, refreshKey, onNavigate, onOpenMealPlan }: MealQuickCardProps) {
  const t = useTranslations("meals");
  const [summary, setSummary] = useState<MealSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSummary();
  }, [refreshKey]);

  const loadSummary = async () => {
    try {
      const res = await fetch("/api/meals/summary");
      const data = await res.json();
      setSummary(data);
    } catch (error) {
      console.error("Error loading meal summary:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-4">
        <div className="animate-pulse">
          <div className="h-5 bg-zinc-200 dark:bg-zinc-700 rounded w-32 mb-3" />
          <div className="h-8 bg-zinc-200 dark:bg-zinc-700 rounded w-24" />
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between mb-4 gap-2">
        <button
          onClick={onNavigate}
          className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-80 transition-opacity"
        >
          <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
            <Utensils className="w-5 h-5 text-orange-600 dark:text-orange-400 flex-shrink-0" />
          </div>
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 text-left">{t("quickCard.title")}</h3>
        </button>
        <button
          onClick={onAddMeal}
          className="p-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex-shrink-0"
        >
          <Plus className="w-5 h-5 text-zinc-600 dark:text-zinc-400 flex-shrink-0" />
        </button>
      </div>

      <div className="space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-zinc-600 dark:text-zinc-400">{t("quickCard.mealsToday")}</span>
          <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            {summary?.mealsToday ?? 0} / 4
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 pt-2">
          <div className="p-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-center">
            <div className="text-3xl mb-2">🟢</div>
            <p className="text-xs text-green-700 dark:text-green-400 font-medium mb-1">{t("quickCard.healthy")}</p>
            <p className="text-xl font-bold text-green-600 dark:text-green-400">
              {summary?.healthyCount ?? 0}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 text-center">
            <div className="text-3xl mb-2">🟡</div>
            <p className="text-xs text-yellow-700 dark:text-yellow-400 font-medium mb-1">{t("quickCard.ok")}</p>
            <p className="text-xl font-bold text-yellow-600 dark:text-yellow-400">
              {summary?.okCount ?? 0}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-center">
            <div className="text-3xl mb-2">🔴</div>
            <p className="text-xs text-red-700 dark:text-red-400 font-medium mb-1">{t("quickCard.heavy")}</p>
            <p className="text-xl font-bold text-red-600 dark:text-red-400">
              {summary?.heavyCount ?? 0}
            </p>
          </div>
        </div>

        {onOpenMealPlan && (
          <button
            onClick={onOpenMealPlan}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary-500/10 border border-primary-500/20 hover:bg-primary-500/20 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-primary-400" />
            <span className="text-sm font-medium text-primary-400">{t("quickCard.suggestMealPlan")}</span>
          </button>
        )}
      </div>
    </Card>
  );
}
