"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { Card } from "@/components/ui/card";
import { Landmark, CalendarClock, AlertTriangle } from "lucide-react";

interface LoanData {
  id: string;
  productName: string;
  type: string | null;
  contractAmount: number | null;
  outstandingBalance: number | null;
  monthlyPayment: number | null;
  totalInstallments: number | null;
  paidInstallments: number | null;
  dueInstallments: number | null;
  pastDueInstallments: number | null;
  dueDate: string | null;
  CET: number | null;
  pluggyItem: { connectorName: string | null };
}

interface LoanSummaryCardProps {
  refreshKey?: number;
  valuesHidden?: boolean;
}

export function LoanSummaryCard({ refreshKey, valuesHidden }: LoanSummaryCardProps) {
  const t = useTranslations("finance");
  const intlLocale = useIntlLocale();
  const [loans, setLoans] = useState<LoanData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/pluggy/loans");
        const data = await res.json();
        setLoans(data.loans || []);
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [refreshKey]);

  const formatCurrency = (v: number) =>
    valuesHidden
      ? "R$ ••••"
      : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  const formatDate = (d: string | null) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString(intlLocale, {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    });
  };

  if (loading) {
    return (
      <Card className="p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 bg-surface-skeleton rounded w-40" />
          <div className="h-16 bg-surface-skeleton rounded" />
        </div>
      </Card>
    );
  }

  if (loans.length === 0) {
    return (
      <Card className="p-5 border border-zinc-800/50">
        <div className="flex items-center gap-2 mb-3">
          <Landmark className="w-5 h-5 text-amber-500" />
          <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("loanSummary.title")}</h3>
        </div>
        <p className="text-sm text-zinc-500 text-center py-6">
          {t("loanSummary.empty")}
        </p>
      </Card>
    );
  }

  const totalOutstanding = loans.reduce((sum, l) => sum + (l.outstandingBalance ?? 0), 0);
  const totalMonthly = loans.reduce((sum, l) => sum + (l.monthlyPayment ?? 0), 0);
  const hasOverdue = loans.some((l) => (l.pastDueInstallments ?? 0) > 0);

  return (
    <Card className="p-5 border border-amber-900/50">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Landmark className="w-5 h-5 text-amber-500" />
          <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("loanSummary.title")}</h3>
        </div>
        {hasOverdue && (
          <div className="flex items-center gap-1 text-xs text-red-400">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{t("loanSummary.overdueInstallments")}</span>
          </div>
        )}
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-3 rounded-xl bg-amber-900/20 border border-amber-800/40">
          <p className="text-[11px] text-amber-400/70 uppercase tracking-wider mb-1">{t("loanSummary.outstandingBalance")}</p>
          <p className="text-lg font-bold text-amber-400">{formatCurrency(totalOutstanding)}</p>
        </div>
        <div className="p-3 rounded-xl bg-zinc-800/50 border border-zinc-700/30">
          <p className="text-[11px] text-zinc-500 uppercase tracking-wider mb-1">{t("loanSummary.monthlyPayment")}</p>
          <p className="text-lg font-bold text-zinc-700 dark:text-zinc-200">{formatCurrency(totalMonthly)}</p>
        </div>
      </div>

      {/* Individual loans */}
      <div className="space-y-2">
        {loans.map((loan) => {
          const total = loan.totalInstallments ?? 0;
          const paid = loan.paidInstallments ?? 0;
          const overdue = loan.pastDueInstallments ?? 0;
          const progress = total > 0 ? (paid / total) * 100 : 0;

          return (
            <div
              key={loan.id}
              className="p-3 rounded-xl bg-zinc-800/30 border border-zinc-700/20"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200 truncate">{loan.productName}</p>
                  <p className="text-[11px] text-zinc-500">
                    {loan.pluggyItem.connectorName}
                    {loan.type ? ` · ${loan.type}` : ""}
                  </p>
                </div>
                {loan.outstandingBalance != null && (
                  <span className="text-sm font-semibold text-amber-400 ml-3 whitespace-nowrap">
                    {formatCurrency(loan.outstandingBalance)}
                  </span>
                )}
              </div>

              {/* Progress bar */}
              {total > 0 && (
                <div className="mb-2">
                  <div className="flex items-center justify-between text-[10px] text-zinc-500 mb-1">
                    <span>{t("loanSummary.installmentsPaid", { paid, total })}</span>
                    {overdue > 0 && (
                      <span className="text-red-400">{t("loanSummary.overdue", { count: overdue })}</span>
                    )}
                  </div>
                  <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-700 overflow-hidden flex">
                    <div
                      className="h-full bg-amber-500 rounded-l-full transition-all"
                      style={{ width: `${progress}%` }}
                    />
                    {overdue > 0 && (
                      <div
                        className="h-full bg-red-500"
                        style={{ width: `${(overdue / total) * 100}%` }}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Details row */}
              <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                {loan.monthlyPayment != null && (
                  <span>{t("loanSummary.installment")} <span className="text-zinc-600 dark:text-zinc-300">{formatCurrency(loan.monthlyPayment)}</span></span>
                )}
                {loan.dueDate && (
                  <span className="flex items-center gap-1">
                    <CalendarClock className="w-3 h-3" />
                    {t("loanSummary.dueDate", { date: formatDate(loan.dueDate) })}
                  </span>
                )}
                {loan.CET != null && (
                  <span>{t("loanSummary.cetPerYear", { value: (loan.CET * 100).toFixed(1) })}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
