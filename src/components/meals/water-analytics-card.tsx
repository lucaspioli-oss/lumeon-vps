"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Droplet, Trophy, TrendingUp, Target, Droplets, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface WaterAnalyticsProps {
  period: "week" | "month";
}

interface DailyWater {
  date: string;
  milliliters: number;
  goalReached: boolean;
}

interface WaterAnalyticsData {
  dailyData: DailyWater[];
  totalMl: number;
  avgMlPerDay: number;
  daysTracked: number;
  daysGoalReached: number;
  goalMl: number;
  bestDay: { date: string; milliliters: number } | null;
  goalReachedRate: number;
  periodDays: number;
}

function formatDateShort(dateStr: string) {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
}

function formatDateDay(dateStr: string) {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("pt-BR", { day: "2-digit" });
}

export function WaterAnalyticsCard({ period }: WaterAnalyticsProps) {
  const [data, setData] = useState<WaterAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/water/analytics?period=${period}`)
      .then((res) => res.json())
      .then((d) => setData(d))
      .catch((err) => console.error("Error loading water analytics:", err))
      .finally(() => setLoading(false));
  }, [period]);

  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-surface-skeleton rounded-xl" />
            <div className="flex-1">
              <div className="h-5 bg-surface-skeleton rounded w-28 mb-1.5" />
              <div className="h-3 bg-surface-skeleton rounded w-36" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="h-20 bg-surface-skeleton rounded-xl" />
            <div className="h-20 bg-surface-skeleton rounded-xl" />
            <div className="h-20 bg-surface-skeleton rounded-xl" />
            <div className="h-20 bg-surface-skeleton rounded-xl" />
          </div>
          <div className="h-24 bg-surface-skeleton rounded-xl" />
        </div>
      </Card>
    );
  }

  if (!data) return null;

  const avgLiters = (data.avgMlPerDay / 1000).toFixed(1);
  const goalLiters = (data.goalMl / 1000).toFixed(1);
  const totalLiters = (data.totalMl / 1000).toFixed(1);
  const avgPercentage = Math.min((data.avgMlPerDay / data.goalMl) * 100, 100);
  const goalDaysPercentage = data.periodDays > 0
    ? (data.daysGoalReached / data.periodDays) * 100
    : 0;

  // Build full date range for chart (fill missing days with 0)
  const chartDays: { date: string; ml: number; goalReached: boolean }[] = [];
  const now = new Date();
  for (let i = data.periodDays - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];
    const record = data.dailyData.find((r) => r.date === dateStr);
    chartDays.push({
      date: dateStr,
      ml: record?.milliliters || 0,
      goalReached: record?.goalReached || false,
    });
  }

  const maxMl = Math.max(data.goalMl, ...chartDays.map((d) => d.ml));

  // Health thresholds (ml per day)
  const MINIMUM_HEALTHY_ML = 1500; // abaixo disso = desidratação
  const LOW_ML = 1000; // abaixo disso = risco

  const isBelowHealthy = data.avgMlPerDay < MINIMUM_HEALTHY_ML && data.daysTracked > 0;
  const isCriticallyLow = data.avgMlPerDay < LOW_ML && data.daysTracked > 0;
  const daysWithoutWater = data.periodDays - data.daysTracked;
  const hasManySkippedDays = daysWithoutWater >= Math.ceil(data.periodDays * 0.4);

  // Health warnings
  const warnings: string[] = [];
  if (isCriticallyLow) {
    warnings.push(`Sua média de ${avgLiters}L/dia está muito abaixo do mínimo saudável (1.5L). A desidratação crônica pode causar fadiga, dor de cabeça e problemas renais.`);
  } else if (isBelowHealthy) {
    warnings.push(`Sua média de ${avgLiters}L/dia está abaixo do mínimo recomendado (1.5L). Tente aumentar gradualmente.`);
  }
  if (hasManySkippedDays && data.daysTracked > 0) {
    warnings.push(`Você não registrou água em ${daysWithoutWater} de ${data.periodDays} dias. Manter o registro ajuda a criar o hábito.`);
  }

  // Positive insight
  let insight = "";
  if (data.daysTracked === 0) {
    insight = "Nenhum registro de água neste período. Comece a rastrear para acompanhar sua hidratação!";
  } else if (data.goalReachedRate >= 80) {
    insight = `Excelente! Meta atingida em ${data.goalReachedRate}% dos dias. Sua hidratação está ótima!`;
  } else if (data.goalReachedRate >= 50) {
    insight = `Bom progresso — meta em ${data.goalReachedRate}% dos dias. Tente manter a constância.`;
  } else if (avgPercentage >= 60) {
    insight = `Você está chegando perto da meta na maioria dos dias. Um pouco mais de esforço faz diferença!`;
  } else if (data.goalReachedRate > 0) {
    insight = `Meta batida em ${data.daysGoalReached} de ${data.periodDays} dias. Tente beber água com mais regularidade.`;
  } else if (data.daysTracked > 0) {
    insight = `Você registrou água em ${data.daysTracked} dia${data.daysTracked > 1 ? "s" : ""}, mas não atingiu a meta em nenhum. Aumente gradualmente!`;
  }

  const periodLabel = period === "week" ? "7 dias" : "30 dias";

  return (
    <Card className="p-5">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-cyan-900/30 flex items-center justify-center">
          <Droplet className="w-5 h-5 text-cyan-400" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">Hidratação</h3>
          <p className="text-xs text-zinc-500 dark:text-[#8A8F98]">Últimos {periodLabel}</p>
        </div>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        {/* Average daily */}
        <div className="p-3 rounded-xl bg-surface-skeleton/50 space-y-2">
          <div className="flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-[11px] text-zinc-400 font-medium">Média diária</span>
          </div>
          <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">
            {avgLiters}L
            <span className="text-xs text-zinc-500 font-normal ml-1">/ {goalLiters}L</span>
          </p>
          <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                avgPercentage >= 100
                  ? "bg-gradient-to-r from-blue-500 to-cyan-400"
                  : "bg-cyan-500/70"
              )}
              style={{ width: `${avgPercentage}%` }}
            />
          </div>
        </div>

        {/* Days goal reached */}
        <div className="p-3 rounded-xl bg-surface-skeleton/50 space-y-2">
          <div className="flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-blue-400" />
            <span className="text-[11px] text-zinc-400 font-medium">Meta batida</span>
          </div>
          <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">
            {data.daysGoalReached}
            <span className="text-xs text-zinc-500 font-normal ml-1">/ {data.periodDays} dias</span>
          </p>
          <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                goalDaysPercentage >= 80
                  ? "bg-gradient-to-r from-blue-500 to-cyan-400"
                  : goalDaysPercentage >= 50
                    ? "bg-blue-500/70"
                    : "bg-zinc-600"
              )}
              style={{ width: `${goalDaysPercentage}%` }}
            />
          </div>
        </div>

        {/* Total */}
        <div className="p-3 rounded-xl bg-surface-skeleton/50 space-y-1">
          <div className="flex items-center gap-1.5">
            <Droplets className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-[11px] text-zinc-400 font-medium">Total</span>
          </div>
          <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{totalLiters}L</p>
        </div>

        {/* Best day */}
        <div className="p-3 rounded-xl bg-surface-skeleton/50 space-y-1">
          <div className="flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-[11px] text-zinc-400 font-medium">Melhor dia</span>
          </div>
          {data.bestDay ? (
            <>
              <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">
                {(data.bestDay.milliliters / 1000).toFixed(1)}L
              </p>
              <p className="text-[10px] text-zinc-500">{formatDateShort(data.bestDay.date)}</p>
            </>
          ) : (
            <p className="text-sm text-zinc-600">—</p>
          )}
        </div>
      </div>

      {/* Mini bar chart */}
      <div className="mb-4">
        <p className="text-[11px] text-zinc-500 font-medium mb-2">Consumo diário</p>
        <div className="relative">
          {/* Goal line */}
          <div
            className="absolute left-0 right-0 border-t border-dashed border-cyan-500/30 z-10"
            style={{ bottom: `${(data.goalMl / maxMl) * 100}%` }}
          >
            <span className="absolute -top-3 right-0 text-[9px] text-cyan-500/60 font-medium">
              meta
            </span>
          </div>

          {/* Bars */}
          <div className={cn(
            "flex items-end gap-px",
            period === "week" ? "gap-1.5" : "gap-[2px]"
          )} style={{ height: "80px" }}>
            {chartDays.map((day) => {
              const heightPct = maxMl > 0 ? (day.ml / maxMl) * 100 : 0;
              return (
                <div
                  key={day.date}
                  className="flex-1 flex flex-col items-center group relative"
                  style={{ height: "100%" }}
                >
                  <div className="flex-1 w-full flex items-end">
                    <div
                      className={cn(
                        "w-full rounded-t-sm transition-all duration-300 min-h-[2px]",
                        day.ml === 0
                          ? "bg-zinc-800/60"
                          : day.goalReached
                            ? "bg-gradient-to-t from-blue-500 to-cyan-400"
                            : "bg-cyan-500/40"
                      )}
                      style={{ height: `${Math.max(heightPct, 2)}%` }}
                    />
                  </div>
                  {/* Tooltip on hover */}
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 hidden group-hover:block z-20">
                    <div className="bg-zinc-900 border border-zinc-700 rounded-md px-2 py-1 text-[10px] text-zinc-300 whitespace-nowrap shadow-lg">
                      {(day.ml / 1000).toFixed(1)}L — {formatDateShort(day.date)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Date labels (only for week view) */}
          {period === "week" && (
            <div className="flex gap-1.5 mt-1">
              {chartDays.map((day) => (
                <div key={day.date} className="flex-1 text-center">
                  <span className="text-[9px] text-zinc-600">{formatDateDay(day.date)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Health warnings */}
      {warnings.length > 0 && (
        <div className="mb-3 space-y-2">
          {warnings.map((warning, i) => (
            <div key={i} className={cn(
              "flex items-start gap-2 p-3 rounded-lg border",
              isCriticallyLow && i === 0
                ? "bg-red-500/10 border-red-500/20"
                : "bg-amber-500/10 border-amber-500/20"
            )}>
              <AlertTriangle className={cn(
                "w-3.5 h-3.5 flex-shrink-0 mt-0.5",
                isCriticallyLow && i === 0 ? "text-red-400" : "text-amber-400"
              )} />
              <p className={cn(
                "text-xs",
                isCriticallyLow && i === 0 ? "text-red-400/90" : "text-amber-400/90"
              )}>
                {warning}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Insight */}
      <div className="p-3 rounded-lg bg-cyan-900/15 border border-cyan-800/30">
        <p className="text-xs text-cyan-400/90">{insight}</p>
      </div>
    </Card>
  );
}
