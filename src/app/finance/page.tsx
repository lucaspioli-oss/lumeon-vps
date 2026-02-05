"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/layout";
import { Card, Button } from "@/components/ui";
import { TransactionForm } from "@/components/finance";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  PieChart,
  Calendar,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { UserStats } from "@/types";

interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  balance: number;
  todayExpense: number;
}

interface ChartDataPoint {
  date: string;
  income: number;
  expense: number;
  balance: number;
}

interface CategoryData {
  name: string;
  emoji: string;
  amount: number;
  color: string;
  percentage: number;
}

export default function FinancePage() {
  const [stats, setStats] = useState<UserStats | null>(null);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
  const [categoryData, setCategoryData] = useState<CategoryData[]>([]);
  const [period, setPeriod] = useState<"day" | "week" | "month" | "year">("week");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      const [statsRes, summaryRes, chartRes] = await Promise.all([
        fetch("/api/stats"),
        fetch("/api/finance/summary"),
        fetch(`/api/finance/chart-data?period=${period}`),
      ]);

      const [statsData, summaryData, chartResData] = await Promise.all([
        statsRes.json(),
        summaryRes.json(),
        chartRes.json(),
      ]);

      setStats(statsData);
      setSummary(summaryData);
      setChartData(chartResData.chartData || []);
      setCategoryData(chartResData.categoryBreakdown || []);
    } catch (error) {
      console.error("Error loading finance data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [period]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const maxBalance = Math.max(...chartData.map((d) => Math.abs(d.balance)), 100);
  const maxAmount = Math.max(...chartData.map((d) => Math.max(d.income, d.expense)), 100);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <>
      <Header stats={stats} />
      <TransactionForm
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSuccess={() => loadData()}
        onRefresh={() => loadData()}
      />

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-6 mb-20">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">Finanças</h1>
            <p className="text-sm text-zinc-500">
              {format(new Date(), "MMMM yyyy", { locale: ptBR })}
            </p>
          </div>
          <Button onClick={() => setIsFormOpen(true)} className="gap-2">
            <Plus className="w-4 h-4" />
            Nova Transação
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-4 border-l-4 border-l-green-500">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-zinc-600 dark:text-zinc-400">Receitas</span>
              <ArrowUpRight className="w-5 h-5 text-green-500" />
            </div>
            <p className="text-2xl font-bold text-green-600 dark:text-green-400">
              {formatCurrency(summary?.totalIncome || 0)}
            </p>
          </Card>

          <Card className="p-4 border-l-4 border-l-red-500">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-zinc-600 dark:text-zinc-400">Despesas</span>
              <ArrowDownRight className="w-5 h-5 text-red-500" />
            </div>
            <p className="text-2xl font-bold text-red-600 dark:text-red-400">
              {formatCurrency(summary?.totalExpense || 0)}
            </p>
          </Card>

          <Card
            className={`p-4 border-l-4 ${
              (summary?.balance || 0) >= 0
                ? "border-l-primary-500"
                : "border-l-orange-500"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-zinc-600 dark:text-zinc-400">Saldo</span>
              <DollarSign
                className={`w-5 h-5 ${
                  (summary?.balance || 0) >= 0 ? "text-primary-500" : "text-orange-500"
                }`}
              />
            </div>
            <p
              className={`text-2xl font-bold ${
                (summary?.balance || 0) >= 0
                  ? "text-primary-600 dark:text-primary-400"
                  : "text-orange-600 dark:text-orange-400"
              }`}
            >
              {formatCurrency(summary?.balance || 0)}
            </p>
          </Card>
        </div>

        {/* Period Selector */}
        <div className="flex gap-2">
          {[
            { value: "day", label: "7 Dias" },
            { value: "week", label: "30 Dias" },
            { value: "month", label: "6 Meses" },
            { value: "year", label: "12 Meses" },
          ].map((p) => (
            <Button
              key={p.value}
              variant={period === p.value ? "default" : "outline"}
              size="sm"
              onClick={() => setPeriod(p.value as typeof period)}
            >
              {p.label}
            </Button>
          ))}
        </div>

        {/* Balance Chart */}
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-5 h-5 text-primary-500" />
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Evolução do Saldo
            </h2>
          </div>

          {chartData.length === 0 ? (
            <div className="py-12 text-center text-zinc-500">
              Nenhuma transação registrada neste período
            </div>
          ) : (
            <div className="space-y-3">
              {chartData.map((point, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-zinc-400">
                      {format(new Date(point.date + "T00:00:00"), "dd/MM", { locale: ptBR })}
                    </span>
                    <span
                      className={`font-semibold ${
                        point.balance >= 0
                          ? "text-green-600 dark:text-green-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {formatCurrency(point.balance)}
                    </span>
                  </div>
                  <div className="relative h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`absolute inset-y-0 left-0 rounded-full ${
                        point.balance >= 0 ? "bg-green-500" : "bg-red-500"
                      }`}
                      style={{
                        width: `${Math.min((Math.abs(point.balance) / maxBalance) * 100, 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Income vs Expense Chart */}
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <TrendingDown className="w-5 h-5 text-orange-500" />
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Receitas vs Despesas
            </h2>
          </div>

          {chartData.length === 0 ? (
            <div className="py-12 text-center text-zinc-500">
              Nenhuma transação registrada neste período
            </div>
          ) : (
            <div className="space-y-3">
              {chartData.map((point, idx) => (
                <div key={idx} className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    <span>
                      {format(new Date(point.date + "T00:00:00"), "dd/MM", { locale: ptBR })}
                    </span>
                    <div className="flex gap-3">
                      <span className="text-green-600 dark:text-green-400">
                        +{formatCurrency(point.income)}
                      </span>
                      <span className="text-red-600 dark:text-red-400">
                        -{formatCurrency(point.expense)}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1 h-6">
                    <div
                      className="bg-green-500 rounded"
                      style={{
                        width: `${(point.income / maxAmount) * 100}%`,
                      }}
                    />
                    <div
                      className="bg-red-500 rounded"
                      style={{
                        width: `${(point.expense / maxAmount) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Category Breakdown */}
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <PieChart className="w-5 h-5 text-purple-500" />
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Despesas por Categoria
            </h2>
          </div>

          {categoryData.length === 0 ? (
            <div className="py-12 text-center text-zinc-500">
              Nenhuma despesa registrada neste período
            </div>
          ) : (
            <div className="space-y-3">
              {categoryData.map((category, idx) => {
                const colorClasses: Record<string, string> = {
                  red: "bg-red-500",
                  orange: "bg-orange-500",
                  yellow: "bg-yellow-500",
                  green: "bg-green-500",
                  blue: "bg-blue-500",
                  purple: "bg-purple-500",
                  pink: "bg-pink-500",
                };
                const bgColor = colorClasses[category.color] || "bg-primary-500";

                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{category.emoji}</span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {category.name}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {formatCurrency(category.amount)}
                        </p>
                        <p className="text-xs text-zinc-500">{category.percentage.toFixed(1)}%</p>
                      </div>
                    </div>
                    <div className="relative h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={`absolute inset-y-0 left-0 rounded-full ${bgColor}`}
                        style={{ width: `${category.percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Insights */}
        <Card className="p-6 bg-primary-50 dark:bg-primary-950/20 border-primary-200 dark:border-primary-800">
          <div className="flex items-start gap-3">
            <Calendar className="w-5 h-5 text-primary-600 dark:text-primary-400 mt-0.5" />
            <div>
              <h3 className="font-semibold text-primary-900 dark:text-primary-100 mb-1">
                Insights do Período
              </h3>
              <ul className="space-y-1 text-sm text-primary-700 dark:text-primary-300">
                <li>
                  Gasto hoje: <strong>{formatCurrency(summary?.todayExpense || 0)}</strong>
                </li>
                {categoryData.length > 0 && (
                  <li>
                    Maior categoria: <strong>{categoryData[0].emoji} {categoryData[0].name}</strong> (
                    {formatCurrency(categoryData[0].amount)})
                  </li>
                )}
                {summary && summary.balance >= 0 && (
                  <li className="text-green-600 dark:text-green-400">
                    Você está com saldo positivo! Continue assim! 🎉
                  </li>
                )}
                {summary && summary.balance < 0 && (
                  <li className="text-orange-600 dark:text-orange-400">
                    Atenção! Suas despesas estão maiores que receitas.
                  </li>
                )}
              </ul>
            </div>
          </div>
        </Card>
      </main>
    </>
  );
}
