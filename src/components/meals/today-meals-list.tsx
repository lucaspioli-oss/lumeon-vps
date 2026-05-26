"use client";

import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Coffee, Utensils, Moon, Apple, UtensilsCrossed, Pencil, Trash2 } from "lucide-react";

interface MealItem {
  id: string;
  name: string;
  portion?: string | null;
  caloriesKcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
}

interface TodayMeal {
  id: string;
  type: string;
  quality: string;
  time?: string | null;
  note?: string | null;
  caloriesKcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  estimateSource?: string | null;
  items?: MealItem[];
}

interface TodayMealsListProps {
  meals: TodayMeal[];
  onAddMeal: () => void;
  onEdit?: (meal: TodayMeal) => void;
  onDelete?: (mealId: string) => void;
}

const mealTypeIconConfig: Record<string, typeof Coffee> = {
  breakfast: Coffee,
  lunch: Utensils,
  dinner: Moon,
  snack: Apple,
};

const qualityStyleConfig: Record<string, { dotColor: string; bgColor: string }> = {
  healthy: { dotColor: "bg-green-500", bgColor: "bg-green-500/10 text-green-400" },
  ok: { dotColor: "bg-yellow-500", bgColor: "bg-yellow-500/10 text-yellow-400" },
  heavy: { dotColor: "bg-orange-500", bgColor: "bg-orange-500/10 text-orange-400" },
};

export function TodayMealsList({ meals, onAddMeal, onEdit, onDelete }: TodayMealsListProps) {
  const t = useTranslations("meals");

  const mealTypeLabels: Record<string, string> = {
    breakfast: t("mealTypes.breakfast"),
    lunch: t("mealTypes.lunch"),
    dinner: t("mealTypes.dinner"),
    snack: t("mealTypes.snack"),
  };

  const qualityLabels: Record<string, string> = {
    healthy: t("quality.healthy"),
    ok: t("quality.ok"),
    heavy: t("quality.heavy"),
  };

  if (meals.length === 0) {
    return (
      <Card className="p-8 text-center">
        <UtensilsCrossed className="w-10 h-10 mx-auto mb-3 text-zinc-400 dark:text-zinc-600" />
        <p className="text-zinc-500 dark:text-zinc-400 mb-1">{t("todayList.emptyTitle")}</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-600 mb-4">{t("todayList.emptySubtitle")}</p>
        <button
          onClick={onAddMeal}
          className="px-4 py-2 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-500 transition-colors"
        >
          {t("todayList.logMeal")}
        </button>
      </Card>
    );
  }

  // Sort: breakfast → lunch → dinner → snack
  const typeOrder = ["breakfast", "lunch", "dinner", "snack"];
  const sorted = [...meals].sort((a, b) => typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
          {t("todayList.title")}
        </h2>
        <span className="text-sm text-zinc-500 dark:text-zinc-500">
          {t("todayList.count", { count: meals.length })}
        </span>
      </div>

      {sorted.map((meal) => {
        const Icon = mealTypeIconConfig[meal.type] || UtensilsCrossed;
        const typeLabel = mealTypeLabels[meal.type] || meal.type;
        const qualityStyle = qualityStyleConfig[meal.quality] || qualityStyleConfig.ok;
        const qualityLabel = qualityLabels[meal.quality] || qualityLabels.ok;
        const hasMacros = meal.caloriesKcal != null;

        return (
          <Card key={meal.id} className="p-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-primary-500/10">
                <Icon className="w-5 h-5 text-primary-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-medium text-zinc-800 dark:text-zinc-100 text-sm">{typeLabel}</span>
                  <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${qualityStyle.bgColor}`}>
                    {qualityLabel}
                  </span>
                  {meal.time && (
                    <span className="text-xs text-zinc-500">{meal.time}</span>
                  )}
                  <div className="flex items-center gap-1 ml-auto">
                    {onEdit && (
                      <button
                        onClick={() => onEdit(meal)}
                        title={t("todayList.editMeal")}
                        className="p-2.5 rounded-lg text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {onDelete && (
                      <button
                        onClick={() => onDelete(meal.id)}
                        title={t("todayList.removeMeal")}
                        className="p-2.5 rounded-lg text-zinc-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/20 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Macros line */}
                {hasMacros && (
                  <div className="flex items-center gap-3 text-xs mb-1.5">
                    <span className="font-semibold text-primary-400">
                      {meal.caloriesKcal} kcal
                    </span>
                    {meal.proteinG != null && (
                      <span className="text-zinc-500">
                        P:<strong className="text-zinc-700 dark:text-zinc-300">{meal.proteinG}g</strong>
                      </span>
                    )}
                    {meal.carbsG != null && (
                      <span className="text-zinc-500">
                        C:<strong className="text-zinc-700 dark:text-zinc-300">{meal.carbsG}g</strong>
                      </span>
                    )}
                    {meal.fatG != null && (
                      <span className="text-zinc-500">
                        G:<strong className="text-zinc-700 dark:text-zinc-300">{meal.fatG}g</strong>
                      </span>
                    )}
                  </div>
                )}

                {/* Items list */}
                {meal.items && meal.items.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {meal.items.map((item) => (
                      <span
                        key={item.id}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700/50"
                      >
                        {item.name}
                        {item.portion && <span className="text-zinc-500 dark:text-zinc-600 ml-1">({item.portion})</span>}
                      </span>
                    ))}
                  </div>
                )}

                {/* Note (if no items) */}
                {(!meal.items || meal.items.length === 0) && meal.note && (
                  <p className="text-xs text-zinc-500 truncate mt-0.5">{meal.note}</p>
                )}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
