"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Clock,
  Landmark,
} from "lucide-react";
import { useCountUp } from "@/hooks/use-count-up";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";

interface PluggyFinanceSummary {
  hasData: boolean;
  bankBalance: number;
  totalIncome: number;
  totalExpense: number;
  todayExpense: number;
  accountsCount: number;
  lastSyncAt: string | null;
}

interface PluggyFinanceSummaryCardProps {
  refreshKey?: number;
  valuesHidden?: boolean;
  initialData?: PluggyFinanceSummary | null;
}

export function PluggyFinanceSummaryCard({ refreshKey, valuesHidden, initialData }: PluggyFinanceSummaryCardProps) {
  const t = useTranslations("finance");
  const intlLocale = useIntlLocale();
  const [data, setData] = useState<PluggyFinanceSummary | null>(initialData ?? null);
  const [loading, setLoading] = useState(!initialData);

  // Counter animations
  const animBankBalance = useCountUp(data?.bankBalance ?? 0);
  const animIncome = useCountUp(data?.totalIncome ?? 0);
  const animExpense = useCountUp(data?.totalExpense ?? 0);
  const animToday = useCountUp(data?.todayExpense ?? 0);

  // Sync initialData from parent
  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setLoading(false);
    }
  }, [initialData]);

  useEffect(() => {
    if (initialData) return; // Skip if parent provided data
    const load = async () => {
      try {
        const res = await fetch("/api/pluggy/finance-summary");
        const json = await res.json();
        setData(json);
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [refreshKey, initialData]);

  const formatCurrency = (v: number) =>
    valuesHidden ? "R$ ••••" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  const formatSyncTime = (dateStr: string | null) => {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    return d.toLocaleDateString(intlLocale, {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-zinc-100 dark:bg-zinc-800 rounded w-40" />
          <div className="h-10 bg-zinc-100 dark:bg-zinc-800 rounded w-48" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-16 bg-zinc-100 dark:bg-zinc-800 rounded" />
            <div className="h-16 bg-zinc-100 dark:bg-zinc-800 rounded" />
          </div>
        </div>
      </Card>
    );
  }

  if (!data || !data.hasData) return null;

  return (
    <Card className="p-5 border border-primary-900/50">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Landmark className="w-5 h-5 text-primary-500" />
          <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("pluggySummary.title")}</h3>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-zinc-500">
          <Clock className="w-3 h-3" />
          <span>{formatSyncTime(data.lastSyncAt)}</span>
        </div>
      </div>

      {/* Bank Balance */}
      <div className="mb-4">
        <p className="text-xs text-zinc-400 mb-1">{t("pluggySummary.balanceInAccount")}</p>
        <p
          className={`text-3xl font-bold ${
            data.bankBalance >= 0 ? "text-green-400" : "text-red-400"
          }`}
        >
          {formatCurrency(animBankBalance)}
        </p>
        <p className="text-xs text-zinc-500 mt-1">
          {t("pluggySummary.connectedAccounts", { count: data.accountsCount })}
        </p>
      </div>

      {/* Income vs Expense (from real bank data) */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-3 rounded-xl bg-green-900/20 border border-green-800/50">
          <div className="flex items-center gap-1.5 mb-1">
            <TrendingUp className="w-4 h-4 text-green-400" />
            <span className="text-xs text-green-400 font-medium">{t("pluggySummary.inflows")}</span>
          </div>
          <p className="text-lg font-bold text-green-400">
            {formatCurrency(animIncome)}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-red-900/20 border border-red-800/50">
          <div className="flex items-center gap-1.5 mb-1">
            <TrendingDown className="w-4 h-4 text-red-400" />
            <span className="text-xs text-red-400 font-medium">{t("pluggySummary.outflows")}</span>
          </div>
          <p className="text-lg font-bold text-red-400">
            {formatCurrency(animExpense)}
          </p>
        </div>
      </div>

      {/* Today Expense */}
      <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-800/50">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-primary-400" />
          <span className="text-sm text-zinc-600 dark:text-zinc-300">{t("pluggySummary.spentToday")}</span>
        </div>
        <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
          {formatCurrency(animToday)}
        </span>
      </div>
    </Card>
  );
}
