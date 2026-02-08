"use client";

import { useEffect, useState, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Receipt } from "lucide-react";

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
}

export function TransactionList({ refreshKey, month, valuesHidden }: TransactionListProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const targetMonth = month || (() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      })();
      const res = await fetch(`/api/transactions?month=${targetMonth}`);
      if (res.ok) {
        const data = await res.json();
        setTransactions(data.slice(0, 15));
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const formatCurrency = (v: number) =>
    valuesHidden ? "R$ ••••" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  const formatDate = (d: string) => {
    const parts = d.split("-");
    return `${parts[2]}/${parts[1]}`;
  };

  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-4">
        <Receipt className="w-5 h-5 text-primary-500" />
        <h2 className="text-sm font-semibold text-zinc-100">Transacoes Recentes</h2>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-10 bg-zinc-800/50 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : transactions.length === 0 ? (
        <div className="py-8 text-center text-zinc-500 text-sm">
          Nenhuma transacao este mes
        </div>
      ) : (
        <div className="space-y-1 max-h-80 overflow-y-auto pr-1 scrollbar-thin">
          {transactions.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-zinc-800/30 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-base shrink-0">{t.category?.emoji || (t.type === "income" ? "💰" : "💸")}</span>
                <div className="min-w-0">
                  <p className="text-xs text-zinc-200 truncate">
                    {t.note || t.category?.name || (t.type === "income" ? "Receita" : "Despesa")}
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
      )}
    </Card>
  );
}
