"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sparkles,
  Coffee,
  Utensils,
  Moon,
  Apple,
  ChevronDown,
  Lightbulb,
  RefreshCw,
  Settings2,
  Trash2,
  BookOpen,
  AlertTriangle,
  Plus,
  Flame,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { MealPlanJson, MealPlanMeal, MealPlanOption, ShoppingListItem } from "@/types/meal-plan";
import { ShoppingListSection } from "@/components/meals/shopping-list-section";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface QuickAddPayload {
  mealType: string;
  optionTitle: string;
  items: string[];
  macros: {
    caloriesKcal?: number;
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
  };
}

interface MealPlanCardProps {
  loading: boolean;
  hasPlan: boolean;
  plan: MealPlanJson | null;
  onCreatePlan: () => void;
  onAdjust: () => void;
  onRegenerate: () => void;
  onDelete: (keepGoals?: boolean) => void;
  onQuickAdd?: (payload: QuickAddPayload) => Promise<void>;
  onSwapOption?: (mealType: string, optionIndex: number) => void;
  onOptionClick?: (meal: MealPlanMeal, option: MealPlanOption, optionIndex: number) => void;
  monthlyUsed?: number;
  monthlyLimit?: number;
  monthlyRemaining?: number;
  swapRemaining?: number;
  dailyCalories?: number;
  dailyProteinG?: number;
  dailyCarbsG?: number;
  dailyFatG?: number;
  quickAddLoading?: string | null;
  swappingKey?: string | null;
  onDismiss?: () => void;
}

const MEAL_ICONS: Record<string, typeof Coffee> = {
  breakfast: Coffee,
  lunch: Utensils,
  dinner: Moon,
  snack: Apple,
};

const MEAL_COLORS: Record<string, string> = {
  breakfast: "text-amber-500",
  lunch: "text-blue-500",
  dinner: "text-purple-500",
  snack: "text-green-500",
};

function MacrosPill({ option }: { option: MealPlanOption }) {
  if (!option.estimatedCalories && !option.estimatedProteinG) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-2 text-[11px] text-zinc-500">
      {option.estimatedCalories != null && (
        <span className="flex items-center gap-0.5">
          <Flame className="w-3 h-3 text-orange-400" />
          {option.estimatedCalories} kcal
        </span>
      )}
      {option.estimatedProteinG != null && (
        <span>{option.estimatedProteinG}g prot</span>
      )}
      {option.estimatedCarbsG != null && (
        <span>{option.estimatedCarbsG}g carb</span>
      )}
      {option.estimatedFatG != null && (
        <span>{option.estimatedFatG}g fat</span>
      )}
    </div>
  );
}

function MealSection({
  meal,
  onQuickAdd,
  onSwapOption,
  onOptionClick,
  quickAddLoading,
  swappingKey,
  swapRemaining = 0,
}: {
  meal: MealPlanMeal;
  onQuickAdd?: (payload: QuickAddPayload) => Promise<void>;
  onSwapOption?: (mealType: string, optionIndex: number) => void;
  onOptionClick?: (meal: MealPlanMeal, option: MealPlanOption, optionIndex: number) => void;
  quickAddLoading?: string | null;
  swappingKey?: string | null;
  swapRemaining?: number;
}) {
  const t = useTranslations("meals");
  const [isOpen, setIsOpen] = useState(false);
  const Icon = MEAL_ICONS[meal.type] || Utensils;
  const color = MEAL_COLORS[meal.type] || "text-primary-500";

  return (
    <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-full p-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "w-9 h-9 rounded-lg flex items-center justify-center",
              "bg-zinc-100 dark:bg-zinc-800"
            )}
          >
            <Icon className={cn("w-5 h-5", color)} />
          </div>
          <div>
            <h4 className="font-medium text-zinc-900 dark:text-zinc-100 text-sm">
              {meal.label}
            </h4>
            <p className="text-xs text-zinc-500">
              {t("planCard.optionsCount", { count: meal.options.length })}
            </p>
          </div>
        </div>
        <ChevronDown
          className={cn(
            "w-5 h-5 text-zinc-400 transition-transform duration-200",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen && (
        <div className="px-4 pb-4 space-y-3">
          {meal.options.map((option, idx) => {
            const optionKey = `${meal.type}-${idx}`;
            const isAdding = quickAddLoading === optionKey;
            const isSwapping = swappingKey === optionKey;
            const hasRecipe = option.recipe && option.recipe.length > 0;

            return (
              <div
                key={idx}
                className={cn(
                  "bg-zinc-50 dark:bg-zinc-800/50 rounded-lg p-3 transition-colors",
                  hasRecipe && "cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                )}
                onClick={() => onOptionClick?.(meal, option, idx)}
              >
                <div className="flex items-start justify-between gap-2">
                  <h5 className="text-sm font-semibold text-primary-500 mb-2 flex-1">
                    {option.title}
                    {option.prepTimeMinutes != null && (
                      <span className="text-[10px] text-zinc-500 font-normal ml-2">
                        {option.prepTimeMinutes}min
                      </span>
                    )}
                  </h5>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {onSwapOption && swapRemaining > 0 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSwapOption(meal.type, idx);
                        }}
                        disabled={!!swappingKey}
                        title={t("planCard.swapOption")}
                        className={cn(
                          "w-7 h-7 rounded-lg flex items-center justify-center transition-all",
                          "bg-zinc-200 dark:bg-zinc-700/50 hover:bg-zinc-300 dark:hover:bg-zinc-600/50 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200",
                          "disabled:opacity-50"
                        )}
                      >
                        {isSwapping ? (
                          <DotSpinner size="xs" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    {onQuickAdd && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickAdd({
                            mealType: meal.type,
                            optionTitle: option.title,
                            items: option.items,
                            macros: {
                              caloriesKcal: option.estimatedCalories,
                              proteinG: option.estimatedProteinG,
                              carbsG: option.estimatedCarbsG,
                              fatG: option.estimatedFatG,
                            },
                          });
                        }}
                        disabled={!!quickAddLoading}
                        title={t("planCard.logMeal")}
                        className={cn(
                          "w-7 h-7 rounded-lg flex items-center justify-center transition-all",
                          "bg-primary-500/10 hover:bg-primary-500/20 text-primary-500",
                          "disabled:opacity-50"
                        )}
                      >
                        {isAdding ? (
                          <DotSpinner size="xs" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <ul className="space-y-1">
                  {option.items.map((item, i) => (
                    <li
                      key={i}
                      className="text-sm text-zinc-700 dark:text-zinc-300 flex items-start gap-2"
                    >
                      <span className="text-primary-500 mt-0.5 text-xs">&#9679;</span>
                      <span className="flex-1">{item}</span>
                      {option.itemQuantities?.[i] && (
                        <span className="text-xs text-zinc-500 flex-shrink-0">
                          {option.itemQuantities[i]}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {option.portionNotes && (
                  <p className="text-xs text-zinc-500 mt-2 italic">
                    {option.portionNotes}
                  </p>
                )}
                <MacrosPill option={option} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CollapsibleList({
  title,
  icon: Icon,
  items,
  defaultOpen = false,
}: {
  title: string;
  icon: typeof Lightbulb;
  items: string[];
  defaultOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  if (items.length === 0) return null;

  return (
    <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-full p-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-primary-500" />
          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {title}
          </span>
        </div>
        <ChevronDown
          className={cn(
            "w-4 h-4 text-zinc-400 transition-transform duration-200",
            isOpen && "rotate-180"
          )}
        />
      </button>
      {isOpen && (
        <div className="px-4 pb-4">
          <ul className="space-y-1.5">
            {items.map((item, idx) => (
              <li
                key={idx}
                className="text-sm text-zinc-700 dark:text-zinc-300 flex items-start gap-2"
              >
                <span className="text-primary-500 mt-0.5 text-xs">&#9679;</span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function DeleteConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  hasGoals,
}: {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (keepGoals?: boolean) => void;
  hasGoals: boolean;
}) {
  const t = useTranslations("meals");
  const tCommon = useTranslations("common");
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-sm p-6 mx-4 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
          </div>
          <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {t("planCard.deleteTitle")}
          </h3>
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-4">
          {t("planCard.deleteConfirm")}
        </p>
        {hasGoals ? (
          <div className="space-y-2">
            <button
              onClick={() => onConfirm(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-red-500/10 border border-red-500/30 text-sm font-medium text-red-400 hover:bg-red-500/20 transition-colors"
            >
              {t("planCard.deleteKeepGoals")}
            </button>
            <button
              onClick={() => onConfirm(false)}
              className="w-full py-2.5 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
            >
              {t("planCard.deleteAll")}
            </button>
            <button
              onClick={onClose}
              className="w-full py-2 text-sm text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors"
            >
              {tCommon("cancel")}
            </button>
          </div>
        ) : (
          <div className="flex gap-3">
            <Button variant="secondary" onClick={onClose} className="flex-1">
              {tCommon("cancel")}
            </Button>
            <Button variant="danger" onClick={() => onConfirm(false)} className="flex-1">
              {t("planCard.deleteSimple")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function MealPlanCard({
  loading,
  hasPlan,
  plan,
  onCreatePlan,
  onAdjust,
  onRegenerate,
  onDelete,
  onQuickAdd,
  onSwapOption,
  onOptionClick,
  monthlyUsed = 0,
  monthlyLimit = 5,
  monthlyRemaining = 5,
  swapRemaining = 0,
  dailyCalories,
  dailyProteinG,
  dailyCarbsG,
  dailyFatG,
  quickAddLoading,
  swappingKey,
  onDismiss,
}: MealPlanCardProps) {
  const t = useTranslations("meals");
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const canUseAi = monthlyRemaining > 0;

  // STATE 0: Loading
  if (loading) {
    return (
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <Skeleton className="w-5 h-5 rounded" />
          <Skeleton className="h-5 w-48" />
        </div>
        <Skeleton className="h-4 w-full mb-2" />
        <Skeleton className="h-4 w-3/4 mb-4" />
        <Skeleton className="h-10 w-40" />
      </Card>
    );
  }

  // STATE 1: No plan
  if (!hasPlan || !plan) {
    return (
      <Card className="relative p-6 border-2 border-dashed border-zinc-300 dark:border-zinc-700">
        {onDismiss && (
          <button
            onClick={onDismiss}
            title={t("planCard.hidePlanning")}
            className="absolute top-3 right-3 p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <div className="text-center py-4">
          <div className="w-14 h-14 rounded-2xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-7 h-7 text-primary-500" />
          </div>
          <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">
            {t("planCard.emptyTitle")}
          </h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-6 max-w-sm mx-auto">
            {t("planCard.emptyDesc")}
          </p>
          <Button onClick={onCreatePlan} className="gap-2 glow-sm">
            <Sparkles className="w-4 h-4" />
            {t("planCard.createPlan")}
          </Button>
        </div>
      </Card>
    );
  }

  // STATE 2: With plan
  return (
    <>
      <DeleteConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        hasGoals={!!(dailyCalories && dailyCalories > 0)}
        onConfirm={(keepGoals) => {
          setShowDeleteModal(false);
          onDelete(keepGoals);
        }}
      />

      <Card className="p-6">
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary-500" />
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {t("planCard.yourPlan")}
            </h3>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={onAdjust}
              disabled={!canUseAi}
              title={canUseAi ? t("planCard.adjust") : t("planCard.monthlyLimitReached", { used: monthlyUsed, limit: monthlyLimit })}
              className={cn(
                "p-2 rounded-lg transition-colors",
                canUseAi
                  ? "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  : "opacity-40 cursor-not-allowed"
              )}
            >
              <Settings2 className="w-4 h-4 text-zinc-500" />
            </button>
            <button
              onClick={onRegenerate}
              disabled={!canUseAi}
              title={canUseAi ? t("planCard.regenerate") : t("planCard.monthlyLimitReached", { used: monthlyUsed, limit: monthlyLimit })}
              className={cn(
                "p-2 rounded-lg transition-colors",
                canUseAi
                  ? "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  : "opacity-40 cursor-not-allowed"
              )}
            >
              <RefreshCw className="w-4 h-4 text-zinc-500" />
            </button>
            <button
              onClick={() => setShowDeleteModal(true)}
              title={t("planCard.delete")}
              className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
            >
              <Trash2 className="w-4 h-4 text-zinc-500 hover:text-red-500" />
            </button>
          </div>
        </div>

        {/* Meta info */}
        <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-xl p-3 mb-3">
          <div className="flex items-center gap-4 text-sm flex-wrap">
            <span className="text-zinc-600 dark:text-zinc-400">
              <span className="font-medium text-zinc-900 dark:text-zinc-200">{t("planCard.objective")}</span>{" "}
              {plan.meta.objectiveLabel}
            </span>
            <span className="text-zinc-600 dark:text-zinc-400">
              <span className="font-medium text-zinc-900 dark:text-zinc-200">{t("planCard.meals")}</span>{" "}
              {t("planCard.mealsPerDay", { count: plan.meta.mealsPerDay })}
            </span>
          </div>
        </div>

        {/* Daily macro target */}
        {dailyCalories != null && dailyCalories > 0 && (
          <div className="bg-primary-500/5 border border-primary-500/10 rounded-xl p-3 mb-3">
            <p className="text-xs font-medium text-primary-400 mb-1">{t("planCard.dailyTargetCalculated")}</p>
            <div className="flex items-center gap-3 text-sm flex-wrap">
              <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                <Flame className="w-3.5 h-3.5 inline text-orange-400 mr-0.5" />
                {dailyCalories} kcal
              </span>
              {dailyProteinG != null && (
                <span className="text-zinc-400">{t("planCard.proteinShort", { grams: Math.round(dailyProteinG) })}</span>
              )}
              {dailyCarbsG != null && (
                <span className="text-zinc-400">{t("planCard.carbsShort", { grams: Math.round(dailyCarbsG) })}</span>
              )}
              {dailyFatG != null && (
                <span className="text-zinc-400">{t("planCard.fatShort", { grams: Math.round(dailyFatG) })}</span>
              )}
            </div>
          </div>
        )}

        {/* Monthly usage */}
        <div className="flex items-center gap-2 text-xs text-zinc-500 mb-3">
          <Sparkles className="w-3.5 h-3.5 text-primary-500" />
          <span>
            {t("planCard.aiThisMonth")} <span className="font-medium text-zinc-600 dark:text-zinc-300">{monthlyUsed}/{monthlyLimit}</span>
          </span>
          {monthlyRemaining <= 2 && monthlyRemaining > 0 && (
            <span className="text-amber-400 font-medium">
              {t("planCard.remaining", { count: monthlyRemaining })}
            </span>
          )}
          {monthlyRemaining === 0 && (
            <span className="text-red-400 font-medium">{t("planCard.limitReached")}</span>
          )}
        </div>

        {/* Meals accordion */}
        <div className="space-y-2 mb-4">
          {plan.meals.map((meal) => (
            <MealSection
              key={meal.type}
              meal={meal}
              onQuickAdd={onQuickAdd}
              onSwapOption={onSwapOption}
              onOptionClick={onOptionClick}
              quickAddLoading={quickAddLoading}
              swappingKey={swappingKey}
              swapRemaining={swapRemaining}
            />
          ))}
        </div>

        {/* Extra sections */}
        <div className="space-y-2">
          <CollapsibleList
            title={t("planCard.tips")}
            icon={Lightbulb}
            items={plan.guidelines}
          />
          <CollapsibleList
            title={t("planCard.substitutions")}
            icon={BookOpen}
            items={plan.substitutions}
          />
          {/* Shopping list — structured or simple depending on format */}
          {Array.isArray(plan.shoppingList) && plan.shoppingList.length > 0 && (
            typeof plan.shoppingList[0] === "object" && "item" in (plan.shoppingList[0] as Record<string, unknown>) ? (
              <ShoppingListSection
                items={plan.shoppingList as ShoppingListItem[]}
                totalFromPlan={plan.shoppingListTotal}
              />
            ) : (
              <CollapsibleList
                title={t("planCard.shoppingList")}
                icon={Lightbulb}
                items={(plan.shoppingList as unknown as string[])}
              />
            )
          )}
        </div>
      </Card>
    </>
  );
}
