"use client";

import { useTranslations } from "next-intl";
import {
  X,
  Flame,
  Clock,
  Users,
  RefreshCw,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { MealPlanOption, MealPlanMeal } from "@/types/meal-plan";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface MealOptionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  meal: MealPlanMeal | null;
  option: MealPlanOption | null;
  optionIndex: number;
  onQuickAdd?: () => void;
  onSwap?: () => void;
  quickAddLoading?: boolean;
  swapping?: boolean;
}

export function MealOptionDetailModal({
  isOpen,
  onClose,
  meal,
  option,
  optionIndex,
  onQuickAdd,
  onSwap,
  quickAddLoading,
  swapping,
}: MealOptionDetailModalProps) {
  const t = useTranslations("meals");
  if (!isOpen || !option || !meal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-lg p-6 animate-in slide-in-from-bottom duration-300 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-xs text-primary-400 font-medium mb-1">
              {meal.label}
            </p>
            <h2 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">
              {option.title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Macros row */}
        {(option.estimatedCalories || option.estimatedProteinG) && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-4">
            {option.estimatedCalories != null && (
              <div className="bg-orange-950/20 border border-orange-800/20 rounded-lg p-2 text-center">
                <Flame className="w-3.5 h-3.5 text-orange-400 mx-auto mb-0.5" />
                <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">{option.estimatedCalories}</p>
                <p className="text-[10px] text-zinc-500">{t("optionDetail.kcal")}</p>
              </div>
            )}
            {option.estimatedProteinG != null && (
              <div className="bg-blue-950/20 border border-blue-800/20 rounded-lg p-2 text-center">
                <p className="text-sm font-bold text-blue-300">{option.estimatedProteinG}g</p>
                <p className="text-[10px] text-zinc-500">{t("optionDetail.protein")}</p>
              </div>
            )}
            {option.estimatedCarbsG != null && (
              <div className="bg-yellow-950/20 border border-yellow-800/20 rounded-lg p-2 text-center">
                <p className="text-sm font-bold text-yellow-300">{option.estimatedCarbsG}g</p>
                <p className="text-[10px] text-zinc-500">{t("optionDetail.carbs")}</p>
              </div>
            )}
            {option.estimatedFatG != null && (
              <div className="bg-purple-950/20 border border-purple-800/20 rounded-lg p-2 text-center">
                <p className="text-sm font-bold text-purple-300">{option.estimatedFatG}g</p>
                <p className="text-[10px] text-zinc-500">{t("optionDetail.fat")}</p>
              </div>
            )}
          </div>
        )}

        {/* Prep time & servings */}
        {(option.prepTimeMinutes || option.servings) && (
          <div className="flex items-center gap-4 mb-4 text-xs text-zinc-400">
            {option.prepTimeMinutes != null && (
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {option.prepTimeMinutes} min
              </span>
            )}
            {option.servings != null && (
              <span className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                {t("optionDetail.servings", { count: option.servings })}
              </span>
            )}
          </div>
        )}

        {/* Ingredients */}
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-200 mb-2">{t("optionDetail.ingredients")}</h3>
          <ul className="space-y-1.5">
            {option.items.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-zinc-600 dark:text-zinc-300">
                <span className="text-primary-500 mt-0.5 text-xs">&#9679;</span>
                <span className="flex-1">{item}</span>
                {option.itemQuantities?.[i] && (
                  <span className="text-zinc-500 text-xs flex-shrink-0">
                    {option.itemQuantities[i]}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* Recipe steps */}
        {option.recipe && option.recipe.length > 0 && (
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-200 mb-2">{t("optionDetail.preparation")}</h3>
            <ol className="space-y-2">
              {option.recipe.map((step) => (
                <li key={step.order} className="flex items-start gap-3 text-sm">
                  <span className="w-5 h-5 rounded-full bg-primary-500/20 text-primary-400 text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                    {step.order}
                  </span>
                  <span className="text-zinc-600 dark:text-zinc-300">{step.instruction}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Portion notes */}
        {option.portionNotes && (
          <p className="text-xs text-zinc-500 italic mb-4">
            {option.portionNotes}
          </p>
        )}

        {/* Action buttons */}
        <div className="flex gap-2 mt-2">
          {onQuickAdd && (
            <button
              onClick={onQuickAdd}
              disabled={quickAddLoading}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-medium text-sm transition-all",
                "bg-primary-600 text-white hover:bg-primary-700",
                "disabled:opacity-50"
              )}
            >
              {quickAddLoading ? (
                <DotSpinner size="sm" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {t("optionDetail.logMeal")}
            </button>
          )}
          {onSwap && (
            <button
              onClick={onSwap}
              disabled={swapping}
              className={cn(
                "flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-medium text-sm transition-all",
                "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-300 dark:border-zinc-700",
                "disabled:opacity-50"
              )}
            >
              {swapping ? (
                <DotSpinner size="sm" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              {t("optionDetail.swap")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
