"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TransactionForm } from "./transaction-form";
import {
  X,
  Plus,
  Trash2,
  Receipt,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeKey } from "@/hooks/use-escape-key";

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

interface TransactionManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefresh: () => void;
}

export function TransactionManagementModal({
  isOpen,
  onClose,
  onRefresh,
}: TransactionManagementModalProps) {
  const t = useTranslations("finance");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/transactions?month=${selectedMonth}`);
      if (res.ok) {
        const data = await res.json();
        setTransactions(data);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    if (isOpen) loadTransactions();
  }, [isOpen, loadTransactions]);

  useEscapeKey(onClose, isOpen);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
      if (res.ok) {
        setTransactions((prev) => prev.filter((t) => t.id !== id));
        onRefresh();
      }
    } catch {
      // silent
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const formatCurrency = (v: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  const formatDate = (d: string) => {
    const parts = d.split("-");
    return `${parts[2]}/${parts[1]}`;
  };

  const currentMonth = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  })();

  if (!isOpen) return null;

  const totalIncome = transactions
    .filter((t) => t.type === "income")
    .reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === "expense")
    .reduce((s, t) => s + t.amount, 0);

  return (
    <>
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
            <div>
              <h2 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{t("transactionManagement.title")}</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {t("transactionManagement.count", { count: transactions.length })}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsFormOpen(true)}
                className="p-2 rounded-lg bg-primary-600 hover:bg-primary-700 transition-colors"
                title={t("transactionManagement.newTransaction")}
              >
                <Plus className="w-4 h-4 text-white" />
              </button>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
          </div>

          {/* Month selector + summary */}
          <div className="px-5 py-3 border-b border-zinc-800 flex-shrink-0 space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                max={currentMonth}
                className="flex-1 h-8 px-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500 [color-scheme:dark]"
              />
              {selectedMonth !== currentMonth && (
                <button
                  onClick={() => setSelectedMonth(currentMonth)}
                  className="text-xs text-primary-400 hover:text-primary-300 whitespace-nowrap"
                >
                  {t("transactionManagement.currentMonth")}
                </button>
              )}
            </div>
            <div className="flex gap-3 text-sm">
              <span className="text-green-400">
                +{formatCurrency(totalIncome)}
              </span>
              <span className="text-red-400">
                -{formatCurrency(totalExpense)}
              </span>
              <span
                className={cn(
                  "ml-auto font-semibold",
                  totalIncome - totalExpense >= 0 ? "text-green-400" : "text-red-400"
                )}
              >
                = {formatCurrency(totalIncome - totalExpense)}
              </span>
            </div>
          </div>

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
                <p className="text-sm text-zinc-500">{t("transactionManagement.empty")}</p>
              </div>
            ) : (
              <div className="space-y-1">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center gap-3 p-3 rounded-lg hover:bg-zinc-800/50 transition-colors group"
                  >
                    {/* Emoji */}
                    <span className="text-lg flex-shrink-0">
                      {tx.category?.emoji || (tx.type === "income" ? "💰" : "💸")}
                    </span>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-zinc-700 dark:text-zinc-200 truncate">
                        {tx.note || tx.category?.name || (tx.type === "income" ? t("transactionManagement.income") : t("transactionManagement.expense"))}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {formatDate(tx.date)} · {tx.category?.name || t("transactionManagement.noCategory")}
                      </p>
                    </div>

                    {/* Amount */}
                    <span
                      className={cn(
                        "text-sm font-semibold whitespace-nowrap",
                        tx.type === "income" ? "text-green-400" : "text-red-400"
                      )}
                    >
                      {tx.type === "income" ? "+" : "-"}{formatCurrency(tx.amount)}
                    </span>

                    {/* Delete */}
                    {confirmDeleteId === tx.id ? (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={() => handleDelete(tx.id)}
                          disabled={deletingId === tx.id}
                          className="p-1.5 rounded bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50"
                          title={t("transactionManagement.confirmDelete")}
                        >
                          {deletingId === tx.id ? (
                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-white" />
                          )}
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="p-1.5 rounded bg-zinc-200 dark:bg-zinc-700 hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-colors"
                        >
                          <X className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(tx.id)}
                        className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-900/30 transition-all flex-shrink-0"
                        title={t("transactionManagement.delete")}
                      >
                        <Trash2 className="w-4 h-4 text-zinc-500 hover:text-red-400" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Transaction Form (nested modal) */}
      <TransactionForm
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSuccess={() => {
          loadTransactions();
          onRefresh();
        }}
        onRefresh={() => {
          loadTransactions();
          onRefresh();
        }}
      />
    </>
  );
}
