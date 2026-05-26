"use client";

import { useState, useMemo, useCallback } from "react";
import { useTranslations } from "next-intl";
import {
  ShoppingCart,
  ChevronDown,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ShoppingListItem } from "@/types/meal-plan";
import { multiplyShoppingList, groupByCategory, calculateTotal } from "@/lib/shopping-list";

interface ShoppingListSectionProps {
  items: ShoppingListItem[];
  totalFromPlan?: number;
}

const PERIOD_OPTIONS = [
  { value: 1, labelKey: "shoppingList.periods.week1" },
  { value: 2, labelKey: "shoppingList.periods.weeks2" },
  { value: 4, labelKey: "shoppingList.periods.month1" },
] as const;

function getStorageKey() {
  return "lumeon-shopping-checked";
}

function loadCheckedItems(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(getStorageKey());
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function saveCheckedItems(checked: Set<string>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(getStorageKey(), JSON.stringify([...checked]));
}

export function ShoppingListSection({ items, totalFromPlan }: ShoppingListSectionProps) {
  const t = useTranslations("meals");
  const [isOpen, setIsOpen] = useState(false);
  const [multiplier, setMultiplier] = useState(1);
  const [checked, setChecked] = useState<Set<string>>(() => loadCheckedItems());

  const scaledItems = useMemo(
    () => multiplyShoppingList(items, multiplier),
    [items, multiplier]
  );

  const groups = useMemo(() => groupByCategory(scaledItems), [scaledItems]);

  const total = useMemo(
    () => totalFromPlan ? Math.round(totalFromPlan * multiplier * 100) / 100 : calculateTotal(scaledItems),
    [totalFromPlan, multiplier, scaledItems]
  );

  const checkedCount = useMemo(
    () => items.filter((i) => checked.has(i.item)).length,
    [items, checked]
  );

  const toggleItem = useCallback((itemName: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(itemName)) {
        next.delete(itemName);
      } else {
        next.add(itemName);
      }
      saveCheckedItems(next);
      return next;
    });
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-full p-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <ShoppingCart className="w-4 h-4 text-primary-500" />
          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {t("shoppingList.title")}
          </span>
          {total > 0 && (
            <span className="text-xs text-green-400 font-semibold ml-1">
              ~R$ {total.toFixed(2)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {checkedCount > 0 && (
            <span className="text-xs text-zinc-500">
              {checkedCount}/{items.length}
            </span>
          )}
          <ChevronDown
            className={cn(
              "w-4 h-4 text-zinc-400 transition-transform duration-200",
              isOpen && "rotate-180"
            )}
          />
        </div>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 space-y-3">
          {/* Period selector */}
          <div className="flex items-center gap-1.5">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setMultiplier(opt.value)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                  multiplier === opt.value
                    ? "bg-primary-600 text-white"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                )}
              >
                {t(opt.labelKey)}
              </button>
            ))}
          </div>

          {/* Total */}
          {total > 0 && (
            <div className="bg-green-950/20 border border-green-800/30 rounded-lg px-3 py-2 flex items-center justify-between">
              <span className="text-xs text-green-400 font-medium">
                {t("shoppingList.totalEstimated", { period: (() => { const k = PERIOD_OPTIONS.find((p) => p.value === multiplier)?.labelKey; return k ? t(k) : ""; })() })}
              </span>
              <span className="text-sm font-bold text-green-300">
                R$ {total.toFixed(2)}
              </span>
            </div>
          )}

          {/* Progress */}
          {checkedCount > 0 && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>{t("shoppingList.itemsBought", { checked: checkedCount, total: items.length })}</span>
                <span>{Math.round((checkedCount / items.length) * 100)}%</span>
              </div>
              <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary-500 rounded-full transition-all duration-300"
                  style={{ width: `${(checkedCount / items.length) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* Grouped items */}
          {groups.map((group) => (
            <div key={group.category}>
              <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-1.5">
                {group.emoji} {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const isChecked = checked.has(item.item);
                  return (
                    <button
                      key={item.item}
                      onClick={() => toggleItem(item.item)}
                      className={cn(
                        "w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors",
                        "hover:bg-zinc-100 dark:hover:bg-zinc-800/50",
                        isChecked && "opacity-50"
                      )}
                    >
                      <div
                        className={cn(
                          "w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors",
                          isChecked
                            ? "bg-primary-500 border-primary-500"
                            : "border-zinc-300 dark:border-zinc-600"
                        )}
                      >
                        {isChecked && <Check className="w-3 h-3 text-white" />}
                      </div>
                      <span
                        className={cn(
                          "text-sm flex-1",
                          isChecked
                            ? "line-through text-zinc-400 dark:text-zinc-600"
                            : "text-zinc-700 dark:text-zinc-300"
                        )}
                      >
                        {item.item}
                      </span>
                      <span className="text-xs text-zinc-500 flex-shrink-0">
                        {item.quantity}{item.unit}
                      </span>
                      {item.estimatedCostBRL > 0 && (
                        <span className="text-xs text-zinc-600 flex-shrink-0">
                          R${item.estimatedCostBRL.toFixed(2)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Disclaimer */}
          <p className="text-[10px] text-zinc-600 text-center pt-1">
            {t("shoppingList.disclaimer")}
          </p>
        </div>
      )}
    </div>
  );
}
