"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { useTranslations } from "next-intl";

interface BudgetCardProps {
  budget: {
    id: string;
    name: string | null;
    amount: number;
    spent: number;
    remaining: number;
    percentage: number;
    status: "ok" | "warning" | "exceeded";
    category: { id: string; name: string; emoji: string; color: string } | null;
    emoji: string | null;
  };
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  hideValues?: boolean;
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(v);

export function BudgetCard({
  budget,
  onEdit,
  onDelete,
  hideValues,
}: BudgetCardProps) {
  const t = useTranslations("finance");
  const label = budget.name || budget.category?.name || t("budgets.totalBudget");
  const emoji = budget.emoji || budget.category?.emoji || "💸";

  // Anel de progresso SVG — cyberpunk neon
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(budget.percentage, 100);
  const dashOffset = circumference - (clamped / 100) * circumference;

  const ringColor = useMemo(() => {
    if (budget.status === "exceeded") return "#ef4444";
    if (budget.status === "warning") return "#f59e0b";
    return budget.category?.color || "#8B5CF6";
  }, [budget.status, budget.category?.color]);

  const statusGlow = useMemo(() => {
    if (budget.status === "exceeded") return "shadow-[0_0_20px_rgba(239,68,68,0.35)]";
    if (budget.status === "warning") return "shadow-[0_0_18px_rgba(245,158,11,0.28)]";
    return "shadow-[0_0_18px_rgba(139,92,246,0.22)]";
  }, [budget.status]);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-zinc-800/80 bg-gradient-to-br from-zinc-900/90 via-zinc-900/70 to-zinc-950/90 p-4 transition-all hover:border-zinc-700 ${statusGlow}`}
    >
      {/* Halo neon de fundo conforme status */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full opacity-30 blur-3xl transition"
        style={{ background: ringColor }}
      />

      <div className="relative flex items-start gap-4">
        {/* Anel SVG de progresso */}
        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 64 64"
            className="-rotate-90"
            width={80}
            height={80}
          >
            <circle
              cx={32}
              cy={32}
              r={radius}
              fill="none"
              stroke="rgba(63,63,70,0.5)"
              strokeWidth={5}
            />
            <circle
              cx={32}
              cy={32}
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth={5}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                filter: `drop-shadow(0 0 6px ${ringColor})`,
                transition: "stroke-dashoffset 600ms cubic-bezier(0.22,1,0.36,1)",
              }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-base leading-none">{emoji}</span>
            <span className="mt-0.5 text-[10px] font-bold tracking-wide text-zinc-300">
              {Math.round(budget.percentage)}%
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-zinc-100">
                {label}
              </h3>
              <p className="text-[11px] text-zinc-500">
                {budget.status === "exceeded"
                  ? t("budgets.statusExceeded")
                  : budget.status === "warning"
                  ? t("budgets.statusWarning")
                  : t("budgets.statusOk")}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              {onEdit && (
                <button
                  onClick={() => onEdit(budget.id)}
                  className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800/60 hover:text-zinc-200"
                  aria-label={t("budgets.editAria")}
                >
                  <Pencil size={14} />
                </button>
              )}
              {onDelete && (
                <button
                  onClick={() => onDelete(budget.id)}
                  className="rounded-lg p-1 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                  aria-label={t("budgets.deleteAria")}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Barra horizontal complementar (mobile-friendly) */}
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/70">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${Math.min(budget.percentage, 100)}%`,
                background: `linear-gradient(90deg, ${ringColor}55, ${ringColor})`,
                boxShadow: `0 0 10px ${ringColor}`,
              }}
            />
            {budget.percentage > 100 && (
              <div
                className="h-full -mt-1.5 rounded-full bg-rose-500/60"
                style={{
                  width: `${Math.min(budget.percentage - 100, 100)}%`,
                  marginLeft: "100%",
                  boxShadow: "0 0 12px rgba(244,63,94,0.6)",
                }}
              />
            )}
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2 text-xs">
            <span className="text-zinc-400">
              {hideValues ? "•••" : fmt(budget.spent)}{" "}
              <span className="text-zinc-600">{t("budgets.ofAmount", { amount: hideValues ? "•••" : fmt(budget.amount) })}</span>
            </span>
            <span
              className={`font-semibold ${
                budget.remaining < 0 ? "text-rose-400" : "text-zinc-300"
              }`}
            >
              {hideValues
                ? "•••"
                : budget.remaining >= 0
                ? t("budgets.remaining", { amount: fmt(budget.remaining) })
                : t("budgets.above", { amount: fmt(Math.abs(budget.remaining)) })}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
