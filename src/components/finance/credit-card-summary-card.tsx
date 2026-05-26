"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { CreditCard, CalendarClock, Check, X, AlertCircle, RefreshCw, Settings2, Trash2, Bell } from "lucide-react";
import { cn } from "@/lib/utils";

interface CreditCardData {
  id: string;
  name: string;
  issuer: string;
  currency: string;
  dueDate: string | null;
  closingDate: string | null;
  minimumPayment: number | null;
  creditLimit: number;
  availableCreditLimit: number;
  billDueDay: number | null;
  billClosingDay: number | null;
}

interface CreditCardSummaryCardProps {
  refreshKey?: number;
  valuesHidden?: boolean;
}

export function CreditCardSummaryCard({ refreshKey, valuesHidden }: CreditCardSummaryCardProps) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const [cards, setCards] = useState<CreditCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDueDay, setEditDueDay] = useState("");
  const [editClosingDay, setEditClosingDay] = useState("");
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

  const handleSaveDays = async (cardId: string) => {
    const dueDay = editDueDay ? parseInt(editDueDay) : undefined;
    const closingDay = editClosingDay ? parseInt(editClosingDay) : undefined;

    if (dueDay !== undefined && (isNaN(dueDay) || dueDay < 1 || dueDay > 31)) return;
    if (closingDay !== undefined && (isNaN(closingDay) || closingDay < 1 || closingDay > 31)) return;
    if (dueDay === undefined && closingDay === undefined) return;

    setSaving(true);
    try {
      const body: Record<string, unknown> = { accountId: cardId };
      if (dueDay !== undefined) body.billDueDay = dueDay;
      if (closingDay !== undefined) body.billClosingDay = closingDay;

      console.log("[CreditCard] Saving billing days:", body);
      const res = await fetch("/api/pluggy/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const resData = await res.json();
      console.log("[CreditCard] PATCH response:", res.status, resData);

      if (!res.ok) {
        console.error("[CreditCard] PATCH failed:", resData);
      }

      // Reload to get recalculated values from backend
      await loadCards();
    } catch (err) {
      console.error("[CreditCard] Save error:", err);
    } finally {
      setSaving(false);
      setEditingId(null);
      setEditDueDay("");
      setEditClosingDay("");
    }
  };

  const handleClearDays = async (cardId: string) => {
    setSaving(true);
    try {
      await fetch("/api/pluggy/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: cardId, billDueDay: null, billClosingDay: null }),
      });
      await loadCards();
    } catch {
      // silent
    } finally {
      setSaving(false);
      setEditingId(null);
      setEditDueDay("");
      setEditClosingDay("");
    }
  };

  const startEditing = (card: CreditCardData) => {
    setEditingId(card.id);
    setEditDueDay(card.billDueDay ? String(card.billDueDay) : "");
    setEditClosingDay(card.billClosingDay ? String(card.billClosingDay) : "");
  };

  // Loading state
  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-surface-skeleton rounded w-40" />
          <div className="h-24 bg-surface-skeleton rounded" />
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
          <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("creditCardSummary.title")}</h3>
        </div>
        <div className="text-center py-6">
          <AlertCircle className="w-8 h-8 text-red-400/60 mx-auto mb-2" />
          <p className="text-sm text-zinc-400 mb-3">{t("creditCardSummary.loadError")}</p>
          <button
            onClick={loadCards}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t("creditCardSummary.retry")}
          </button>
        </div>
      </Card>
    );
  }

  // Empty state
  if (cards.length === 0) {
    return (
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-3">
          <CreditCard className="w-5 h-5 text-purple-400" />
          <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("creditCardSummary.title")}</h3>
        </div>
        <p className="text-sm text-zinc-500 text-center py-6">
          {t("creditCardSummary.empty")}
        </p>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-4">
        <CreditCard className="w-5 h-5 text-purple-400" />
        <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("creditCardSummary.title")}</h3>
      </div>

      <div className="space-y-4">
        {cards.map((card) => {
          // Utilization based on bank-provided available limit (includes pending, installments, etc.)
          const utilization = card.creditLimit > 0
            ? ((card.creditLimit - card.availableCreditLimit) / card.creditLimit) * 100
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
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200 truncate">{card.name}</p>
                  <p className="text-xs text-zinc-500">{card.issuer}</p>
                </div>
              </div>

              {/* Pagamento mínimo + Parcelas futuras */}
              <div className="space-y-2">
                {card.minimumPayment != null && card.minimumPayment > 0 ? (
                  <>
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-zinc-400">{t("creditCardSummary.minimumPayment")}</span>
                        <span className="text-base font-bold text-orange-400">
                          {formatCurrency(card.minimumPayment)}
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-600 mt-0.5">{t("creditCardSummary.minimumPaymentHint")}</p>
                    </div>
                    {(() => {
                      const usedAmount = card.creditLimit - card.availableCreditLimit;
                      const futureInstallments = usedAmount - card.minimumPayment;
                      if (futureInstallments > 10) {
                        return (
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-zinc-400">{t("creditCardSummary.futureInstallments")}</span>
                              <span className="text-sm font-medium text-zinc-400">
                                {formatCurrency(futureInstallments)}
                              </span>
                            </div>
                            <p className="text-[10px] text-zinc-600 mt-0.5">{t("creditCardSummary.futureInstallmentsHint")}</p>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400">{t("creditCardSummary.cardBill")}</span>
                    <span className="text-xs text-zinc-500">{t("creditCardSummary.noData")}</span>
                  </div>
                )}
                {/* Botão para definir datas se nenhuma configurada */}
                {!isEditing && card.billClosingDay == null && card.billDueDay == null && (
                  <button
                    onClick={() => startEditing(card)}
                    className="flex items-center gap-1.5 text-xs text-primary-400 hover:text-primary-300 transition-colors"
                  >
                    <Settings2 className="w-3 h-3" />
                    {t("creditCardSummary.setDates")}
                  </button>
                )}
              </div>

              {/* Fechamento / Vencimento (informativo + lembrete) */}
              {isEditing ? (
                <div className="p-2.5 rounded-lg bg-surface-card/60 border border-zinc-700/50 space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <label className="text-[10px] text-zinc-500 uppercase tracking-wider">{t("creditCardSummary.closingDay")}</label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={editClosingDay}
                        onChange={(e) => setEditClosingDay(e.target.value)}
                        placeholder="—"
                        className="w-full h-7 px-2 text-xs text-center rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500"
                        autoFocus
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-[10px] text-zinc-500 uppercase tracking-wider">{t("creditCardSummary.dueDay")}</label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={editDueDay}
                        onChange={(e) => setEditDueDay(e.target.value)}
                        placeholder="—"
                        className="w-full h-7 px-2 text-xs text-center rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveDays(card.id);
                          if (e.key === "Escape") { setEditingId(null); setEditDueDay(""); setEditClosingDay(""); }
                        }}
                      />
                    </div>
                    <div className="flex items-end gap-1 pb-0.5">
                      <button
                        onClick={() => handleSaveDays(card.id)}
                        disabled={saving}
                        className="p-1 rounded hover:bg-green-900/30 transition-colors"
                        title={tc("save")}
                      >
                        <Check className="w-4 h-4 text-green-400" />
                      </button>
                      <button
                        onClick={() => { setEditingId(null); setEditDueDay(""); setEditClosingDay(""); }}
                        className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                        title={tc("cancel")}
                      >
                        <X className="w-4 h-4 text-zinc-500" />
                      </button>
                    </div>
                  </div>
                  {(card.billClosingDay != null || card.billDueDay != null) && (
                    <button
                      onClick={() => handleClearDays(card.id)}
                      disabled={saving}
                      className="flex items-center gap-1 text-[10px] text-red-400/70 hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      {t("creditCardSummary.clearDates")}
                    </button>
                  )}
                </div>
              ) : (card.billClosingDay != null || card.billDueDay != null) ? (
                <div className="p-2 rounded-lg bg-surface-card/40 border border-zinc-800/50 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5 text-zinc-500" />
                      <span className="text-xs text-zinc-400">
                        {card.billClosingDay != null && t("creditCardSummary.closesOn", { day: card.billClosingDay })}
                        {card.billClosingDay != null && card.billDueDay != null && " · "}
                        {card.billDueDay != null && t("creditCardSummary.dueOn", { day: card.billDueDay })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {card.dueDate && diffDays !== null && (
                        <span className={cn(
                          "text-[10px] font-medium",
                          diffDays <= 3 ? "text-red-400" :
                          diffDays <= 7 ? "text-yellow-400" :
                          "text-zinc-500"
                        )}>
                          {diffDays === 0 ? t("creditCardSummary.dueToday") :
                           diffDays === 1 ? t("creditCardSummary.dueTomorrow") :
                           diffDays < 0 ? t("creditCardSummary.overdue") :
                           t("creditCardSummary.dueInDays", { days: diffDays })}
                        </span>
                      )}
                      <button
                        onClick={() => startEditing(card)}
                        className="text-[10px] text-zinc-600 hover:text-zinc-400 transition-colors"
                      >
                        {t("creditCardSummary.edit")}
                      </button>
                    </div>
                  </div>
                  {/* Lembrete de vencimento (futuro: notificação WhatsApp) */}
                  {card.billDueDay != null && (
                    <button
                      className="flex items-center gap-1.5 text-[10px] text-yellow-500/60 hover:text-yellow-400 transition-colors cursor-default"
                      title={t("creditCardSummary.remindTooltip")}
                    >
                      <Bell className="w-3 h-3" />
                      <span>{t("creditCardSummary.remindMe")}</span>
                    </button>
                  )}
                </div>
              ) : null}

              {/* Utilization Bar */}
              {card.creditLimit > 0 && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-400">{t("creditCardSummary.utilization")}</span>
                      <span className={cn("font-medium", utilizationTextColor)}>
                        {utilization.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-2 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all duration-500", utilizationColor)}
                        style={{ width: `${Math.min(100, utilization)}%` }}
                      />
                    </div>
                  </div>

                  {/* Limit Details */}
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div>
                      <p className="text-xs text-zinc-500">{t("creditCardSummary.totalLimit")}</p>
                      <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                        {formatCurrency(card.creditLimit)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-zinc-500">{t("creditCardSummary.available")}</p>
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
