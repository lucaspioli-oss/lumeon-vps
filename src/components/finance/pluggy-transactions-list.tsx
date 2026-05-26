"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Receipt,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { translatePluggyCategory } from "@/lib/pluggy-categories";
import type { PluggyTransaction, PluggyAccount } from "@/types";

interface PluggyTransactionsListProps {
  refreshKey?: number;
  valuesHidden?: boolean;
  dateFrom?: string;
  dateTo?: string;
}

export function PluggyTransactionsList({ refreshKey, valuesHidden, dateFrom, dateTo }: PluggyTransactionsListProps) {
  const t = useTranslations("finance");
  const [transactions, setTransactions] = useState<PluggyTransaction[]>([]);
  const [accounts, setAccounts] = useState<(PluggyAccount & { pluggyItem: { id: string; connectorName: string | null; status: string } })[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filterAccount, setFilterAccount] = useState("");
  const [filterType, setFilterType] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  const loadAccounts = useCallback(async () => {
    try {
      const res = await fetch("/api/pluggy/accounts");
      const data = await res.json();
      setAccounts(data.accounts || []);
    } catch {
      // silent
    }
  }, []);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "10" });
      if (filterAccount) params.set("accountId", filterAccount);
      if (filterType) params.set("type", filterType);
      if (dateFrom) params.set("from", dateFrom);
      if (dateTo) params.set("to", dateTo);

      const res = await fetch(`/api/pluggy/transactions?${params}`);
      const data = await res.json();
      setTransactions(data.transactions || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [page, filterAccount, filterType, dateFrom, dateTo]);

  // Reset page when date range changes
  useEffect(() => {
    setPage(1);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts, refreshKey]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions, refreshKey]);

  // Resolve a Pluggy category label to the active locale, keyed by the stable
  // raw Pluggy key. Falls back to the PT data label when no translation exists.
  const categoryLabel = (rawCategory: string | null | undefined) => {
    const fallback = translatePluggyCategory(rawCategory).name;
    if (rawCategory && t.has(`categories.pluggy.${rawCategory}`)) {
      return t(`categories.pluggy.${rawCategory}`);
    }
    if (!rawCategory && t.has("categories.uncategorized")) {
      return t("categories.uncategorized");
    }
    return fallback;
  };

  const formatCurrency = (value: number) =>
    valuesHidden ? "R$ ••••" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

  const formatDate = (dateStr: string) => {
    const [year, month, day] = dateStr.split("-");
    return `${day}/${month}`;
  };

  if (loading && transactions.length === 0) {
    return (
      <Card className="p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-zinc-200 dark:bg-zinc-800 rounded w-48" />
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 bg-zinc-200 dark:bg-zinc-800 rounded" />
          ))}
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Receipt className="w-5 h-5 text-primary-500" />
          <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">
            {t("pluggyTransactions.title")}
          </h3>
          {total > 0 && (
            <span className="text-xs text-zinc-500">({total})</span>
          )}
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={cn(
            "p-2 rounded-lg transition-colors",
            showFilters ? "bg-primary-900/30 text-primary-400" : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400"
          )}
        >
          <Filter className="w-4 h-4" />
        </button>
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="flex flex-wrap gap-2 mb-4 p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800/50">
          <select
            value={filterAccount}
            onChange={(e) => { setFilterAccount(e.target.value); setPage(1); }}
            className="flex-1 min-w-[140px] px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-surface-card border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-primary-500"
          >
            <option value="">{t("pluggyTransactions.allAccounts")}</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.pluggyItem.connectorName} — {acc.name}
              </option>
            ))}
          </select>
          <select
            value={filterType}
            onChange={(e) => { setFilterType(e.target.value); setPage(1); }}
            className="px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-surface-card border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-primary-500"
          >
            <option value="">{t("pluggyTransactions.allMovements")}</option>
            <option value="DEBIT">{t("pluggyTransactions.outflows")}</option>
            <option value="CREDIT">{t("pluggyTransactions.inflows")}</option>
          </select>
        </div>
      )}

      {/* Transaction List */}
      {transactions.length === 0 ? (
        <div className="text-center py-8">
          <Receipt className="w-10 h-10 text-zinc-700 mx-auto mb-2" />
          <p className="text-sm text-zinc-500">{t("pluggyTransactions.empty")}</p>
          <p className="text-xs text-zinc-600 mt-1">
            {t("pluggyTransactions.emptyHint")}
          </p>
        </div>
      ) : (
        <div className="space-y-1">
          {transactions.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/50 transition-colors"
            >
              {/* Category emoji */}
              <div
                className={cn(
                  "flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-base",
                  tx.type === "CREDIT"
                    ? "bg-green-900/30"
                    : "bg-red-900/30"
                )}
              >
                {tx.aiEmoji || translatePluggyCategory(tx.category).emoji}
              </div>

              {/* Description */}
              <div className="flex-1 min-w-0">
                <p className="text-sm text-zinc-700 dark:text-zinc-200 truncate">
                  {tx.aiMerchant || tx.description}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-zinc-500">{formatDate(tx.date)}</span>
                  <span className="text-xs text-zinc-600">·</span>
                  <span className="text-xs text-zinc-400 truncate">
                    {tx.aiCategory || categoryLabel(tx.category)}
                  </span>
                  {tx.status === "PENDING" && (
                    <Badge variant="warning">{t("pluggyTransactions.pending")}</Badge>
                  )}
                </div>
              </div>

              {/* Amount */}
              <p
                className={cn(
                  "text-sm font-semibold whitespace-nowrap",
                  tx.type === "CREDIT" ? "text-green-400" : "text-red-400"
                )}
              >
                {tx.type === "CREDIT" ? "+" : "-"}{formatCurrency(Math.abs(tx.amount))}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-zinc-200 dark:border-zinc-800">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-30 text-zinc-400"
          >
            <ChevronLeft className="w-4 h-4" />
            {t("pluggyTransactions.prev")}
          </button>
          <span className="text-xs text-zinc-500">
            {t("pluggyTransactions.pageOf", { page, totalPages })}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-30 text-zinc-400"
          >
            {t("pluggyTransactions.next")}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </Card>
  );
}
