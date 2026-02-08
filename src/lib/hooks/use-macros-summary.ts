"use client";

import { useState, useEffect, useCallback } from "react";

interface MacrosTotals {
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

interface DayMacros extends MacrosTotals {
  date: string;
}

interface MacrosSummary {
  todayTotals: MacrosTotals;
  byMealTypeToday: Record<string, MacrosTotals>;
  last7Days: DayMacros[];
  hasMacrosData: boolean;
}

export function useMacrosSummary(refreshKey?: number, date?: string) {
  const [data, setData] = useState<MacrosSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const url = date ? `/api/meals/macros-summary?date=${date}` : "/api/meals/macros-summary";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch");
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  return { data, loading, error, refresh: load };
}
