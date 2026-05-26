"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { DollarSign, TrendingUp, TrendingDown, Plus, AlertCircle } from "lucide-react";
import { FinanceMiniChart } from "./finance-mini-chart";
import { useCountUp } from "@/hooks/use-count-up";
import type { FinanceSummary } from "@/types";

interface FinanceDashboardCardProps {
  onAddTransaction: () => void;
  refreshKey?: number;
}

export function FinanceDashboardCard({ onAddTransaction, refreshKey }: FinanceDashboardCardProps) {
  const t = useTranslations("finance");
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [chartData, setChartData] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [valuesHidden, setValuesHidden] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem("lumeon-finance-hidden");
    if (stored === "false") setValuesHidden(false);
    const onStorage = () => {
      setValuesHidden(localStorage.getItem("lumeon-finance-hidden") !== "false");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Counter animations
  const animBalance = useCountUp(summary?.currentBalance ?? 0);
  const animIncome = useCountUp(summary?.totalIncome ?? 0);
  const animExpense = useCountUp(summary?.totalExpense ?? 0);
  const animToday = useCountUp(summary?.todayExpense ?? 0);

  useEffect(() => {
    loadData();
  }, [refreshKey]);

  const loadData = async () => {
    try {
      const [summaryRes, chartRes] = await Promise.all([
        fetch("/api/finance/summary"),
        fetch("/api/finance/chart-data"),
      ]);

      const summaryData = await summaryRes.json();
      const chartDataRes = await chartRes.json();

      setSummary(summaryData);
      // Extract last 7 days balance from chart data
      const balances = (chartDataRes.chartData || [])
        .slice(-7)
        .map((d: any) => d.balance);
      setChartData(balances);
    } catch (error) {
      console.error("Error loading finance data:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-zinc-200 dark:bg-zinc-700 rounded w-40" />
          <div className="h-16 bg-zinc-200 dark:bg-zinc-700 rounded" />
          <div className="h-8 bg-zinc-200 dark:bg-zinc-700 rounded w-32" />
        </div>
      </Card>
    );
  }

  const formatCurrency = (value: number) => {
    if (valuesHidden) return "R$ ••••";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const balance = summary?.currentBalance ?? 0;
  const balanceColor = balance >= 0
    ? "text-green-400"
    : "text-red-400";

  const todayExpense = summary?.todayExpense ?? 0;
  const yesterdayExpense = chartData[chartData.length - 2] || 0;
  const expenseDiff = todayExpense - Math.abs(yesterdayExpense);
  const expensePercent = yesterdayExpense !== 0
    ? ((expenseDiff / Math.abs(yesterdayExpense)) * 100).toFixed(1)
    : "0";

  const insight = expenseDiff > 0
    ? t("dashboardCard.spentMorePct", { percent: expensePercent })
    : expenseDiff < 0
    ? t("dashboardCard.spentLessPct", { percent: Math.abs(parseFloat(expensePercent)) })
    : t("dashboardCard.sameAsYesterday");

  return (
    <Card className="p-6">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <DollarSign className="w-6 h-6 text-green-500" />
            <div>
              <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("title")}</h3>
              <p className="text-xs text-zinc-400">{t("dashboardCard.subtitle")}</p>
            </div>
          </div>
          <button
            onClick={onAddTransaction}
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
          >
            <Plus className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Balance */}
        <div>
          <p className="text-sm text-zinc-400 mb-1">{t("dashboardCard.monthBalance")}</p>
          <p className={`text-3xl font-bold ${balanceColor}`}>
            {formatCurrency(animBalance)}
          </p>
        </div>

        {/* Mini Chart */}
        {chartData.length > 0 && (
          <div className="bg-zinc-800/50 rounded-lg p-3">
            <p className="text-xs text-zinc-400 mb-2">{t("dashboardCard.last7Days")}</p>
            <FinanceMiniChart data={chartData} />
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <TrendingUp className="w-3 h-3 text-green-500" />
              <p className="text-xs text-zinc-400">{t("dashboardCard.income")}</p>
            </div>
            <p className="text-lg font-semibold text-green-400">
              {formatCurrency(animIncome)}
            </p>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <TrendingDown className="w-3 h-3 text-red-500" />
              <p className="text-xs text-zinc-400">{t("dashboardCard.expense")}</p>
            </div>
            <p className="text-lg font-semibold text-red-400">
              {formatCurrency(animExpense)}
            </p>
          </div>
        </div>

        {/* Insight */}
        <div className="flex items-start gap-2 p-3 bg-zinc-800/50 rounded-lg">
          <AlertCircle className="w-4 h-4 text-primary-400 flex-shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs text-zinc-400 mb-1">{t("dashboardCard.spentToday")}</p>
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">{formatCurrency(animToday)}</p>
            <p className="text-xs text-zinc-500 mt-1">{insight}</p>
          </div>
        </div>
      </div>
    </Card>
  );
}
