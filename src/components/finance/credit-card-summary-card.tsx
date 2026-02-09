"use client";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { CreditCard, CalendarClock, Check, X, AlertCircle, RefreshCw, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

interface CreditCardData {
  id: string;
  name: string;
  issuer: string;
  currency: string;
  openBalance: number;
  dueDate: string | null;
  minimumPayment: number | null;
  creditLimit: number;
  availableCreditLimit: number;
  pendingSpend: number;
  billDueDay: number | null;
  updatedAt: string | null;
}

interface CreditCardSummaryCardProps {
  refreshKey?: number;
  valuesHidden?: boolean;
}

export function CreditCardSummaryCard({ refreshKey, valuesHidden }: CreditCardSummaryCardProps) {
  const [cards, setCards] = useState<CreditCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDay, setEditDay] = useState("");
  const [saving, setSaving] = useState(false);

  const loadCards = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/finance/credit-cards");
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setCards(data.cards || []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCards();
  }, [loadCards, refreshKey]);

  const formatCurrency = (v: number) =>
    valuesHidden ? "R$ ••••" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  const formatDueDate = (dateStr: string | null) => {
    if (!dateStr) return null;
    const [y, m, d] = dateStr.split("-");
    return `${d}/${m}/${y}`;
  };

  const getDaysUntilDue = (dateStr: string | null) => {
    if (!dateStr) return null;
    const [y, m, d] = dateStr.split("-").map(Number);
    const due = new Date(y, m - 1, d);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const diffMs = due.getTime() - now.getTime();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  };

  const handleSaveDueDay = async (cardId: string) => {
    const day = parseInt(editDay);
    if (isNaN(day) || day < 1 || day > 31) return;

    setSaving(true);
    try {
      await fetch("/api/pluggy/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: cardId, billDueDay: day }),
      });
      setCards((prev) =>
        prev.map((c) => {
          if (c.id !== cardId) return c;
          // Recalculate dueDate
          const now = new Date();
          const currentDay = now.getDate();
          let dueMonth = now.getMonth() + 1;
          let dueYear = now.getFullYear();
          if (currentDay > day) {
            dueMonth += 1;
            if (dueMonth > 12) { dueMonth = 1; dueYear += 1; }
          }
          const dueDate = `${dueYear}-${String(dueMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          return { ...c, billDueDay: day, dueDate };
        })
      );
    } catch {
      // silent
    } finally {
      setSaving(false);
      setEditingId(null);
      setEditDay("");
    }
  };

  // Loading state
  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-[#16171C] rounded w-40" />
          <div className="h-24 bg-[#16171C] rounded" />
        </div>
      </Card>
    );
  }

  // Error state
  if (error) {
    return (
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-3">
          <CreditCard className="w-5 h-5 text-purple-400" />
          <h3 className="font-semibold text-zinc-100">Fatura do Cartão</h3>
        </div>
        <div className="text-center py-6">
          <AlertCircle className="w-8 h-8 text-red-400/60 mx-auto mb-2" />
          <p className="text-sm text-zinc-400 mb-3">Não foi possível carregar dados do cartão</p>
          <button
            onClick={loadCards}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tentar novamente
          </button>
        </div>
      </Card>
    );
  }

  // Empty state
  if (cards.length === 0) return null;

  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-4">
        <CreditCard className="w-5 h-5 text-purple-400" />
        <h3 className="font-semibold text-zinc-100">Fatura do Cartão</h3>
      </div>

      <div className="space-y-4">
        {cards.map((card) => {
          const utilization = card.creditLimit > 0
            ? (card.openBalance / card.creditLimit) * 100
            : 0;
          const utilizationColor =
            utilization >= 80 ? "bg-red-500" :
            utilization >= 50 ? "bg-yellow-500" :
            "bg-green-500";
          const utilizationTextColor =
            utilization >= 80 ? "text-red-400" :
            utilization >= 50 ? "text-yellow-400" :
            "text-green-400";

          const diffDays = getDaysUntilDue(card.dueDate);
          const isEditing = editingId === card.id;

          return (
            <div key={card.id} className="p-3 rounded-xl bg-zinc-800/50 space-y-3">
              {/* Card Header */}
              <div className="flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-200 truncate">{card.name}</p>
                  <p className="text-xs text-zinc-500">{card.issuer}</p>
                </div>
                {card.updatedAt && (
                  <span className="text-[10px] text-zinc-600 whitespace-nowrap">
                    Sync {new Date(card.updatedAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </div>

              {/* Fatura em aberto */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400">Fatura em aberto</span>
                <span className="text-base font-bold text-orange-400">
                  {formatCurrency(card.openBalance)}
                </span>
              </div>

              {/* Vencimento */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-zinc-500" />
                  <span className="text-xs text-zinc-400">Vencimento</span>
                </div>
                {isEditing ? (
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-zinc-500">Dia</span>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={editDay}
                      onChange={(e) => setEditDay(e.target.value)}
                      className="w-12 h-6 px-1.5 text-xs text-center rounded bg-zinc-700 border border-zinc-600 text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveDueDay(card.id);
                        if (e.key === "Escape") { setEditingId(null); setEditDay(""); }
                      }}
                    />
                    <button
                      onClick={() => handleSaveDueDay(card.id)}
                      disabled={saving}
                      className="p-0.5 rounded hover:bg-green-900/30 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5 text-green-400" />
                    </button>
                    <button
                      onClick={() => { setEditingId(null); setEditDay(""); }}
                      className="p-0.5 rounded hover:bg-zinc-700 transition-colors"
                    >
                      <X className="w-3.5 h-3.5 text-zinc-500" />
                    </button>
                  </div>
                ) : card.dueDate ? (
                  <button
                    onClick={() => { setEditingId(card.id); setEditDay(String(card.billDueDay || "")); }}
                    className="flex items-center gap-1.5 hover:bg-zinc-700/50 px-1.5 py-0.5 rounded transition-colors"
                  >
                    <span className="text-xs font-medium text-zinc-200">
                      {formatDueDate(card.dueDate)}
                    </span>
                    {diffDays !== null && (
                      <span className={cn(
                        "text-[10px] font-medium",
                        diffDays <= 3 ? "text-red-400" :
                        diffDays <= 7 ? "text-yellow-400" :
                        "text-zinc-500"
                      )}>
                        {diffDays === 0 ? "Hoje!" :
                         diffDays === 1 ? "Amanhã" :
                         diffDays < 0 ? "Vencida" :
                         `em ${diffDays}d`}
                      </span>
                    )}
                  </button>
                ) : (
                  <button
                    onClick={() => { setEditingId(card.id); setEditDay(""); }}
                    className="text-xs text-primary-400 hover:text-primary-300 transition-colors"
                  >
                    Definir dia
                  </button>
                )}
              </div>

              {/* Pagamento mínimo */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400">Pagamento mínimo</span>
                <span className="text-xs font-medium text-zinc-300">
                  {card.minimumPayment != null ? formatCurrency(card.minimumPayment) : "—"}
                </span>
              </div>

              {/* Pendentes */}
              {card.pendingSpend > 0 && (
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-yellow-900/15 border border-yellow-800/30">
                  <div className="flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-yellow-400/70" />
                    <span className="text-xs text-yellow-400/80">Gastos pendentes</span>
                  </div>
                  <span className="text-xs font-medium text-yellow-400">
                    {formatCurrency(card.pendingSpend)}
                  </span>
                </div>
              )}

              {/* Utilization Bar */}
              {card.creditLimit > 0 && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-400">Utilização</span>
                      <span className={cn("font-medium", utilizationTextColor)}>
                        {utilization.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-2 bg-zinc-700 rounded-full overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all duration-500", utilizationColor)}
                        style={{ width: `${Math.min(100, utilization)}%` }}
                      />
                    </div>
                  </div>

                  {/* Limit Details */}
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div>
                      <p className="text-xs text-zinc-500">Limite total</p>
                      <p className="text-xs font-medium text-zinc-300">
                        {formatCurrency(card.creditLimit)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-zinc-500">Disponível</p>
                      <p className="text-xs font-medium text-green-400">
                        {formatCurrency(card.availableCreditLimit)}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
