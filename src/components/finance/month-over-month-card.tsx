"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface MonthSnapshot {
  month: string;
  income: number;
  expense: number;
  balance: number;
}

const fmt = (v: number, hide?: boolean) =>
  hide
    ? "•••"
    : new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
        maximumFractionDigits: 0,
      }).format(v);

const monthLabel = (ym: string, intlLocale: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(intlLocale, {
    month: "long",
  });
};

export function MonthOverMonthCard({ hideValues, refreshKey }: { hideValues?: boolean; refreshKey?: number }) {
  const t = useTranslations("finance");
  const intlLocale = useIntlLocale();
  const [history, setHistory] = useState<MonthSnapshot[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/finance/projected-balance");
        if (!res.ok) return;
        const data = await res.json();
        if (active) setHistory(data.history ?? []);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (loading) {
    return (
      <div className="h-32 animate-pulse rounded-2xl border border-zinc-800/50 bg-zinc-900/30" />
    );
  }
  if (history.length < 2) return null;

  const current = history[history.length - 1];
  const previous = history[history.length - 2];

  const incomeDiff = current.income - previous.income;
  const expenseDiff = current.expense - previous.expense;
  const balanceDiff = current.balance - previous.balance;

  const incomePct = previous.income > 0 ? (incomeDiff / previous.income) * 100 : 0;
  const expensePct = previous.expense > 0 ? (expenseDiff / previous.expense) * 100 : 0;

  const Stat = ({
    label,
    current,
    diff,
    pct,
    invert = false,
  }: {
    label: string;
    current: number;
    diff: number;
    pct: number;
    invert?: boolean;
  }) => {
    const isPositive = diff >= 0;
    // invert: para despesas, aumento é ruim
    const isFavorable = invert ? !isPositive : isPositive;
    const Icon = Math.abs(diff) < 1 ? Minus : isPositive ? TrendingUp : TrendingDown;
    const color = Math.abs(diff) < 1
      ? "text-zinc-500"
      : isFavorable
      ? "text-emerald-400"
      : "text-rose-400";

    return (
      <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-zinc-800/60 bg-zinc-900/30 p-3 sm:flex-col sm:items-start sm:justify-start">
        <div className="min-w-0 flex-1 sm:flex-initial">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">{label}</div>
          <div className="mt-0.5 truncate text-base font-semibold text-zinc-100 tabular-nums sm:mt-1 sm:text-lg">
            {fmt(current, hideValues)}
          </div>
        </div>
        <div className={`flex shrink-0 items-center gap-1 text-[11px] tabular-nums sm:mt-1 ${color}`}>
          <Icon size={11} />
          <span className="truncate">
            {hideValues ? "•••" : `${diff >= 0 ? "+" : ""}${fmt(Math.abs(diff))}`}
            {Math.abs(pct) > 0.5 && !hideValues && (
              <span className="ml-1 opacity-70">
                ({pct >= 0 ? "+" : ""}
                {pct.toFixed(0)}%)
              </span>
            )}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-zinc-800/60 bg-zinc-950/40 p-4 backdrop-blur-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-zinc-100">
            <span className="capitalize">{monthLabel(current.month, intlLocale)}</span>{" "}
            <span className="text-zinc-500">{t("monthOverMonth.vs")}</span>{" "}
            <span className="capitalize text-zinc-400">{monthLabel(previous.month, intlLocale)}</span>
          </h3>
          <p className="text-[11px] text-zinc-500">{t("monthOverMonth.subtitle")}</p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:grid sm:grid-cols-3">
        <Stat label={t("monthOverMonth.income")} current={current.income} diff={incomeDiff} pct={incomePct} />
        <Stat
          label={t("monthOverMonth.expense")}
          current={current.expense}
          diff={expenseDiff}
          pct={expensePct}
          invert
        />
        <Stat label={t("monthOverMonth.balance")} current={current.balance} diff={balanceDiff} pct={0} />
      </div>
    </div>
  );
}
