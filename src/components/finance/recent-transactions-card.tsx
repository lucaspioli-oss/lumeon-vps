"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import {
  Receipt,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  MessageCircle,
  Calendar,
  Sparkles,
} from "lucide-react";
import { TransactionEditModal } from "@/components/finance/transaction-edit-modal";

interface Transaction {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  date: string;
  note: string | null;
  source: string | null;
  createdAt: string;
  category: {
    id: string;
    name: string;
    emoji: string;
    color: string;
  } | null;
  bankAccount?: { id: string; name: string; emoji: string | null; color: string } | null;
  toBankAccount?: { id: string; name: string; emoji: string | null; color: string } | null;
}

interface RecentTransactionsCardProps {
  hideValues?: boolean;
  limit?: number;
  /** Callback quando o user clica em "Ver todas" — abre o modal de gerenciamento. */
  onSeeAll?: () => void;
  /** Mudança força refetch (parent sinaliza nova transação salva). */
  refreshKey?: number;
  /** Avisa o parent que uma transação foi editada/excluída aqui dentro,
   *  para que ele recarregue saldo/gráficos (evita precisar de F5). */
  onChanged?: () => void;
}

const fmt = (v: number, hide?: boolean) =>
  hide
    ? "•••"
    : new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(v);

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function RecentTransactionsCard({
  hideValues,
  limit = 8,
  onSeeAll,
  refreshKey,
  onChanged,
}: RecentTransactionsCardProps) {
  const t = useTranslations("finance");
  const intlLocale = useIntlLocale();
  const formatDateLabel = (dateStr: string) => {
    const today = todayStr();
    if (dateStr === today) return t("recentTransactions.todayLabel");

    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yest = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (dateStr === yest) return t("recentTransactions.yesterdayLabel");

    const [y, m, day] = dateStr.split("-").map(Number);
    const date = new Date(y, m - 1, day);
    return date.toLocaleDateString(intlLocale, { day: "2-digit", month: "short" });
  };
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [internalRefresh, setInternalRefresh] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Pega o mês corrente — suficiente para "hoje" + últimas
      const ym = todayStr().substring(0, 7);
      const res = await fetch(`/api/transactions?month=${ym}`);
      if (!res.ok) return;
      const data: Transaction[] = await res.json();
      // Ordena por createdAt desc (default da API), pega top N
      const sorted = [...data].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );
      setTransactions(sorted);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey, internalRefresh]);

  const today = todayStr();
  const todayTx = transactions.filter((t) => t.date === today);
  const todayIncome = todayTx
    .filter((t) => t.type === "income")
    .reduce((s, t) => s + t.amount, 0);
  const todayExpense = todayTx
    .filter((t) => t.type === "expense")
    .reduce((s, t) => s + t.amount, 0);
  const todayBalance = todayIncome - todayExpense;

  const recent = transactions.slice(0, limit);

  return (
    <div className="rounded-2xl border border-zinc-800/60 bg-zinc-950/40 backdrop-blur-sm">
      {/* Header com totais de hoje */}
      <div className="border-b border-zinc-800/60 p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-300">
              <Receipt size={16} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">{t("recentTransactions.title")}</h3>
              <p className="text-[11px] text-zinc-500">
                {todayTx.length === 0
                  ? t("recentTransactions.nothingToday")
                  : t("recentTransactions.todayCount", { count: todayTx.length })}
              </p>
            </div>
          </div>
          {onSeeAll && (
            <button
              onClick={onSeeAll}
              className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/40 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-violet-500/50 hover:bg-violet-500/10 hover:text-violet-200"
            >
              {t("recentTransactions.seeAll")} <ArrowRight size={11} />
            </button>
          )}
        </div>

        {/* Mini-cards de hoje */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-emerald-300/80">
              <ArrowUpRight size={10} /> {t("recentTransactions.today")}
            </div>
            <div className="mt-0.5 truncate text-sm font-semibold tabular-nums text-emerald-300">
              {fmt(todayIncome, hideValues)}
            </div>
          </div>
          <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-2">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-rose-300/80">
              <ArrowDownRight size={10} /> {t("recentTransactions.today")}
            </div>
            <div className="mt-0.5 truncate text-sm font-semibold tabular-nums text-rose-300">
              {fmt(todayExpense, hideValues)}
            </div>
          </div>
          <div
            className={`rounded-lg border p-2 ${
              todayBalance >= 0
                ? "border-cyan-500/20 bg-cyan-500/5"
                : "border-orange-500/20 bg-orange-500/5"
            }`}
          >
            <div
              className={`flex items-center gap-1 text-[10px] uppercase tracking-wider ${
                todayBalance >= 0 ? "text-cyan-300/80" : "text-orange-300/80"
              }`}
            >
              <Sparkles size={10} /> {t("recentTransactions.balance")}
            </div>
            <div
              className={`mt-0.5 truncate text-sm font-semibold tabular-nums ${
                todayBalance >= 0 ? "text-cyan-300" : "text-orange-300"
              }`}
            >
              {todayBalance >= 0 && !hideValues ? "+" : ""}
              {fmt(todayBalance, hideValues)}
            </div>
          </div>
        </div>
      </div>

      {/* Lista das últimas */}
      <div className="p-2">
        {loading ? (
          <div className="space-y-1.5 p-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-zinc-900/40" />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1 py-6 text-center">
            <Receipt size={18} className="text-zinc-700" />
            <p className="text-xs text-zinc-500">
              {t("recentTransactions.empty")}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/40">
            {recent.map((tx) => {
              const isIncome = tx.type === "income";
              const isTransfer = tx.type === "transfer";
              const isWhatsApp = tx.source === "whatsapp";
              return (
                <button
                  type="button"
                  key={tx.id}
                  onClick={() => setEditing(tx)}
                  className="flex w-full items-center gap-2.5 px-2 py-2.5 text-left transition hover:bg-zinc-900/30 cursor-pointer"
                  title={t("recentTransactions.clickToEdit")}
                >
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base"
                    style={{
                      background: `${tx.category?.color ?? (isIncome ? "#10b981" : "#f43f5e")}15`,
                    }}
                  >
                    {tx.category?.emoji ?? (isIncome ? "📥" : "📤")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs text-zinc-200 sm:text-sm">
                        {tx.note || tx.category?.name || (isIncome ? t("recentTransactions.income") : t("recentTransactions.expense"))}
                      </span>
                      {isWhatsApp && (
                        <span
                          className="flex shrink-0 items-center gap-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] text-emerald-300"
                          title={t("recentTransactions.viaWhatsApp")}
                        >
                          <MessageCircle size={8} /> Lu
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                      <Calendar size={9} />
                      <span>{formatDateLabel(tx.date)}</span>
                      {tx.category?.name && (
                        <>
                          <span>·</span>
                          <span className="truncate">{tx.category.name}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold tabular-nums sm:text-sm ${
                      isTransfer
                        ? "text-cyan-400"
                        : isIncome
                          ? "text-emerald-400"
                          : "text-rose-400"
                    }`}
                  >
                    {hideValues ? "•••" : isTransfer ? `↔ ${fmt(tx.amount)}` : `${isIncome ? "+" : "−"}${fmt(tx.amount)}`}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {editing && (
        <TransactionEditModal
          transaction={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setInternalRefresh((k) => k + 1);
            onChanged?.();
          }}
          onDeleted={() => {
            setInternalRefresh((k) => k + 1);
            onChanged?.();
          }}
        />
      )}
    </div>
  );
}
