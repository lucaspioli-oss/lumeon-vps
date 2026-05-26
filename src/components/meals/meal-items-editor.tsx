"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MealPhotoEstimateItem } from "@/types/meal-estimate";

/** Parses a user-typed decimal accepting both `,` and `.` (pt-BR). Returns NaN on invalid. */
function parseDecimalInput(raw: string): number {
  if (!raw) return NaN;
  const cleaned = raw.replace(/[^\d,.\-]/g, "").replace(",", ".");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

/** Formats a number for display using pt-BR comma (when decimal). Empty when 0/NaN. */
function formatDecimalDisplay(n: number | undefined | null, allowDecimal = true): string {
  if (n == null || !Number.isFinite(n)) return "";
  if (!allowDecimal) return String(Math.round(n));
  // Strip trailing zeros, replace dot with comma.
  return String(Number.isInteger(n) ? n : Number(n.toFixed(2))).replace(".", ",");
}

export interface DecimalInputProps {
  value: number | undefined | null;
  onValueChange: (n: number) => void;
  className?: string;
  placeholder?: string;
  allowDecimal?: boolean;
  ariaLabel?: string;
}

/**
 * Decimal-aware input. Keeps a local string while editing so partial values like "1,"
 * survive parsing. Commits the parsed number on every keystroke; on blur, re-syncs
 * the display to the canonical formatted number.
 */
export function DecimalInput({
  value,
  onValueChange,
  className,
  placeholder,
  allowDecimal = true,
  ariaLabel,
}: DecimalInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const display = draft ?? formatDecimalDisplay(value, allowDecimal);

  return (
    <input
      type="text"
      inputMode={allowDecimal ? "decimal" : "numeric"}
      value={display}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={e => {
        const raw = e.target.value;
        setDraft(raw);
        const parsed = parseDecimalInput(raw);
        if (Number.isFinite(parsed)) {
          onValueChange(allowDecimal ? parsed : Math.round(parsed));
        } else if (raw === "" || raw === "-") {
          onValueChange(0);
        }
      }}
      onBlur={() => setDraft(null)}
      className={className}
    />
  );
}

export type PortionUnit = "g" | "ml";

const LIQUID_HINTS = /\b(suco|leite|caf[ée]|ch[áa]|[áa]gua|refrigerante|coca|guaran[áa]|cerveja|vinho|whisky|vodka|iogurte\s+l[íi]quido|smoothie|vitamina|shake|soro|isotonico|isot[oô]nico|kombucha|kefir|sopa|caldo)\b/i;

export function inferUnitFromItem(name: string, portion: string): PortionUnit {
  if (/\bml\b/i.test(portion) || /\bl\b/i.test(portion)) return "ml";
  if (LIQUID_HINTS.test(name)) return "ml";
  return "g";
}

export function parsePortion(portion: string): { value: number; unit: PortionUnit } | null {
  if (!portion) return null;
  // Recognize ml, g, l/L (liters → ml), and the word "litro(s)". Prefer the last match
  // (handles "1 concha (~80g)" → 80g and "1 copo (200ml)" → 200ml).
  const matches = [...portion.matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|litros?|l|g)\b/gi)];
  const last = matches[matches.length - 1];
  if (last) {
    const value = parseFloat(last[1].replace(",", "."));
    if (!Number.isFinite(value)) return null;
    const rawUnit = last[2].toLowerCase();
    if (rawUnit === "l" || rawUnit.startsWith("litro")) {
      return { value: value * 1000, unit: "ml" };
    }
    return { value, unit: rawUnit as PortionUnit };
  }
  // Bare number — caller decides unit via inferUnitFromItem.
  const bare = portion.match(/(\d+(?:[.,]\d+)?)/);
  if (!bare) return null;
  const value = parseFloat(bare[1].replace(",", "."));
  if (!Number.isFinite(value)) return null;
  return { value, unit: "g" };
}

export function formatPortion(value: number, unit: PortionUnit): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  // Keep 1 decimal place when meaningful; integers render without trailing ".0".
  const rounded = Math.round(value * 10) / 10;
  const formatted = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${formatted}${unit}`;
}

export function computeMealTotals(items: MealPhotoEstimateItem[]) {
  return {
    caloriesKcal: Math.round(items.reduce((sum, item) => sum + (item.caloriesKcal || 0), 0)),
    macros: {
      proteinG: Math.round(items.reduce((sum, item) => sum + (item.macros?.proteinG || 0), 0) * 10) / 10,
      carbsG: Math.round(items.reduce((sum, item) => sum + (item.macros?.carbsG || 0), 0) * 10) / 10,
      fatG: Math.round(items.reduce((sum, item) => sum + (item.macros?.fatG || 0), 0) * 10) / 10,
    },
  };
}

interface Baseline {
  value: number;
  unit: PortionUnit;
  cal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

interface MealItemsEditorProps {
  items: MealPhotoEstimateItem[];
  onItemsChange: (items: MealPhotoEstimateItem[]) => void;
  /**
   * Items used as proportional-recalc baseline. When this reference changes, baselines are
   * recaptured (parsed portion, unit, cal, macros frozen at this snapshot). Portion edits
   * then scale cal/macros from these originals to avoid rounding drift.
   * Pass `undefined` to disable proportional recalc.
   */
  baselineItems?: MealPhotoEstimateItem[];
  /** Show per-item g/ml toggle. When false, unit is forced to "g" and toggle is hidden. */
  enableUnitToggle?: boolean;
  /** Editable name field. When false, name is read-only. */
  editableName?: boolean;
}

export function MealItemsEditor({
  items,
  onItemsChange,
  baselineItems,
  enableUnitToggle = false,
  editableName = true,
}: MealItemsEditorProps) {
  const t = useTranslations("meals");
  const baselinesRef = useRef<Map<number, Baseline>>(new Map());

  useEffect(() => {
    if (!baselineItems) {
      baselinesRef.current = new Map();
      return;
    }
    const map = new Map<number, Baseline>();
    baselineItems.forEach((item, i) => {
      const parsed = parsePortion(item.estimatedPortion || "");
      const unit = enableUnitToggle
        ? (parsed?.unit ?? inferUnitFromItem(item.name, item.estimatedPortion || ""))
        : "g";
      map.set(i, {
        value: parsed?.value ?? 0,
        unit,
        cal: item.caloriesKcal || 0,
        proteinG: item.macros?.proteinG || 0,
        carbsG: item.macros?.carbsG || 0,
        fatG: item.macros?.fatG || 0,
      });
    });
    baselinesRef.current = map;
  }, [baselineItems, enableUnitToggle]);

  const update = (index: number, mutate: (item: MealPhotoEstimateItem) => MealPhotoEstimateItem) => {
    const next = items.map((it, i) => (i === index ? mutate({ ...it, macros: it.macros ? { ...it.macros } : undefined }) : it));
    onItemsChange(next);
  };

  const handleName = (i: number, value: string) => update(i, item => ({ ...item, name: value }));

  const handlePortionValue = (i: number, newVal: number) => {
    const baseline = baselinesRef.current.get(i);
    const unit = baseline?.unit ?? "g";
    update(i, item => {
      const next: MealPhotoEstimateItem = {
        ...item,
        estimatedPortion: newVal > 0 ? formatPortion(newVal, unit) : "",
      };
      if (baseline && baseline.value > 0 && newVal > 0) {
        const ratio = newVal / baseline.value;
        next.caloriesKcal = Math.round(baseline.cal * ratio);
        next.macros = {
          proteinG: Math.round(baseline.proteinG * ratio * 10) / 10,
          carbsG: Math.round(baseline.carbsG * ratio * 10) / 10,
          fatG: Math.round(baseline.fatG * ratio * 10) / 10,
        };
      }
      return next;
    });
  };

  const handlePortionUnit = (i: number, unit: PortionUnit) => {
    const baseline = baselinesRef.current.get(i);
    if (baseline) baseline.unit = unit;
    update(i, item => {
      const parsed = parsePortion(item.estimatedPortion || "");
      const currentVal = parsed?.value ?? baseline?.value ?? 0;
      return {
        ...item,
        estimatedPortion: currentVal > 0 ? formatPortion(currentVal, unit) : "",
      };
    });
  };

  const handleCalories = (i: number, v: number) => {
    const baseline = baselinesRef.current.get(i);
    if (baseline) baseline.cal = v;
    update(i, item => ({ ...item, caloriesKcal: v }));
  };

  const handleMacro = (i: number, key: "proteinG" | "carbsG" | "fatG", v: number) => {
    const baseline = baselinesRef.current.get(i);
    if (baseline) baseline[key] = v;
    update(i, item => ({
      ...item,
      macros: {
        proteinG: item.macros?.proteinG ?? 0,
        carbsG: item.macros?.carbsG ?? 0,
        fatG: item.macros?.fatG ?? 0,
        [key]: v,
      },
    }));
  };

  const handleRemove = (i: number) => {
    onItemsChange(items.filter((_, idx) => idx !== i));
  };

  const inputCls =
    "w-full bg-zinc-100 dark:bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none";
  const labelCls = "text-zinc-500 text-[10px] uppercase tracking-wider";

  return (
    <div className="space-y-2">
      {items.map((item, i) => {
        const parsed = parsePortion(item.estimatedPortion || "");
        const unit: PortionUnit = parsed?.unit ?? baselinesRef.current.get(i)?.unit ?? "g";
        const portionValue = parsed?.value ?? "";
        return (
          <div
            key={i}
            className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/50 space-y-2"
          >
            <div className="flex items-center gap-2">
              {editableName ? (
                <input
                  type="text"
                  value={item.name}
                  onChange={e => handleName(i, e.target.value)}
                  className="flex-1 min-w-0 bg-zinc-100 dark:bg-zinc-700/50 rounded-lg px-2.5 py-1.5 text-sm text-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600 focus:border-primary-500 focus:outline-none"
                />
              ) : (
                <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100 flex-1 truncate">
                  {item.name}
                </span>
              )}
              <button
                type="button"
                onClick={() => handleRemove(i)}
                className="p-1 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors flex-shrink-0"
                aria-label={t("items.removeItem")}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <label className={labelCls}>{t("items.portion")}</label>
                {enableUnitToggle ? (
                  <div className="flex items-stretch rounded-lg border border-zinc-300 dark:border-zinc-600 overflow-hidden bg-zinc-100 dark:bg-zinc-700/50 focus-within:border-primary-500">
                    <DecimalInput
                      value={typeof portionValue === "number" ? portionValue : undefined}
                      onValueChange={v => handlePortionValue(i, v)}
                      placeholder="150"
                      className="flex-1 min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 focus:outline-none"
                    />
                    <div className="flex border-l border-zinc-300 dark:border-zinc-600">
                      <button
                        type="button"
                        onClick={() => handlePortionUnit(i, "g")}
                        className={cn(
                          "px-2 text-[11px] font-semibold transition-colors",
                          unit === "g"
                            ? "bg-primary-600 text-white"
                            : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200",
                        )}
                        aria-pressed={unit === "g"}
                      >
                        g
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePortionUnit(i, "ml")}
                        className={cn(
                          "px-2 text-[11px] font-semibold transition-colors border-l border-zinc-300 dark:border-zinc-600",
                          unit === "ml"
                            ? "bg-primary-600 text-white"
                            : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200",
                        )}
                        aria-pressed={unit === "ml"}
                      >
                        ml
                      </button>
                    </div>
                  </div>
                ) : (
                  <DecimalInput
                    value={typeof portionValue === "number" ? portionValue : undefined}
                    onValueChange={v => handlePortionValue(i, v)}
                    placeholder="150"
                    className={inputCls}
                  />
                )}
              </div>
              <div className="min-w-0">
                <label className={labelCls}>{t("items.calories")}</label>
                <DecimalInput
                  value={item.caloriesKcal}
                  onValueChange={v => handleCalories(i, v)}
                  allowDecimal={false}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="min-w-0">
                <label className={labelCls}>{t("items.proteinShort")}</label>
                <DecimalInput
                  value={item.macros?.proteinG}
                  onValueChange={v => handleMacro(i, "proteinG", v)}
                  className={inputCls}
                />
              </div>
              <div className="min-w-0">
                <label className={labelCls}>{t("items.carbsShort")}</label>
                <DecimalInput
                  value={item.macros?.carbsG}
                  onValueChange={v => handleMacro(i, "carbsG", v)}
                  className={inputCls}
                />
              </div>
              <div className="min-w-0">
                <label className={labelCls}>{t("items.fatShort")}</label>
                <DecimalInput
                  value={item.macros?.fatG}
                  onValueChange={v => handleMacro(i, "fatG", v)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface MealItemsTotalsProps {
  totals: ReturnType<typeof computeMealTotals>;
  label?: string;
}

export function MealItemsTotals({ totals, label }: MealItemsTotalsProps) {
  const t = useTranslations("meals");
  return (
    <div className="p-3 rounded-xl bg-primary-500/10 border border-primary-500/20">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">{label ?? t("items.total")}</span>
        <span className="text-sm font-bold text-primary-400">{totals.caloriesKcal} kcal</span>
      </div>
      <div className="flex gap-3 text-[11px] text-zinc-400">
        <span>P: <strong className="text-zinc-700 dark:text-zinc-200">{totals.macros.proteinG}g</strong></span>
        <span>C: <strong className="text-zinc-700 dark:text-zinc-200">{totals.macros.carbsG}g</strong></span>
        <span>G: <strong className="text-zinc-700 dark:text-zinc-200">{totals.macros.fatG}g</strong></span>
      </div>
    </div>
  );
}

// Re-export for callers
export type { MealPhotoEstimateItem };
