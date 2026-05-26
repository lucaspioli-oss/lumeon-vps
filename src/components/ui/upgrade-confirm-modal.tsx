"use client";

import { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { cn } from "@/lib/utils";
import { X, ArrowRight, Calendar, CreditCard, AlertCircle } from "lucide-react";
import { Button } from "./button";

interface UpgradeConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  loading?: boolean;
  currentPlan: string;          // "monthly" | "quarterly" | "annual"
  newPlan: string;              // "quarterly" | "annual"
  priceCents: number;           // valor que vai ser cobrado
  renewsAt: string;             // ISO date
  cardBrand?: string | null;    // ex: "visa"
  cardLast4?: string | null;    // ex: "1899"
}

// Equivalente mensal por plano — valores em BRL, idioma-independentes.
const PLAN_MONTHLY_EQUIV: Record<string, string> = {
  monthly: "R$29,90/mês",
  quarterly: "R$24,90/mês",
  annual: "R$19,90/mês",
};

function formatBRL(cents: number, locale: string) {
  return (cents / 100).toLocaleString(locale, {
    style: "currency",
    currency: "BRL",
  });
}

function formatDate(iso: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function UpgradeConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  loading = false,
  currentPlan,
  newPlan,
  priceCents,
  renewsAt,
  cardBrand,
  cardLast4,
}: UpgradeConfirmModalProps) {
  const t = useTranslations("ui");
  const locale = useLocale();
  const [show, setShow] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const planLabel = (plan: string) =>
    ({ monthly: t("upgradeConfirm.planMonthly"), quarterly: t("upgradeConfirm.planQuarterly"), annual: t("upgradeConfirm.planAnnual") })[plan] ?? plan;
  const planInterval = (plan: string) =>
    ({ monthly: t("upgradeConfirm.intervalMonthly"), quarterly: t("upgradeConfirm.intervalQuarterly"), annual: t("upgradeConfirm.intervalAnnual") })[plan] ?? "";

  useEffect(() => {
    if (isOpen) {
      setShow(true);
      setConfirmed(false);
    } else {
      setShow(false);
    }
  }, [isOpen]);

  if (!isOpen && !show) return null;

  const priceLabel = formatBRL(priceCents, locale);
  const dateLabel = formatDate(renewsAt, locale);
  const cardLabel = cardBrand && cardLast4
    ? t("upgradeConfirm.cardFormat", { brand: cardBrand.toUpperCase(), last4: cardLast4 })
    : t("upgradeConfirm.registeredCard");

  return (
    <div
      className={cn(
        "fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm transition-opacity duration-300 p-4",
        show ? "opacity-100" : "opacity-0"
      )}
      onClick={loading ? undefined : onClose}
    >
      <div
        className={cn(
          "relative bg-gradient-to-br from-[#0F172A] via-primary-900/20 to-[#0F172A] border-2 border-primary-500/50",
          "rounded-2xl p-6 max-w-md w-full shadow-2xl shadow-primary-500/20 max-h-[90vh] overflow-y-auto",
          "animate-in zoom-in-95 duration-300"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          disabled={loading}
          className="absolute top-4 right-4 p-2 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-40"
        >
          <X className="w-5 h-5 text-zinc-400" />
        </button>

        <h2 className="text-xl font-bold text-white mb-1">{t("upgradeConfirm.title")}</h2>
        <p className="text-sm text-zinc-400 mb-5">
          {t("upgradeConfirm.subtitle")}
        </p>

        {/* Plano atual → novo */}
        <div className="flex items-center justify-between gap-3 mb-4 p-4 rounded-xl bg-surface-base/60 border border-slate-700/60">
          <div className="flex-1 text-left">
            <p className="text-[10px] uppercase tracking-wide text-zinc-500 mb-0.5">{t("upgradeConfirm.current")}</p>
            <p className="text-sm font-semibold text-zinc-300">{planLabel(currentPlan)}</p>
            <p className="text-[11px] text-zinc-500">{PLAN_MONTHLY_EQUIV[currentPlan]}</p>
          </div>
          <ArrowRight className="w-4 h-4 text-primary-400 shrink-0" />
          <div className="flex-1 text-right">
            <p className="text-[10px] uppercase tracking-wide text-primary-400 mb-0.5">{t("upgradeConfirm.new")}</p>
            <p className="text-sm font-bold text-white">{planLabel(newPlan)}</p>
            <p className="text-[11px] text-primary-300">{PLAN_MONTHLY_EQUIV[newPlan]}</p>
          </div>
        </div>

        {/* Quanto e quando */}
        <div className="space-y-2.5 mb-5">
          <div className="flex items-start gap-3 p-3 rounded-lg bg-primary-500/10 border border-primary-500/30">
            <CreditCard className="w-4 h-4 text-primary-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-[11px] text-zinc-400">{t("upgradeConfirm.willBeCharged")}</p>
              <p className="text-lg font-bold text-white leading-tight">
                {priceLabel}{" "}
                <span className="text-xs font-normal text-zinc-400">
                  {planInterval(newPlan)}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-lg bg-surface-base/60 border border-slate-700/60">
            <Calendar className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-[11px] text-zinc-400">{t("upgradeConfirm.chargeDate")}</p>
              <p className="text-sm font-semibold text-white">{dateLabel}</p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                {t("upgradeConfirm.autoChargeOn", { card: cardLabel })}
              </p>
            </div>
          </div>
        </div>

        {/* Avisos */}
        <div className="flex items-start gap-2 p-3 mb-5 rounded-lg bg-amber-500/5 border border-amber-500/20">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-[11px] text-amber-200/80 leading-relaxed">
            {t("upgradeConfirm.warning")}
          </div>
        </div>

        {/* Checkbox de confirmação */}
        <label className="flex items-start gap-3 p-3 mb-5 rounded-lg bg-surface-base/40 border border-slate-700/60 cursor-pointer hover:bg-surface-base/60 transition-colors">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            disabled={loading}
            className="mt-0.5 w-4 h-4 rounded border-zinc-600 bg-surface-base text-primary-500 focus:ring-primary-500 focus:ring-offset-0 shrink-0 cursor-pointer"
          />
          <span className="text-[12px] text-zinc-300 leading-relaxed select-none">
            {t.rich("upgradeConfirm.confirmCheckbox", {
              price: priceLabel,
              date: dateLabel,
              strong: (chunks) => <strong className="text-white">{chunks}</strong>,
            })}
          </span>
        </label>

        {/* Buttons */}
        <div className="space-y-2">
          <Button
            onClick={onConfirm}
            disabled={!confirmed || loading}
            className="w-full bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 text-white font-semibold py-3 glow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loading ? t("upgradeConfirm.scheduling") : t("upgradeConfirm.confirmUpgrade")}
          </Button>
          <button
            onClick={onClose}
            disabled={loading}
            className="w-full py-2.5 text-sm text-zinc-400 hover:text-zinc-300 transition-colors font-medium disabled:opacity-40"
          >
            {t("upgradeConfirm.cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
