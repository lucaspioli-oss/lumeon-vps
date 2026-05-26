"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Droplet, Plus, Minus, Trophy } from "lucide-react";
import { WATER_QUICK_ADD } from "@/lib/constants";
import { emitBadgeUnlock, emitLevelUp } from "@/lib/badge-events";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";

interface WaterCardProps {
  onRefresh?: () => void;
  refreshKey?: number;
  onNavigate?: () => void;
  onXpGain?: (xp: number, coins: number) => void;
  date?: string; // YYYY-MM-DD — se passado, busca dados desse dia (read-only para dias passados)
}

interface WaterIntake {
  milliliters: number;
  goalReached: boolean;
  date: string;
}

export function WaterCard({ onRefresh, refreshKey, onNavigate, onXpGain, date }: WaterCardProps) {
  const t = useTranslations("meals");
  const intlLocale = useIntlLocale();
  const [water, setWater] = useState<WaterIntake>({
    milliliters: 0,
    goalReached: false,
    date: "",
  });
  const [waterGoalMl, setWaterGoalMl] = useState(2500);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  const todayStr = new Date().toISOString().split("T")[0];
  const isToday = !date || date === todayStr;

  useEffect(() => {
    loadWater();
    loadSettings();
  }, [refreshKey, date]);

  const loadSettings = async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.waterGoalMl) {
        setWaterGoalMl(data.waterGoalMl);
      }
    } catch (error) {
      console.error("Error loading settings:", error);
    }
  };

  const loadWater = async () => {
    try {
      const url = date ? `/api/water?date=${date}` : "/api/water";
      const res = await fetch(url);
      const data = await res.json();
      setWater(data);
    } catch (error) {
      console.error("Error loading water intake:", error);
    } finally {
      setLoading(false);
    }
  };

  const addWater = async (ml: number) => {
    setAdding(true);
    // Optimistic update
    const prev = { ...water };
    const newMl = water.milliliters + ml;
    setWater(w => ({ ...w, milliliters: newMl, goalReached: newMl >= waterGoalMl }));
    try { navigator?.vibrate?.(20); } catch {}

    try {
      const res = await fetch("/api/water", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          milliliters: ml,
        }),
      });

      if (!res.ok) {
        setWater(prev); // Rollback
        throw new Error("Failed to add water");
      }

      const data = await res.json();
      setWater(data.waterIntake);

      if ((data.xp || data.coins) && onXpGain) {
        onXpGain(data.xp || 0, data.coins || 0);
      }
      if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);
      if (data.leveledUp) emitLevelUp(data.newLevel, data.newTitle);

      onRefresh?.();
    } catch (error) {
      console.error("Error adding water:", error);
    } finally {
      setAdding(false);
    }
  };

  const removeWater = async (ml: number) => {
    if (water.milliliters === 0) return;

    setAdding(true);
    try {
      const res = await fetch(
        `/api/water?milliliters=${ml}`,
        { method: "DELETE" }
      );

      if (!res.ok) throw new Error("Failed to remove water");

      const data = await res.json();
      setWater(data);
      onRefresh?.();
    } catch (error) {
      console.error("Error removing water:", error);
    } finally {
      setAdding(false);
    }
  };

  const liters = water.milliliters / 1000;
  const goalLiters = waterGoalMl / 1000;
  const percentage = Math.min((water.milliliters / waterGoalMl) * 100, 100);

  // Format date label for past days
  const dateLabel = isToday
    ? t("water.today")
    : (() => {
        const d = new Date(date + "T00:00:00");
        return d.toLocaleDateString(intlLocale, { day: "2-digit", month: "short", weekday: "short" }).replace(".", "");
      })();

  if (loading) {
    return (
      <Card className="p-4">
        <div className="animate-pulse">
          <div className="h-5 bg-surface-skeleton rounded w-32 mb-3" />
          <div className="h-8 bg-surface-skeleton rounded w-24" />
        </div>
      </Card>
    );
  }

  return (
    <Card className={`p-5 transition-all ${water.goalReached ? 'border-2 border-blue-400 dark:border-blue-600' : ''}`}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${
            water.goalReached
              ? 'bg-blue-100 dark:bg-blue-900/30'
              : 'bg-cyan-100 dark:bg-cyan-900/30'
          }`}>
            <Droplet className={`w-5 h-5 ${
              water.goalReached
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-cyan-600 dark:text-cyan-400'
            }`} />
          </div>
          <button
            onClick={onNavigate}
            className="text-left hover:opacity-80 transition-opacity"
          >
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {t("water.title")}
            </h3>
            {water.goalReached && (
              <div className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
                <Trophy className="w-3 h-3" />
                <span className="font-medium">{t("water.goalReached")}</span>
              </div>
            )}
          </button>
        </div>
      </div>

      {/* Progresso */}
      <div className="mb-4">
        <div className="flex items-baseline justify-between mb-2">
          <span className="text-sm text-zinc-600 dark:text-zinc-400">{dateLabel}</span>
          <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {liters.toFixed(1)}L <span className="text-sm text-zinc-500">/ {goalLiters}L</span>
          </span>
        </div>

        {/* Barra de progresso */}
        <div className="relative h-3 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 rounded-full ${
              water.goalReached
                ? 'bg-gradient-to-r from-blue-500 to-cyan-400'
                : 'bg-gradient-to-r from-cyan-500 to-blue-400'
            }`}
            style={{ width: `${percentage}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-zinc-500 mt-1.5">
          <span>{percentage.toFixed(0)}%</span>
          {!water.goalReached && water.milliliters > 0 && (
            <span>{t("water.remaining", { liters: ((waterGoalMl - water.milliliters) / 1000).toFixed(1) })}</span>
          )}
        </div>
      </div>

      {/* Botões de adição rápida — só para hoje */}
      {isToday && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
            {t("water.add")}
          </p>
          <div className="grid grid-cols-4 gap-2">
            {WATER_QUICK_ADD.map(({ ml, label }) => (
              <Button
                key={ml}
                size="sm"
                variant="secondary"
                onClick={() => addWater(ml)}
                disabled={adding}
                className="text-xs"
              >
                <Plus className="w-3 h-3 mr-1" />
                {label}
              </Button>
            ))}
          </div>

          {water.milliliters > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => removeWater(250)}
              disabled={adding}
              className="w-full text-xs text-zinc-600 dark:text-zinc-400"
            >
              <Minus className="w-3 h-3 mr-1" />
              {t("water.remove250")}
            </Button>
          )}
        </div>
      )}

      {/* Insights */}
      {isToday && water.milliliters > 0 && (
        <div className="mt-4 p-3 rounded-lg bg-cyan-50 dark:bg-cyan-900/20 border border-cyan-200 dark:border-cyan-800">
          <p className="text-xs text-cyan-700 dark:text-cyan-400">
            {water.goalReached ? (
              <>{t("water.wellHydrated")}</>
            ) : percentage >= 50 ? (
              <>{t("water.keepGoing")}</>
            ) : (
              <>{t("water.drinkRegularly")}</>
            )}
          </p>
        </div>
      )}

      {/* Aviso para dia passado sem registro */}
      {!isToday && water.milliliters === 0 && (
        <div className="mt-2 p-3 rounded-lg bg-amber-900/15 border border-amber-800/30">
          <p className="text-xs text-amber-400/90">
            {t("water.noRecordThisDay")}
          </p>
        </div>
      )}

      {/* Aviso de hidratação baixa em dia passado */}
      {!isToday && water.milliliters > 0 && !water.goalReached && (
        <div className="mt-2 p-3 rounded-lg bg-amber-900/15 border border-amber-800/30">
          <p className="text-xs text-amber-400/90">
            {percentage < 30
              ? t("water.veryLow")
              : percentage < 60
                ? t("water.belowGoal")
                : t("water.almostThere")}
          </p>
        </div>
      )}
    </Card>
  );
}
