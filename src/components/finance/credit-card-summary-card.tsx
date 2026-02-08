"use client";

import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { CreditCard, CalendarClock, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface CreditCardData {
  accountId: string;
  name: string;
  connectorName: string;
  currentBill: number;
  creditLimit: number;
  creditUsed: number;
  creditAvailable: number;
  billDueDay: number | null;
}

interface CreditCardSummaryCardProps {
  refreshKey?: number;
  valuesHidden?: boolean;
}

export function CreditCardSummaryCard({ refreshKey, valuesHidden }: CreditCardSummaryCardProps) {
  const [cards, setCards] = useState<CreditCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDay, setEditDay] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/pluggy/finance-summary");
        const json = await res.json();
        setCards(json.creditCards || []);
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [refreshKey]);

  const formatCurrency = (v: number) =>
    valuesHidden ? "R$ ••••" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  const handleSaveDueDay = async (accountId: string) => {
    const day = parseInt(editDay);
    if (isNaN(day) || day < 1 || day > 31) return;

    setSaving(true);
    try {
      await fetch("/api/pluggy/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, billDueDay: day }),
      });
      setCards((prev) =>
        prev.map((c) =>
          c.accountId === accountId ? { ...c, billDueDay: day } : c
        )
      );
    } catch {
      // silent
    } finally {
      setSaving(false);
      setEditingId(null);
      setEditDay("");
    }
  };

  const getDueDateInfo = (dueDay: number | null) => {
    if (!dueDay) return null;
    const now = new Date();
    const currentDay = now.getDate();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    // Next due date
    let dueMonth = currentMonth;
    let dueYear = currentYear;
    if (currentDay > dueDay) {
      dueMonth += 1;
      if (dueMonth > 11) {
        dueMonth = 0;
        dueYear += 1;
      }
    }

    const dueDate = new Date(dueYear, dueMonth, dueDay);
    const diffMs = dueDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    return { dueDate, diffDays };
  };

  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-zinc-800 rounded w-40" />
          <div className="h-20 bg-zinc-800 rounded" />
        </div>
      </Card>
    );
  }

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
            ? (card.creditUsed / card.creditLimit) * 100
            : 0;
          const utilizationColor =
            utilization >= 80 ? "bg-red-500" :
            utilization >= 50 ? "bg-yellow-500" :
            "bg-green-500";
          const utilizationTextColor =
            utilization >= 80 ? "text-red-400" :
            utilization >= 50 ? "text-yellow-400" :
            "text-green-400";

          const dueInfo = getDueDateInfo(card.billDueDay);
          const isEditing = editingId === card.accountId;

          return (
            <div key={card.accountId} className="p-3 rounded-xl bg-zinc-800/50 space-y-3">
              {/* Card Header */}
              <div className="flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-200 truncate">{card.name}</p>
                  <p className="text-xs text-zinc-500">{card.connectorName}</p>
                </div>
              </div>

              {/* Current Bill */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400">Fatura do Mês</span>
                <span className="text-base font-bold text-orange-400">
                  {formatCurrency(card.currentBill)}
                </span>
              </div>

              {/* Due Date */}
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
                        if (e.key === "Enter") handleSaveDueDay(card.accountId);
                        if (e.key === "Escape") { setEditingId(null); setEditDay(""); }
                      }}
                    />
                    <button
                      onClick={() => handleSaveDueDay(card.accountId)}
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
                ) : card.billDueDay ? (
                  <button
                    onClick={() => { setEditingId(card.accountId); setEditDay(String(card.billDueDay)); }}
                    className="flex items-center gap-1.5 hover:bg-zinc-700/50 px-1.5 py-0.5 rounded transition-colors"
                  >
                    <span className="text-xs font-medium text-zinc-200">
                      Dia {card.billDueDay}
                    </span>
                    {dueInfo && (
                      <span className={cn(
                        "text-[10px] font-medium",
                        dueInfo.diffDays <= 3 ? "text-red-400" :
                        dueInfo.diffDays <= 7 ? "text-yellow-400" :
                        "text-zinc-500"
                      )}>
                        {dueInfo.diffDays === 0 ? "Hoje!" :
                         dueInfo.diffDays === 1 ? "Amanhã" :
                         `em ${dueInfo.diffDays} dias`}
                      </span>
                    )}
                  </button>
                ) : (
                  <button
                    onClick={() => { setEditingId(card.accountId); setEditDay(""); }}
                    className="text-xs text-primary-400 hover:text-primary-300 transition-colors"
                  >
                    Definir dia
                  </button>
                )}
              </div>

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
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-xs text-zinc-500">Limite</p>
                      <p className="text-xs font-medium text-zinc-300">
                        {formatCurrency(card.creditLimit)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-zinc-500">Usado</p>
                      <p className="text-xs font-medium text-orange-400">
                        {formatCurrency(card.creditUsed)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-zinc-500">Disponível</p>
                      <p className="text-xs font-medium text-green-400">
                        {formatCurrency(card.creditAvailable)}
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
