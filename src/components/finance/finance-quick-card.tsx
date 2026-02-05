"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui";
import { DollarSign, TrendingUp, TrendingDown, Plus } from "lucide-react";
import type { FinanceSummary } from "@/types";

interface FinanceQuickCardProps {
  onAddTransaction: () => void;
  refreshKey?: number;
}

export function FinanceQuickCard({ onAddTransaction, refreshKey }: FinanceQuickCardProps) {
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSummary();
  }, [refreshKey]);

  const loadSummary = async () => {
    try {
      const res = await fetch("/api/finance/summary");
      const data = await res.json();
      setSummary(data);
    } catch (error) {
      console.error("Error loading finance summary:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-4">
        <div className="animate-pulse">
          <div className="h-5 bg-zinc-200 dark:bg-zinc-700 rounded w-32 mb-3" />
          <div className="h-8 bg-zinc-200 dark:bg-zinc-700 rounded w-24" />
        </div>
      </Card>
    );
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const balance = summary?.balance ?? 0;
  const balanceColor = balance >= 0 
    ? "text-green-600 dark:text-green-400" 
    : "text-red-600 dark:text-red-400";

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <DollarSign className="w-5 h-5 text-primary-600 dark:text-primary-400" />
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">Finanças</h3>
        </div>
        <button
          onClick={onAddTransaction}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <Plus className="w-4 h-4 text-zinc-600 dark:text-zinc-400" />
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm text-zinc-600 dark:text-zinc-400">Saldo do mês</span>
          <span className={"text-lg font-bold " + balanceColor}>
            {formatCurrency(balance)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-green-600" />
            <div>
              <p className="text-xs text-zinc-500">Receitas</p>
              <p className="text-sm font-semibold text-green-600">
                {formatCurrency(summary?.totalIncome ?? 0)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-red-600" />
            <div>
              <p className="text-xs text-zinc-500">Despesas</p>
              <p className="text-sm font-semibold text-red-600">
                {formatCurrency(summary?.totalExpense ?? 0)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-700">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-500">Gasto hoje</span>
            <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {formatCurrency(summary?.todayExpense ?? 0)}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
