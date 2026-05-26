"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flame, Settings, ChevronDown, ChevronUp, Check, X, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";

interface MacroGoals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface MacrosTotals {
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

interface MacrosSummaryData {
  todayTotals: MacrosTotals;
  byMealTypeToday: Record<string, MacrosTotals>;
  last7Days: Array<MacrosTotals & { date: string }>;
  hasMacrosData: boolean;
}

interface MacrosQuickCardProps {
  refreshKey?: number;
  onOpenMealPlan?: () => void;
}

export function MacrosQuickCard({ refreshKey, onOpenMealPlan }: MacrosQuickCardProps) {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const [macrosData, setMacrosData] = useState<MacrosSummaryData | null>(null);
  const [goals, setGoals] = useState<MacroGoals | null>(null);
  const [goalsSource, setGoalsSource] = useState<"plan" | "manual" | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSetup, setShowSetup] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [editingGoals, setEditingGoals] = useState(false);

  // Form state for manual goals
  const [formCalories, setFormCalories] = useState("");
  const [formProtein, setFormProtein] = useState("");
  const [formCarbs, setFormCarbs] = useState("");
  const [formFat, setFormFat] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [macrosRes, planRes, settingsRes] = await Promise.all([
        fetch("/api/meals/macros-summary"),
        fetch("/api/meals/plan"),
        fetch("/api/settings"),
      ]);

      const macros = await macrosRes.json();
      setMacrosData(macros);

      // Check meal plan goals first (show even if plan was deleted with keepGoals=true)
      const plan = await planRes.json();
      if (plan.dailyCalories) {
        setGoals({
          calories: plan.dailyCalories,
          protein: Math.round(plan.dailyProteinG || 0),
          carbs: Math.round(plan.dailyCarbsG || 0),
          fat: Math.round(plan.dailyFatG || 0),
        });
        setGoalsSource("plan");
        return;
      }

      // Fallback to manual goals from settings
      const settings = await settingsRes.json();
      if (settings.macroGoals) {
        const mg = settings.macroGoals as MacroGoals;
        setGoals(mg);
        setGoalsSource("manual");
        return;
      }

      // No goals set
      setGoals(null);
      setGoalsSource(null);
    } catch (error) {
      console.error("Error loading macros data:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const handleSaveManualGoals = async () => {
    const cal = parseInt(formCalories);
    if (!cal || cal <= 0) return;

    setSaving(true);
    try {
      const newGoals: MacroGoals = {
        calories: cal,
        protein: parseInt(formProtein) || 0,
        carbs: parseInt(formCarbs) || 0,
        fat: parseInt(formFat) || 0,
      };

      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ macroGoals: newGoals }),
      });

      setGoals(newGoals);
      setGoalsSource("manual");
      setShowSetup(false);
      setEditingGoals(false);
    } catch (error) {
      console.error("Error saving macro goals:", error);
    } finally {
      setSaving(false);
    }
  };

  const openEditGoals = () => {
    if (goals) {
      setFormCalories(String(goals.calories));
      setFormProtein(String(goals.protein || ""));
      setFormCarbs(String(goals.carbs || ""));
      setFormFat(String(goals.fat || ""));
    }
    setEditingGoals(true);
  };

  const handleClearManualGoals = async () => {
    setSaving(true);
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ macroGoals: null }),
      });
      setGoals(null);
      setGoalsSource(null);
      setEditingGoals(false);
    } catch (error) {
      console.error("Error clearing goals:", error);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-zinc-200 dark:bg-zinc-800 rounded w-40" />
          <div className="h-10 bg-zinc-200 dark:bg-zinc-800 rounded" />
          <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded w-32" />
        </div>
      </Card>
    );
  }

  const totals = macrosData?.todayTotals;
  const hasData = totals && totals.caloriesKcal > 0;
  const hasGoals = goals && goals.calories > 0;

  // Setup / Onboarding screen (no goals set yet)
  if (!hasGoals && !showSetup && !editingGoals) {
    return (
      <Card className="p-5 border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-2 mb-4">
          <Flame className="w-5 h-5 text-primary-500" />
          <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{t("macros.title")}</h3>
        </div>

        {hasData ? (
          <div className="space-y-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-zinc-800 dark:text-zinc-100 tabular-nums">
                {totals.caloriesKcal}
              </span>
              <span className="text-sm text-zinc-500">{t("macros.kcalToday")}</span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <MacroMini label={t("macros.macroProtShort")} value={totals.proteinG} unit="g" color="text-blue-400" />
              <MacroMini label={t("macros.macroCarbShort")} value={totals.carbsG} unit="g" color="text-yellow-400" />
              <MacroMini label={t("macros.macroFatShort")} value={totals.fatG} unit="g" color="text-orange-400" />
            </div>
          </div>
        ) : (
          <p className="text-sm text-zinc-500 mb-3">
            {t("macros.trackHint")}
          </p>
        )}

        <div className="mt-4 space-y-2">
          <Button
            variant="primary"
            size="sm"
            className="w-full gap-2"
            onClick={() => {
              setFormCalories("");
              setFormProtein("");
              setFormCarbs("");
              setFormFat("");
              setShowSetup(true);
            }}
          >
            <Flame className="w-4 h-4" />
            {t("macros.setGoalsManually")}
          </Button>
          {onOpenMealPlan && (
            <Button
              variant="secondary"
              size="sm"
              className="w-full gap-2"
              onClick={onOpenMealPlan}
            >
              <UtensilsCrossed className="w-4 h-4" />
              {t("macros.createMealPlanAuto")}
            </Button>
          )}
        </div>
      </Card>
    );
  }

  // Manual goals setup form
  if (showSetup || editingGoals) {
    return (
      <Card className="p-5 border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-primary-500" />
            <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
              {editingGoals ? t("macros.editGoals") : t("macros.setGoals")}
            </h3>
          </div>
          <button
            onClick={() => { setShowSetup(false); setEditingGoals(false); }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">{t("macros.dailyCalories")}</label>
            <input
              type="number"
              value={formCalories}
              onChange={(e) => setFormCalories(e.target.value)}
              placeholder={t("macros.caloriesPlaceholder")}
              className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 text-sm focus:outline-none focus:border-primary-500"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">{t("macros.protein")}</label>
              <input
                type="number"
                value={formProtein}
                onChange={(e) => setFormProtein(e.target.value)}
                placeholder="150"
                className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 text-sm focus:outline-none focus:border-primary-500"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">{t("macros.carbs")}</label>
              <input
                type="number"
                value={formCarbs}
                onChange={(e) => setFormCarbs(e.target.value)}
                placeholder="250"
                className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 text-sm focus:outline-none focus:border-primary-500"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">{t("macros.fat")}</label>
              <input
                type="number"
                value={formFat}
                onChange={(e) => setFormFat(e.target.value)}
                placeholder="65"
                className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 text-sm focus:outline-none focus:border-primary-500"
              />
            </div>
          </div>
          <p className="text-[10px] text-zinc-600">
            {t("macros.macrosOptional")}
          </p>
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              className="flex-1"
              onClick={handleSaveManualGoals}
              disabled={saving || !formCalories || parseInt(formCalories) <= 0}
            >
              {saving ? tc("saving") : tc("save")}
            </Button>
            {editingGoals && goalsSource === "manual" && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleClearManualGoals}
                disabled={saving}
              >
                {t("macros.clear")}
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
  }

  // Main view with goals + progress
  const calPct = hasGoals ? Math.min((totals!.caloriesKcal / goals.calories) * 100, 100) : 0;
  const calOver = hasGoals && totals!.caloriesKcal > goals.calories;
  const remaining = hasGoals ? goals.calories - totals!.caloriesKcal : 0;

  return (
    <Card className="p-5 border border-zinc-200 dark:border-zinc-800">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Flame className="w-5 h-5 text-primary-500" />
          <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{t("macros.title")}</h3>
        </div>
        <button
          onClick={openEditGoals}
          title={goalsSource === "plan" ? t("macros.adjustGoalsPlan") : t("macros.editGoalsTitle")}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Calories big number */}
      <div className="flex items-baseline gap-2 mb-2">
        <span className="text-3xl font-bold text-zinc-800 dark:text-zinc-100 tabular-nums">
          {totals?.caloriesKcal ?? 0}
        </span>
        <span className="text-sm text-zinc-500">/ {goals.calories} kcal</span>
      </div>

      {/* Calorie progress bar */}
      <div className="relative h-2.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden mb-3">
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full transition-all duration-500",
            calOver ? "bg-red-500" : calPct >= 90 ? "bg-green-500" : "bg-primary-500"
          )}
          style={{ width: `${calPct}%` }}
        />
      </div>

      {/* Remaining / completed message */}
      {remaining > 0 ? (
        <p className="text-xs text-zinc-500 mb-3">
          {t.rich("macros.remaining", {
            kcal: remaining,
            amount: (chunks) => <span className="text-zinc-700 dark:text-zinc-300 font-medium">{chunks}</span>,
          })}
          {goals.protein > 0 && totals && totals.proteinG < goals.protein && (
            t.rich("macros.remainingProtein", {
              grams: Math.round(goals.protein - totals.proteinG),
              amount: (chunks) => <span className="text-zinc-700 dark:text-zinc-300 font-medium">{chunks}</span>,
            })
          )}
        </p>
      ) : calOver ? (
        <p className="text-xs text-red-400 mb-3">
          {t("macros.exceeded", { kcal: Math.abs(remaining) })}
        </p>
      ) : (
        <p className="text-xs text-green-400 flex items-center gap-1 mb-3">
          <Check className="w-3.5 h-3.5" />
          {t("macros.goalReached")}
        </p>
      )}

      {/* Macro bars */}
      <div className="grid grid-cols-3 gap-3">
        <MacroBar
          label={t("macros.proteinLabel")}
          value={totals?.proteinG ?? 0}
          goal={goals.protein || undefined}
          unit="g"
          color="bg-blue-500"
        />
        <MacroBar
          label={t("macros.carbsLabel")}
          value={totals?.carbsG ?? 0}
          goal={goals.carbs || undefined}
          unit="g"
          color="bg-yellow-500"
        />
        <MacroBar
          label={t("macros.fatLabel")}
          value={totals?.fatG ?? 0}
          goal={goals.fat || undefined}
          unit="g"
          color="bg-orange-500"
        />
      </div>

      {/* Details toggle */}
      {macrosData && macrosData.hasMacrosData && (
        <button
          onClick={() => setShowDetails(!showDetails)}
          className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors mt-3"
        >
          {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {t("macros.byMeal")}
        </button>
      )}

      {showDetails && macrosData && (
        <div className="space-y-2 pt-2">
          {Object.entries(macrosData.byMealTypeToday).map(([type, data]) => {
            if (data.caloriesKcal === 0) return null;
            return (
              <div
                key={type}
                className="flex items-center justify-between p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 text-sm"
              >
                <span className="text-zinc-700 dark:text-zinc-300">{["breakfast", "lunch", "dinner", "snack"].includes(type) ? t(`macros.mealTypes.${type}`) : type}</span>
                <div className="text-right text-zinc-500 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">{data.caloriesKcal} kcal</span>
                  <span className="ml-2 text-xs">
                    P:{data.proteinG}g C:{data.carbsG}g G:{data.fatG}g
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Source indicator */}
      <p className="text-[10px] text-zinc-600 mt-3">
        {goalsSource === "plan" ? t("macros.goalsFromPlan") : t("macros.goalsManual")}
      </p>
    </Card>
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
        {Math.round(value)}{unit}
        {hasGoal && (
          <span className="text-zinc-500 font-normal text-xs">/{Math.round(goal)}</span>
        )}
      </p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}

function MacroMini({
  label,
  value,
  unit,
  color,
}: {
  label: string;
  value: number;
  unit: string;
  color: string;
}) {
  return (
    <div className="text-center">
      <p className={cn("text-sm font-semibold tabular-nums", color)}>
        {Math.round(value)}{unit}
      </p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}
