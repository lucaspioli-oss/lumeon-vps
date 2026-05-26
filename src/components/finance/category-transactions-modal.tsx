"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import {
  X,
  ArrowRightLeft,
  Landmark,
  Receipt,
  ChevronDown,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface CategoryTransaction {
  id: string;
  source: "manual" | "pluggy";
  type: "income" | "expense" | "refund";
  amount: number;
  date: string;
  description: string;
  categoryName: string;
  categoryEmoji: string;
  categoryId?: string;
  transactionId?: string;
  bankName?: string;
  paymentMethod?: string;
}

interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

interface CategoryTransactionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefresh: () => void;
  categoryName: string;
  categoryEmoji: string;
  categoryColor: string;
  groupId?: string;
  month: string;
  period: string;
  startDate?: string;
  endDate?: string;
  txType?: "income" | "expense";
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const formatDate = (d: string) => {
  const parts = d.split("-");
  return `${parts[2]}/${parts[1]}`;
};

export function CategoryTransactionsModal({
  isOpen,
  onClose,
  onRefresh,
  categoryName,
  categoryEmoji,
  categoryColor,
  groupId,
  month,
  period,
  startDate,
  endDate,
  txType,
}: CategoryTransactionsModalProps) {
  const tt = useTranslations("finance");
  const tc = useTranslations("common");
  const [transactions, setTransactions] = useState<CategoryTransaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [changingId, setChangingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // Build params matching chart-data logic:
      // only pass month for "thismonth", startDate/endDate for "custom"
      const params = new URLSearchParams({ categoryName, period });
      if (period === "thismonth") params.set("month", month);
      if (period === "custom" && startDate) params.set("startDate", startDate);
      if (period === "custom" && endDate) params.set("endDate", endDate);
      if (groupId) params.set("groupId", groupId);
      if (txType) params.set("txType", txType);
      const [txRes, catRes] = await Promise.all([
        fetch(`/api/finance/category-transactions?${params}`),
        fetch("/api/categories"),
      ]);

      const txData = await txRes.json();
      const catData = await catRes.json();

      setTransactions(txData.transactions || []);
      setCategories(catData || []);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [categoryName, groupId, period, month, startDate, endDate, txType]);

  useEffect(() => {
    if (isOpen) loadData();
  }, [isOpen, loadData]);

  const handleChangeCategory = async (
    transaction: CategoryTransaction,
    newCategoryId: string
  ) => {
    setSavingId(transaction.id);
    const targetCat = categories.find((c) => c.id === newCategoryId);

    try {
      if (transaction.source === "pluggy") {
        // Reclassifica via API de Pluggy
        const res = await fetch("/api/pluggy/reclassify", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pluggyTransactionId: transaction.id,
            categoryName: targetCat?.name || "Outros",
            categoryEmoji: targetCat?.emoji || "📦",
            macroGroup: null,
          }),
        });
        if (res.ok) {
          setTransactions((prev) => prev.filter((t) => t.id !== transaction.id));
          setChangingId(null);
          onRefresh();
        }
      } else {
        if (!transaction.transactionId) return;
        const res = await fetch(`/api/transactions/${transaction.transactionId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: transaction.type,
            amount: transaction.amount,
            date: transaction.date,
            note: transaction.description !== transaction.categoryName ? transaction.description : undefined,
            categoryId: newCategoryId,
          }),
        });
        if (res.ok) {
          setTransactions((prev) => prev.filter((t) => t.id !== transaction.id));
          setChangingId(null);
          onRefresh();
        }
      }
    } catch {
      // silent
    } finally {
      setSavingId(null);
    }
  };

  if (!isOpen) return null;

  const total = transactions.reduce((sum, t) => {
    if (t.type === "refund") return sum - t.amount; // Refunds reduce total
    return sum + (t.type === "expense" ? t.amount : -t.amount);
  }, 0);

  const manualCount = transactions.filter((t) => t.source === "manual").length;
  const pluggyCount = transactions.filter((t) => t.source === "pluggy").length;

  // Filter out current category from selector
  const otherCategories = categories.filter((c) => c.name !== categoryName);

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
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-2xl flex-shrink-0">{categoryEmoji}</span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-zinc-800 dark:text-zinc-100 truncate">{categoryName}</h2>
              <p className="text-xs text-zinc-500">
                {tt("categoryTransactions.count", { count: transactions.length })}
                {pluggyCount > 0 && ` ${tt("categoryTransactions.sourceCount", { manual: manualCount, pluggy: pluggyCount })}`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors flex-shrink-0"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Total */}
        <div className="px-5 py-3 border-b border-zinc-800 flex-shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-sm text-zinc-400">{tt("categoryTransactions.totalPeriod")}</span>
            <span className={`text-lg font-bold ${total > 0 ? "text-red-400" : "text-green-400"}`}>{formatCurrency(Math.abs(total))}</span>
          </div>
        </div>

        {/* Transaction List */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 bg-zinc-800/50 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-center py-12">
              <Receipt className="w-10 h-10 text-zinc-700 mx-auto mb-2" />
              <p className="text-sm text-zinc-500">{tt("categoryTransactions.empty")}</p>
            </div>
          ) : (
            <div className="space-y-1">
              {transactions.map((t) => (
                <div key={t.id}>
                  {/* Transaction row */}
                  <div
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-lg transition-colors",
                      changingId === t.id ? "bg-zinc-800/70" : "hover:bg-zinc-800/50"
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
                      <p className="text-sm text-zinc-700 dark:text-zinc-200 truncate">
                        {t.description || t.categoryName}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] text-zinc-500">{formatDate(t.date)}</span>
                        {t.paymentMethod && (
                          <>
                            <span className="text-zinc-700">·</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-700/60 text-zinc-400">{t.paymentMethod}</span>
                          </>
                        )}
                        {t.source === "pluggy" && t.bankName && (
                          <>
                            <span className="text-zinc-700">·</span>
                            <span className="text-[11px] text-blue-400/70 truncate">{t.bankName}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Amount */}
                    <div className="flex flex-col items-end flex-shrink-0">
                      <span
                        className={cn(
                          "text-sm font-semibold whitespace-nowrap",
                          t.type === "refund" ? "text-green-400" : t.type === "income" ? "text-green-400" : "text-red-400"
                        )}
                      >
                        {t.type === "refund" ? "+" : t.type === "income" ? "+" : "-"}{formatCurrency(t.amount)}
                      </span>
                      {t.type === "refund" && (
                        <span className="text-[10px] text-green-400/70 mt-0.5">Reembolso</span>
                      )}
                    </div>

                    {/* Actions */}
                    <button
                      onClick={() => setChangingId(changingId === t.id ? null : t.id)}
                      className={cn(
                        "p-2.5 rounded-lg transition-all flex-shrink-0",
                        changingId === t.id
                          ? "bg-primary-600/20 text-primary-400"
                          : "lg:opacity-0 lg:group-hover:opacity-100 opacity-60 hover:bg-zinc-700 text-zinc-500"
                      )}
                      title="Alterar categoria"
                      style={{ opacity: changingId === t.id ? 1 : undefined }}
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Category selector (inline, below the row) */}
                  {changingId === t.id && (
                    <div className="ml-11 mr-3 mb-2 p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-700/50">
                      <p className="text-[11px] text-zinc-500 uppercase tracking-wider mb-2">
                        Mover para:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {otherCategories.map((cat) => (
                          <button
                            key={cat.id}
                            onClick={() => handleChangeCategory(t, cat.id)}
                            disabled={savingId === t.id}
                            className={cn(
                              "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors",
                              "bg-zinc-200 dark:bg-zinc-700/50 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-800 dark:hover:text-zinc-100",
                              "disabled:opacity-50 disabled:cursor-not-allowed"
                            )}
                          >
                            {savingId === t.id ? (
                              <DotSpinner size="xs" />
                            ) : (
                              <span>{cat.emoji}</span>
                            )}
                            <span>{cat.name}</span>
                          </button>
                        ))}
                      </div>
                      <button
                        onClick={() => setChangingId(null)}
                        className="mt-2 text-[11px] text-zinc-500 hover:text-zinc-400 transition-colors"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
