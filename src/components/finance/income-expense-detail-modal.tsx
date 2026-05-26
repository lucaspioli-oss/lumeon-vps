"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import {
  X,
  Landmark,
  Receipt,
  ArrowUpRight,
  ArrowDownRight,
  Scale,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TransactionEditModal } from "@/components/finance/transaction-edit-modal";

interface DetailTransaction {
  id: string;
  source: "manual" | "pluggy";
  type: "income" | "expense";
  amount: number;
  date: string;
  description: string;
  categoryName: string;
  categoryEmoji: string;
  bankName?: string;
  isLoan?: boolean;
}

interface EditingTx {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  date: string;
  note: string | null;
}

interface IncomeExpenseDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  filterType: "income" | "expense" | "result";
  period: string;
  month: string;
  startDate?: string;
  endDate?: string;
  valuesHidden?: boolean;
}

const formatCurrency = (v: number, hidden?: boolean) => {
  if (hidden) return "R$ ••••";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
};

const formatDate = (d: string) => {
  const parts = d.split("-");
  return `${parts[2]}/${parts[1]}`;
};

export function IncomeExpenseDetailModal({
  isOpen,
  onClose,
  filterType,
  period,
  month,
  startDate,
  endDate,
  valuesHidden,
}: IncomeExpenseDetailModalProps) {
  const tr = useTranslations("finance");
  const [transactions, setTransactions] = useState<DetailTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditingTx | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // Build params matching summary endpoint logic:
      // only pass month for "thismonth", startDate/endDate for "custom"
      const buildParams = (type: string) => {
        const p = new URLSearchParams({ type, period });
        if (period === "thismonth") p.set("month", month);
        if (period === "custom" && startDate) p.set("startDate", startDate);
        if (period === "custom" && endDate) p.set("endDate", endDate);
        return p;
      };

      if (filterType === "result") {
        const [incRes, expRes] = await Promise.all([
          fetch(`/api/finance/type-transactions?${buildParams("income")}`),
          fetch(`/api/finance/type-transactions?${buildParams("expense")}`),
        ]);
        const [incData, expData] = await Promise.all([incRes.json(), expRes.json()]);
        const all = [
          ...(incData.transactions || []),
          ...(expData.transactions || []),
        ].sort((a: DetailTransaction, b: DetailTransaction) => b.date.localeCompare(a.date));
        setTransactions(all);
      } else {
        const res = await fetch(`/api/finance/type-transactions?${buildParams(filterType)}`);
        const data = await res.json();
        setTransactions(data.transactions || []);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [filterType, period, month, startDate, endDate]);

  useEffect(() => {
    if (isOpen) loadData();
  }, [isOpen, loadData]);

  if (!isOpen) return null;

  const isResult = filterType === "result";
  const totalIncome = transactions.filter((t) => t.type === "income").reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === "expense").reduce((sum, t) => sum + t.amount, 0);
  const total = isResult ? totalIncome - totalExpense : transactions.reduce((sum, t) => sum + t.amount, 0);
  const isIncome = filterType === "income";

  // Group by category
  const categoryTotals = new Map<string, { emoji: string; amount: number; count: number }>();
  for (const t of transactions) {
    const key = t.categoryName;
    const existing = categoryTotals.get(key) || { emoji: t.categoryEmoji, amount: 0, count: 0 };
    existing.amount += t.amount;
    existing.count++;
    categoryTotals.set(key, existing);
  }
  const sortedCategories = Array.from(categoryTotals.entries()).sort((a, b) => b[1].amount - a[1].amount);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-surface-card rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-zinc-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center",
              isResult ? (total >= 0 ? "bg-blue-900/30" : "bg-orange-900/30") :
              isIncome ? "bg-green-900/30" : "bg-red-900/30"
            )}>
              {isResult
                ? <Scale className={cn("w-5 h-5", total >= 0 ? "text-blue-400" : "text-orange-400")} />
                : isIncome
                ? <ArrowUpRight className="w-5 h-5 text-green-400" />
                : <ArrowDownRight className="w-5 h-5 text-red-400" />
              }
            </div>
            <div>
              <h2 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">
                {isResult ? tr("incomeExpenseDetail.difference") : isIncome ? tr("incomeExpenseDetail.totalIncome") : tr("incomeExpenseDetail.totalExpense")}
              </h2>
              <p className="text-xs text-zinc-500">
                {tr("incomeExpenseDetail.count", { count: transactions.length })}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Total / Result summary */}
        <div className="px-5 py-3 border-b border-zinc-800 flex-shrink-0">
          {isResult ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-400">{tr("incomeExpenseDetail.totalIncome")}</span>
                <span className="text-sm font-semibold text-green-400">{formatCurrency(totalIncome, valuesHidden)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-400">{tr("incomeExpenseDetail.totalExpense")}</span>
                <span className="text-sm font-semibold text-red-400">{formatCurrency(totalExpense, valuesHidden)}</span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-zinc-800/50">
                <span className="text-sm font-medium text-zinc-600 dark:text-zinc-300">{tr("incomeExpenseDetail.diffLabel")}</span>
                <span className={cn("text-lg font-bold", total >= 0 ? "text-blue-400" : "text-orange-400")}>
                  {total >= 0 ? "+" : ""}{formatCurrency(total, valuesHidden)}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-sm text-zinc-400">{tr("incomeExpenseDetail.totalPeriod")}</span>
              <span className={cn(
                "text-lg font-bold",
                isIncome ? "text-green-400" : "text-red-400"
              )}>
                {formatCurrency(total, valuesHidden)}
              </span>
            </div>
          )}
        </div>

        {/* Category summary */}
        {sortedCategories.length > 1 && (
          <div className="px-5 py-3 border-b border-zinc-800 flex-shrink-0 max-h-[140px] overflow-y-auto">
            <div className="flex flex-wrap gap-2">
              {sortedCategories.map(([name, data]) => (
                <div key={name} className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-zinc-800/50 text-xs">
                  <span>{data.emoji}</span>
                  <span className="text-zinc-400">{name}</span>
                  <span className={cn("font-semibold", isResult ? "text-zinc-700 dark:text-zinc-200" : isIncome ? "text-green-400" : "text-red-400")}>
                    {formatCurrency(data.amount, valuesHidden)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Transaction List */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 bg-zinc-800/50 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-center py-12">
              <Receipt className="w-10 h-10 text-zinc-700 mx-auto mb-2" />
              <p className="text-sm text-zinc-500">
                {isResult ? tr("incomeExpenseDetail.emptyTransaction") : isIncome ? tr("incomeExpenseDetail.emptyIncome") : tr("incomeExpenseDetail.emptyExpense")}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {transactions.map((t) => {
                const isManual = t.source === "manual";
                const RowTag = isManual ? "button" : "div";
                return (
                <RowTag
                  key={t.id}
                  type={isManual ? "button" : undefined}
                  onClick={
                    isManual
                      ? () =>
                          setEditing({
                            id: t.id,
                            type: t.type,
                            amount: t.amount,
                            date: t.date,
                            note: t.description || null,
                          })
                      : undefined
                  }
                  title={isManual ? tr("incomeExpenseDetail.clickToEdit") : tr("incomeExpenseDetail.bankImported")}
                  className={cn(
                    "flex w-full items-center gap-3 p-3 rounded-lg text-left transition-colors",
                    isManual
                      ? "cursor-pointer hover:bg-zinc-800/60"
                      : "cursor-default opacity-90",
                  )}
                >
                  {/* Source indicator */}
                  <div className="flex-shrink-0">
                    {t.source === "pluggy" ? (
                      <div className="w-8 h-8 rounded-lg bg-blue-900/30 flex items-center justify-center">
                        <Landmark className="w-4 h-4 text-blue-400" />
                      </div>
                    ) : (
                      <span className="text-lg w-8 text-center block">{t.categoryEmoji}</span>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm text-zinc-700 dark:text-zinc-200 truncate">
                        {t.description || t.categoryName}
                      </p>
                      {t.isLoan && (
                        <span className="px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider bg-amber-500/20 text-amber-400 rounded-full whitespace-nowrap flex-shrink-0">
                          {tr("incomeExpenseDetail.loan")}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[11px] text-zinc-500">{formatDate(t.date)}</span>
                      <span className="text-zinc-700">·</span>
                      <span className="text-[11px] text-zinc-500 truncate">{t.categoryName}</span>
                      {t.source === "pluggy" && t.bankName && (
                        <>
                          <span className="text-zinc-700">·</span>
                          <span className="text-[11px] text-blue-400/70 truncate">{t.bankName}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Amount */}
                  <span
                    className={cn(
                      "text-sm font-semibold whitespace-nowrap flex-shrink-0",
                      (isResult ? t.type === "income" : isIncome) ? "text-green-400" : "text-red-400"
                    )}
                  >
                    {(isResult ? t.type === "income" : isIncome) ? "+" : "-"}{formatCurrency(t.amount, valuesHidden)}
                  </span>
                </RowTag>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {editing && (
        <TransactionEditModal
          transaction={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            loadData();
          }}
          onDeleted={() => {
            setEditing(null);
            loadData();
          }}
        />
      )}
    </div>
  );
}
