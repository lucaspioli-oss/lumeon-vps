"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui";
import { Utensils, Plus } from "lucide-react";
import type { MealSummary } from "@/types";

interface MealQuickCardProps {
  onAddMeal: () => void;
  refreshKey?: number;
}

export function MealQuickCard({ onAddMeal, refreshKey }: MealQuickCardProps) {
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
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Utensils className="w-5 h-5 text-primary-600 dark:text-primary-400" />
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">Alimentação</h3>
        </div>
        <button
          onClick={onAddMeal}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <Plus className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm text-zinc-600 dark:text-zinc-400">Refeições hoje</span>
          <span className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {summary?.mealsToday ?? 0}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="text-center">
            <div className="text-2xl mb-1">🟢</div>
            <p className="text-xs text-zinc-500">Saudável</p>
            <p className="text-sm font-semibold text-green-600">
              {summary?.healthyCount ?? 0}
            </p>
          </div>
          <div className="text-center">
            <div className="text-2xl mb-1">🟡</div>
            <p className="text-xs text-zinc-500">OK</p>
            <p className="text-sm font-semibold text-yellow-600">
              {summary?.okCount ?? 0}
            </p>
          </div>
          <div className="text-center">
            <div className="text-2xl mb-1">🔴</div>
            <p className="text-xs text-zinc-500">Pesado</p>
            <p className="text-sm font-semibold text-red-600">
              {summary?.heavyCount ?? 0}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
