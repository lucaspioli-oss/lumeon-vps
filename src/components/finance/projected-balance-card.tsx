"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { TrendingUp, TrendingDown, Sparkle } from "lucide-react";

interface Projection {
  monthYear: string;
  spentSoFar: number;
  earnedSoFar: number;
  realizedBalance: number;
  expectedAdditionalIncome: number;
  expectedAdditionalExpense: number;
  projectedBalance: number;
  daysUntilMonthEnd: number;
  confidence: "low" | "medium" | "high";
}

interface ForecastPoint {
  month: string;
  expectedIncome: number;
  expectedExpense: number;
  expectedBalance: number;
  confidence: number;
}

const fmt = (v: number, hide?: boolean) =>
  hide
    ? "•••"
    : new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
        minimumFractionDigits: 2,
      }).format(v);

const monthLabel = (ym: string, intlLocale: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(intlLocale, {
    month: "short",
  });
};

export function ProjectedBalanceCard({ hideValues }: { hideValues?: boolean }) {
  const t = useTranslations("finance");
  const intlLocale = useIntlLocale();
  const [projection, setProjection] = useState<Projection | null>(null);
  const [forecast, setForecast] = useState<ForecastPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/finance/projected-balance");
        if (!res.ok) throw new Error("Falha");
        const data = await res.json();
        if (active) {
          setProjection(data.projection);
          setForecast(data.forecast ?? []);
        }
      } catch (err) {
        console.error("[ProjectedBalanceCard]", err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="h-32 animate-pulse rounded-2xl border border-zinc-800/50 bg-zinc-900/30" />
    );
  }
  if (!projection) return null;

  const isPositive = projection.projectedBalance >= 0;
  const accent = isPositive ? "#10b981" : "#f43f5e";

  return (
    <div className="relative overflow-hidden rounded-2xl border border-zinc-800/60 bg-gradient-to-br from-zinc-900/90 to-zinc-950/90 p-4 backdrop-blur-sm">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full opacity-25 blur-3xl"
        style={{ background: accent }}
      />
      <div className="relative">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
              <Sparkle size={11} className="text-violet-400" />
              {t("projected.endOfMonthBalance")}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className="text-2xl font-bold tabular-nums"
                style={{ color: accent, textShadow: `0 0 12px ${accent}55` }}
              >
                {fmt(projection.projectedBalance, hideValues)}
              </span>
              {isPositive ? (
                <TrendingUp size={14} className="text-emerald-400" />
              ) : (
                <TrendingDown size={14} className="text-rose-400" />
              )}
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              {t("projected.daysLeft", { count: projection.daysUntilMonthEnd })} ·
              <span className="ml-1">
                {t("projected.confidenceLabel", { level: projection.confidence === "low" ? t("projected.confidenceLow") : projection.confidence === "high" ? t("projected.confidenceHigh") : t("projected.confidenceMedium") })}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-lg border border-zinc-800/60 bg-zinc-900/40 p-2">
            <div className="text-zinc-500">{t("projected.realized")}</div>
            <div className="text-zinc-200">
              <span className="text-emerald-400">+{fmt(projection.earnedSoFar, hideValues)}</span>{" "}
              <span className="text-rose-400">−{fmt(projection.spentSoFar, hideValues)}</span>
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800/60 bg-zinc-900/40 p-2">
            <div className="text-zinc-500">{t("projected.expectedUntilEnd")}</div>
            <div className="text-zinc-200">
              <span className="text-emerald-400">+{fmt(projection.expectedAdditionalIncome, hideValues)}</span>{" "}
              <span className="text-rose-400">−{fmt(projection.expectedAdditionalExpense, hideValues)}</span>
            </div>
          </div>
        </div>

        {forecast.length > 0 && (
          <div className="mt-3 border-t border-zinc-800/60 pt-3">
            <div className="mb-2 text-[11px] uppercase tracking-wider text-zinc-500">
              {t("projected.nextMonths")}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {forecast.map((f) => {
                const positive = f.expectedBalance >= 0;
                return (
                  <div
                    key={f.month}
                    className="rounded-lg border border-zinc-800/60 bg-zinc-900/30 p-2 text-center"
                  >
                    <div className="text-[10px] uppercase text-zinc-500">
                      {monthLabel(f.month, intlLocale)}
                    </div>
                    <div
                      className={`mt-1 text-xs font-semibold tabular-nums ${
                        positive ? "text-emerald-300" : "text-rose-300"
                      }`}
                    >
                      {hideValues
                        ? "•••"
                        : new Intl.NumberFormat("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                            maximumFractionDigits: 0,
                          }).format(f.expectedBalance)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
