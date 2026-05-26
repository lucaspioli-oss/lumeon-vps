"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Plus,
  Landmark,
  Wallet,
  Eye,
  EyeOff,
} from "lucide-react";
import { FinanceMiniChart } from "./finance-mini-chart";
import { useCountUp } from "@/hooks/use-count-up";
import type { FinanceSummary, CategoryBreakdown } from "@/types";

interface FinanceQuickCardProps {
  onAddTransaction: () => void;
  refreshKey?: number;
  onCategoryClick?: (name: string, emoji: string, color: string) => void;
  onNavigate?: () => void;
}

export function FinanceQuickCard({ onAddTransaction, refreshKey, onCategoryClick, onNavigate }: FinanceQuickCardProps) {
  const t = useTranslations("finance");
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [chartData, setChartData] = useState<number[]>([]);
  const [categories, setCategories] = useState<CategoryBreakdown[]>([]);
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
  const animBank = useCountUp(summary?.bankBalance ?? 0);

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
      const chartResData = await chartRes.json();

      setSummary(summaryData);

      const balances = (chartResData.chartData || [])
        .slice(-7)
        .map((d: { balance: number }) => d.balance);
      setChartData(balances);

      setCategories((chartResData.categoryBreakdown || []).slice(0, 3));
    } catch (error) {
      console.error("Error loading finance data:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-surface-skeleton rounded w-32" />
          <div className="h-9 bg-surface-skeleton rounded w-40" />
          <div className="h-[50px] bg-surface-skeleton rounded" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-14 bg-surface-skeleton rounded" />
            <div className="h-14 bg-surface-skeleton rounded" />
          </div>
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

  const formatCompact = (value: number) => {
    if (valuesHidden) return "R$ ••••";
    if (Math.abs(value) >= 1000) {
      return new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(value);
    }
    return formatCurrency(value);
  };

  const currentBalance = summary?.currentBalance ?? 0;
  const totalIncome = summary?.totalIncome ?? 0;
  const totalExpense = summary?.totalExpense ?? 0;
  const todayExpense = summary?.todayExpense ?? 0;
  const bankBalance = summary?.bankBalance ?? 0;
  const total = totalIncome + totalExpense;
  const incomeRatio = total > 0 ? (totalIncome / total) * 100 : 50;

  const balanceColor = currentBalance >= 0 ? "text-green-400" : "text-red-400";

  return (
    <Card className="p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={onNavigate}
          className="flex items-center gap-3 hover:opacity-80 transition-opacity"
        >
          <div className="w-9 h-9 rounded-lg bg-green-900/30 flex items-center justify-center">
            <Wallet className="w-[18px] h-[18px] text-green-400" />
          </div>
          <div className="text-left">
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{t("title")}</h3>
            <p className="text-[11px] text-zinc-500">{t("quickCard.subtitle")}</p>
          </div>
        </button>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              const next = !valuesHidden;
              setValuesHidden(next);
              localStorage.setItem("lumeon-finance-hidden", String(next));
              window.dispatchEvent(new Event("storage"));
            }}
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
            title={valuesHidden ? t("showValues") : t("hideValues")}
          >
            {valuesHidden
              ? <EyeOff className="w-4 h-4 text-zinc-500" />
              : <Eye className="w-4 h-4 text-zinc-400" />
            }
          </button>
          <button
            onClick={onAddTransaction}
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
            title={t("quickCard.addTransaction")}
          >
            <Plus className="w-4.5 h-4.5 text-zinc-400" />
          </button>
        </div>
      </div>

      {/* Hero: Saldo Atual */}
      <div className="mb-1">
        <p className="text-[11px] text-zinc-500 uppercase tracking-wider mb-0.5">{t("quickCard.currentBalance")}</p>
        <p className={`text-2xl font-bold tracking-tight ${balanceColor}`}>
          {formatCurrency(animBalance)}
        </p>
      </div>

      {/* Mini Chart */}
      {chartData.length > 1 && (
        <div className="mb-4 -mx-1">
          <FinanceMiniChart
            data={chartData}
            labels={{
              start: t("quickCard.daysAgo", { count: chartData.length }),
              end: t("quickCard.today"),
            }}
          />
        </div>
      )}

      {/* Income vs Expense */}
      <div className="space-y-2.5 mb-4">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-green-400" />
            <span className="text-zinc-400">{t("quickCard.income")}</span>
          </div>
          <span className="font-semibold text-green-400">{formatCompact(animIncome)}</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <TrendingDown className="w-3.5 h-3.5 text-red-400" />
            <span className="text-zinc-400">{t("quickCard.expense")}</span>
          </div>
          <span className="font-semibold text-red-400">{formatCompact(animExpense)}</span>
        </div>
        {/* Ratio bar */}
        {total > 0 && (
          <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex">
            <div
              className="h-full bg-green-500 rounded-l-full transition-all duration-500"
              style={{ width: `${incomeRatio}%` }}
            />
            <div
              className="h-full bg-red-500 rounded-r-full transition-all duration-500"
              style={{ width: `${100 - incomeRatio}%` }}
            />
          </div>
        )}
      </div>

      {/* Top Categories */}
      {categories.length > 0 && (
        <div className="mb-4">
          <p className="text-[11px] text-zinc-500 uppercase tracking-wider mb-2">{t("quickCard.topExpenses")}</p>
          <div className="space-y-1.5">
            {categories.map((cat) => (
              <button
                key={cat.name}
                onClick={() => onCategoryClick?.(cat.name, cat.emoji, cat.color)}
                className="flex items-center justify-between w-full hover:bg-zinc-800/50 rounded-lg px-1 py-0.5 -mx-1 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm flex-shrink-0">{cat.emoji}</span>
                  <span className="text-xs text-zinc-600 dark:text-zinc-300 truncate">{cat.name}</span>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs font-medium text-zinc-800 dark:text-zinc-100">{formatCompact(cat.amount)}</span>
                  <span className="text-[10px] text-zinc-500 w-8 text-right">{(cat.percentage ?? 0).toFixed(0)}%</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Footer stats */}
      <div className="pt-3 border-t border-zinc-800 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500">{t("quickCard.spentToday")}</span>
          <span className={`text-xs font-semibold ${todayExpense > 0 ? "text-red-400" : "text-zinc-400"}`}>
            {formatCurrency(animToday)}
          </span>
        </div>
        {bankBalance !== 0 && (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Landmark className="w-3 h-3 text-zinc-500" />
              <span className="text-xs text-zinc-500">{t("quickCard.bankBalance")}</span>
            </div>
            <span className={`text-xs font-semibold ${bankBalance >= 0 ? "text-blue-400" : "text-orange-400"}`}>
              {formatCompact(animBank)}
            </span>
          </div>
        )}
      </div>
    </Card>
  );
}
