"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Flame, ChevronDown, ChevronUp, Zap, X, Check, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMacrosSummary } from "@/lib/hooks/use-macros-summary";
import { format } from "date-fns";
import { useDateLocale } from "@/lib/hooks/use-date-locale";

interface MacrosSummaryCardProps {
  refreshKey?: number;
  date?: string;
  dailyCalorieGoal?: number;
  dailyProteinGoal?: number;
  dailyCarbsGoal?: number;
  dailyFatGoal?: number;
  onDismiss?: () => void;
}

export function MacrosSummaryCard({
  refreshKey,
  date,
  dailyCalorieGoal,
  dailyProteinGoal,
  dailyCarbsGoal,
  dailyFatGoal,
  onDismiss,
}: MacrosSummaryCardProps) {
  const t = useTranslations("meals");
  const dfLocale = useDateLocale();
  const { data, loading } = useMacrosSummary(refreshKey, date);
  const [showDetails, setShowDetails] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const mealTypeLabels: Record<string, string> = {
    breakfast: t("mealTypes.breakfastShort"),
    lunch: t("mealTypes.lunch"),
    dinner: t("mealTypes.dinner"),
    snack: t("mealTypes.snack"),
  };

  const hasGoals = dailyCalorieGoal != null && dailyCalorieGoal > 0;

  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-zinc-200 dark:bg-zinc-800 rounded w-40" />
          <div className="h-12 bg-zinc-200 dark:bg-zinc-800 rounded" />
          <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-32" />
        </div>
      </Card>
    );
  }

  const todayTotals = data?.todayTotals ?? { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  const byMealTypeToday = data?.byMealTypeToday ?? {};
  const last7Days = data?.last7Days ?? [];
  const hasMacrosData = data?.hasMacrosData ?? false;

  if (!hasMacrosData && !hasGoals) {
    return (
      <Card className="relative p-5 border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-primary-500" />
            <h2 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{t("macrosCard.title")}</h2>
          </div>
          {onDismiss && (
            <button
              onClick={onDismiss}
              title={t("macrosCard.hideTracking")}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="space-y-3">
          <p className="text-sm text-zinc-500">{t("macrosCard.emptyToday")}</p>
          <p className="text-xs text-zinc-500">
            {t("macrosCard.emptyHint")}
          </p>
        </div>
      </Card>
    );
  }
  const hasToday = todayTotals.caloriesKcal > 0;

  return (
    <Card className="relative p-5 border border-zinc-200 dark:border-zinc-800">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Flame className="w-5 h-5 text-primary-500" />
          <h2 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">Macros & Calorias</h2>
        </div>
        {onDismiss && (
          <button
            onClick={onDismiss}
            title="Ocultar acompanhamento de macros"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Day totals */}
      <div className="space-y-3">
        {/* Kcal big number */}
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold text-zinc-800 dark:text-zinc-100 tabular-nums">
            {todayTotals.caloriesKcal}
          </span>
          {hasGoals ? (
            <span className="text-sm text-zinc-500">/ {dailyCalorieGoal} kcal</span>
          ) : (
            <span className="text-sm text-zinc-500">kcal</span>
          )}
        </div>

        {/* Calorie progress bar (if goals exist) */}
        {hasGoals && (
          <MacroProgressBar
            current={todayTotals.caloriesKcal}
            goal={dailyCalorieGoal!}
            color="bg-orange-500"
          />
        )}

        {/* Macro bars with goals */}
        <div className="grid grid-cols-3 gap-3">
          <MacroBar
            label={t("macrosCard.protein")}
            value={todayTotals.proteinG}
            goal={dailyProteinGoal}
            unit="g"
            color="bg-blue-500"
          />
          <MacroBar
            label={t("macrosCard.carbs")}
            value={todayTotals.carbsG}
            goal={dailyCarbsGoal}
            unit="g"
            color="bg-yellow-500"
          />
          <MacroBar
            label={t("macrosCard.fat")}
            value={todayTotals.fatG}
            goal={dailyFatGoal}
            unit="g"
            color="bg-orange-500"
          />
        </div>

        {/* Remaining macros hint */}
        {hasGoals && todayTotals.caloriesKcal < dailyCalorieGoal! && (
          <p className="text-xs text-zinc-500">
            {t("macrosCard.remaining")}{" "}
            <span className="text-zinc-700 dark:text-zinc-300 font-medium">
              {dailyCalorieGoal! - todayTotals.caloriesKcal} kcal
            </span>
            {dailyProteinGoal != null && todayTotals.proteinG < dailyProteinGoal && (
              <>
                {" "}{t("macrosCard.and")}{" "}
                <span className="text-zinc-700 dark:text-zinc-300 font-medium">
                  {t("macrosCard.remainingProtein", { grams: Math.round(dailyProteinGoal - todayTotals.proteinG) })}
                </span>
              </>
            )}
          </p>
        )}

        {hasGoals && todayTotals.caloriesKcal >= dailyCalorieGoal! && todayTotals.caloriesKcal > 0 && (
          <p className="text-xs text-green-400 flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />
            {t("macrosCard.calorieGoalReached")}
          </p>
        )}

        {/* Details toggle (only when there's data) */}
        {hasToday && (
          <>
            <button
              onClick={() => setShowDetails(!showDetails)}
              className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors"
            >
              {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {t("macrosCard.byMeal")}
            </button>

            {showDetails && (
              <div className="space-y-2 pt-1">
                {Object.entries(byMealTypeToday).map(([type, totals]) => {
                  if (totals.caloriesKcal === 0) return null;
                  return (
                    <div
                      key={type}
                      className="flex items-center justify-between p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 text-sm"
                    >
                      <span className="text-zinc-600 dark:text-zinc-300">{mealTypeLabels[type] || type}</span>
                      <div className="text-right text-zinc-400">
                        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{totals.caloriesKcal} kcal</span>
                        <span className="ml-2 text-xs">
                          P:{totals.proteinG}g C:{totals.carbsG}g G:{totals.fatG}g
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Last 7 days */}
      {last7Days.some((d) => d.caloriesKcal > 0) && (
        <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors mb-2"
          >
            <Zap className="w-3.5 h-3.5" />
            {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {t("macrosCard.last7Days")}
          </button>

          {showHistory && (
            <div className="space-y-2">
              {last7Days.map((day) => {
                if (day.caloriesKcal === 0) return null;
                const pct = hasGoals ? (day.caloriesKcal / dailyCalorieGoal!) * 100 : 0;
                const barPct = Math.min(pct, 100);
                const barColor = !hasGoals
                  ? "bg-zinc-600"
                  : pct > 100
                    ? "bg-red-500"
                    : pct >= 90
                      ? "bg-green-500"
                      : pct >= 50
                        ? "bg-yellow-500"
                        : "bg-red-400";

                return (
                  <div key={day.date} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-zinc-400">
                        {format(new Date(day.date + "T00:00:00"), "EEE, dd/MM", { locale: dfLocale })}
                      </span>
                      <div className="flex items-center gap-2 text-zinc-400">
                        <span className="font-semibold text-zinc-700 dark:text-zinc-200 tabular-nums">{day.caloriesKcal}</span>
                        {hasGoals && (
                          <span className="text-[10px] text-zinc-500">/ {dailyCalorieGoal}</span>
                        )}
                        {hasGoals && pct >= 90 && pct <= 110 && (
                          <Check className="w-3.5 h-3.5 text-green-500" />
                        )}
                        {hasGoals && pct > 110 && (
                          <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                        )}
                      </div>
                    </div>
                    {hasGoals && (
                      <div className="relative h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className={cn("absolute inset-y-0 left-0 rounded-full transition-all", barColor)}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    )}
                    <div className="flex gap-3 text-[10px] text-zinc-500">
                      <span>P:{day.proteinG}g{dailyProteinGoal ? `/${Math.round(dailyProteinGoal)}` : ""}</span>
                      <span>C:{day.carbsG}g{dailyCarbsGoal ? `/${Math.round(dailyCarbsGoal)}` : ""}</span>
                      <span>G:{day.fatG}g{dailyFatGoal ? `/${Math.round(dailyFatGoal)}` : ""}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function MacroProgressBar({
  current,
  goal,
  color,
}: {
  current: number;
  goal: number;
  color: string;
}) {
  const pct = Math.min((current / goal) * 100, 100);
  const isOver = current > goal;

  return (
    <div className="relative h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
      <div
        className={cn(
          "absolute inset-y-0 left-0 rounded-full transition-all",
          isOver ? "bg-red-500" : color
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function MacroBar({
  label,
  value,
  goal,
  unit,
  color,
}: {
  label: string;
  value: number;
  goal?: number;
  unit: string;
  color: string;
}) {
  const hasGoal = goal != null && goal > 0;
  const pct = hasGoal ? Math.min((value / goal) * 100, 100) : 100;
  const isOver = hasGoal && value > goal;

  return (
    <div className="text-center">
      <div className="relative h-1 bg-zinc-200 dark:bg-zinc-800 rounded-full mb-1.5 overflow-hidden">
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full transition-all",
            isOver ? "bg-red-500" : color
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 tabular-nums">
        {value}{unit}
        {hasGoal && (
          <span className="text-zinc-500 font-normal text-xs">/{Math.round(goal)}</span>
        )}
      </p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}
