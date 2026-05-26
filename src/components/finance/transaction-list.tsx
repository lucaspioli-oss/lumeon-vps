"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Receipt, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface Transaction {
  id: string;
  type: "income" | "expense";
  amount: number;
  date: string;
  note?: string | null;
  category?: {
    name: string;
    emoji: string;
  } | null;
}

interface TransactionListProps {
  refreshKey?: number;
  month?: string;
  valuesHidden?: boolean;
  initialData?: Transaction[];
}

const PAGE_SIZE = 10;

export function TransactionList({ refreshKey, month, valuesHidden, initialData }: TransactionListProps) {
  const tl = useTranslations("finance");
  const [transactions, setTransactions] = useState<Transaction[]>(initialData ?? []);
  const [loading, setLoading] = useState(!initialData);
  const [page, setPage] = useState(0);

  // Reset page when data changes
  useEffect(() => {
    setPage(0);
  }, [refreshKey, month]);

  // Sync from parent
  useEffect(() => {
    if (initialData) {
      setTransactions(initialData);
      setLoading(false);
    }
  }, [initialData]);

  const load = useCallback(async () => {
    try {
      const targetMonth = month || (() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      })();
      const res = await fetch(`/api/transactions?month=${targetMonth}`);
      if (res.ok) {
        const data = await res.json();
        setTransactions(data);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    if (initialData) return;
    load();
  }, [load, refreshKey, initialData]);

  const formatCurrency = (v: number) =>
    valuesHidden ? "R$ ••••" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  const formatDate = (d: string) => {
    const parts = d.split("-");
    return `${parts[2]}/${parts[1]}`;
  };

  const totalPages = Math.ceil(transactions.length / PAGE_SIZE);
  const pagedTransactions = transactions.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-4">
        <Receipt className="w-5 h-5 text-primary-500" />
        <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{tl("transactionList.title")}</h2>
        {transactions.length > 0 && (
          <span className="text-[10px] text-zinc-500 ml-auto">{transactions.length} {tl("transactionList.totalSuffix")}</span>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-10 bg-zinc-200 dark:bg-zinc-800/50 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : transactions.length === 0 ? (
        <div className="py-8 text-center text-zinc-500 text-sm">
          {tl("transactionList.empty")}
        </div>
      ) : (
        <>
          <div className="space-y-1">
            {pagedTransactions.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/30 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-base shrink-0">{t.category?.emoji || (t.type === "income" ? "💰" : "💸")}</span>
                  <div className="min-w-0">
                    <p className="text-xs text-zinc-700 dark:text-zinc-200 truncate">
                      {t.note || t.category?.name || (t.type === "income" ? tl("transactionList.income") : tl("transactionList.expense"))}
                    </p>
                    <p className="text-[10px] text-zinc-500">{formatDate(t.date)}</p>
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ml-2 ${
                    t.type === "income" ? "text-green-400" : "text-red-400"
                  }`}
                >
                  {t.type === "income" ? "+" : "-"}{formatCurrency(t.amount)}
                </span>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-3 border-t border-zinc-200 dark:border-zinc-800/50">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className={cn(
                  "flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-colors",
                  page === 0
                    ? "text-zinc-600 cursor-not-allowed"
                    : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/50"
                )}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                {tl("transactionList.prev")}
              </button>
              <span className="text-[11px] text-zinc-500">
                {page + 1} / {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
                className={cn(
                  "flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-colors",
                  page >= totalPages - 1
                    ? "text-zinc-600 cursor-not-allowed"
                    : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/50"
                )}
              >
                {tl("transactionList.next")}
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
