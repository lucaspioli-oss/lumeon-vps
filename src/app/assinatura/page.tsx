"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations, useLocale } from "next-intl";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { CreditCard, Check, Sparkles, ArrowRight, Zap, Clock, MessageCircle, XCircle, Gift } from "lucide-react";

type PlanStatus = {
  plan: string | null;
  status: string | null;
  expiresAt: string | null;
  active: boolean;
  pendingPlan?: string | null;
  renewsAt?: string | null;
  courtesy?: boolean;
};

const PLANS = [
  { key: "monthly" as const,   labelKey: "plans.monthlyLabel",   price: "R$29,90", badge: "",     badgeColor: "bg-green-500" },
  { key: "quarterly" as const, labelKey: "plans.quarterlyLabel", price: "R$24,90", badge: "-17%", badgeColor: "bg-green-500" },
  { key: "annual" as const,    labelKey: "plans.annualLabel",    price: "R$19,90", badge: "-33%", badgeColor: "bg-yellow-500" },
];

const FEATURE_KEYS = [
  "features.modules",
  "features.ai",
  "features.openFinance",
  "features.gamification",
  "features.whatsapp",
  "features.room",
  "features.cancel",
];

export default function AssinaturaPage() {
  const t = useTranslations("subscription");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isCheckoutSuccess = searchParams.get("checkout") === "success";
  const planParam = searchParams.get("plan") as "monthly" | "quarterly" | "annual" | null;

  const [planStatus, setPlanStatus] = useState<PlanStatus | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "quarterly" | "annual">(planParam || "monthly");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [waitingActivation, setWaitingActivation] = useState(isCheckoutSuccess);
  const [upgradeSuccess, setUpgradeSuccess] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval>>();

  const fetchStatus = useCallback(() =>
    fetch("/api/stripe/status")
      .then((r) => r.json())
      .then((data) => { setPlanStatus(data); return data; })
      .catch(() => null),
  []);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((s) => setUserEmail(s?.user?.email ?? null))
      .catch(() => {});

    fetchStatus().finally(() => setLoading(false));

    if (isCheckoutSuccess) {
      pollRef.current = setInterval(() => {
        fetchStatus().then((data) => {
          if (data?.active || data?.status === "trialing") {
            if (pollRef.current) clearInterval(pollRef.current);
            setWaitingActivation(false);
            router.replace("/dash");
          }
        });
      }, 2000);
      setTimeout(() => {
        if (pollRef.current) clearInterval(pollRef.current);
        setWaitingActivation(false);
      }, 30000);
    }

    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [router, isCheckoutSuccess, fetchStatus]);

  // Checkout Stripe (para novos usuários sem assinatura)
  const handleCheckout = useCallback(async () => {
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: billingCycle }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        setActionError(data.error || t("sessionError"));
        setActionLoading(false);
      }
    } catch {
      setActionError(t("connectionError"));
      setActionLoading(false);
    }
  }, [billingCycle, t]);

  // Upgrade imediato (trial → pago ou ativo → upgrade)
  const handleUpgrade = useCallback(async () => {
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await fetch("/api/stripe/upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: billingCycle }),
      });
      const data = await res.json();
      if (data.checkout) {
        // Sem sub no Stripe — cria novo checkout
        await handleCheckout();
        return;
      }
      if (data.success) {
        setUpgradeSuccess(true);
        await fetchStatus();
        setTimeout(() => router.push("/dash"), 2000);
      } else {
        setActionError(data.error || t("upgradeError"));
        setActionLoading(false);
      }
    } catch {
      setActionError(t("connectionError"));
      setActionLoading(false);
    }
  }, [billingCycle, fetchStatus, router, handleCheckout, t]);

  const handlePortal = useCallback(async () => {
    setPortalLoading(true);
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST" });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } catch {} finally {
      setPortalLoading(false);
    }
  }, []);

  if (loading || waitingActivation) {
    return (
      <div className="min-h-screen bg-surface-base flex flex-col items-center justify-center gap-4 px-4">
        <div className="w-10 h-10 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
        {waitingActivation && (
          <div className="text-center">
            <p className="text-white font-semibold">{t("activating")}</p>
            <p className="text-sm text-[#8A8F98] mt-1">{t("activatingHint")}</p>
          </div>
        )}
      </div>
    );
  }

  if (upgradeSuccess) {
    return (
      <div className="min-h-screen bg-surface-base flex flex-col items-center justify-center gap-4 px-4">
        <div className="w-16 h-16 rounded-full bg-green-500/20 border border-green-500/40 flex items-center justify-center mb-2">
          <Check className="w-8 h-8 text-green-400" />
        </div>
        <p className="text-white text-xl font-bold">{t("upgradeDone")}</p>
        <p className="text-sm text-[#8A8F98]">{t("redirecting")}</p>
      </div>
    );
  }

  const isTrialing = planStatus?.status === "trialing";
  const isActive = planStatus?.active;
  // Cortesia não tem assinatura no Stripe: o caminho é sempre criar um checkout
  // novo (upgrade/proration não se aplica).
  const isCourtesy = planStatus?.courtesy === true;
  const canUpgrade = (isTrialing || isActive) && !isCourtesy;

  // Dias restantes de trial
  const trialDaysLeft = isTrialing && planStatus?.expiresAt
    ? Math.max(0, Math.ceil((new Date(planStatus.expiresAt).getTime() - Date.now()) / 86400000))
    : null;

  // Dias restantes de cortesia (mesma conta, banner próprio)
  const courtesyDaysLeft = isCourtesy && isActive && planStatus?.expiresAt
    ? Math.max(0, Math.ceil((new Date(planStatus.expiresAt).getTime() - Date.now()) / 86400000))
    : null;

  // Planos disponíveis para upgrade
  // - Trial ou vindo de email (?plan=X): todos os planos
  // - Ativo sem planParam: só planos superiores ao atual
  const planOrder = ["monthly", "quarterly", "annual"];
  const currentPlanIndex = planOrder.indexOf(planStatus?.plan || "");
  const availablePlans = (isTrialing || isCourtesy || !!planParam)
    ? PLANS
    : PLANS.filter((p) => planOrder.indexOf(p.key) > currentPlanIndex);

  return (
    <div className="min-h-screen bg-surface-base text-white">
      <div className="max-w-lg mx-auto px-4 py-12">

        {/* Logo */}
        <div className="text-center mb-8">
          <Image src="/logo-lumeon.png" alt="Lumeon" width={400} height={80} className="h-8 w-auto mx-auto mb-6 opacity-80" />
        </div>

        {/* Status banner */}
        {isTrialing && (
          <div className="rounded-2xl border border-primary-500/40 bg-primary-500/8 p-6 text-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-primary-500/20 flex items-center justify-center mx-auto mb-3">
              <Clock className="w-6 h-6 text-primary-400" />
            </div>
            <h1 className="text-xl font-bold text-white mb-1">{t("trialTitle")}</h1>
            {trialDaysLeft !== null && (
              <p className="text-sm text-primary-300 font-medium mb-2">
                {trialDaysLeft === 0 ? t("lastTrialDay") : t("trialDaysLeft", { days: trialDaysLeft })}
              </p>
            )}
            <p className="text-sm text-[#8A8F98]">
              {t("trialActivateHint")}
            </p>
          </div>
        )}

        {/* Cortesia ativa: acesso liberado por tempo limitado, sem cartão */}
        {isCourtesy && isActive && (
          <div className="rounded-2xl border border-primary-500/40 bg-primary-500/8 p-6 text-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-primary-500/20 flex items-center justify-center mx-auto mb-3">
              <Gift className="w-6 h-6 text-primary-400" />
            </div>
            <h1 className="text-xl font-bold text-white mb-1">{t("courtesy.activeTitle")}</h1>
            {courtesyDaysLeft !== null && (
              <p className="text-sm text-primary-300 font-medium mb-2">
                {courtesyDaysLeft === 0 ? t("courtesy.lastDay") : t("courtesy.daysLeft", { days: courtesyDaysLeft })}
              </p>
            )}
            <p className="text-sm text-[#8A8F98]">{t("courtesy.activeHint")}</p>
          </div>
        )}

        {/* Cortesia encerrada: acesso bloqueado até assinar */}
        {isCourtesy && !isActive && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-6 text-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-red-500/15 flex items-center justify-center mx-auto mb-3">
              <CreditCard className="w-6 h-6 text-red-400" />
            </div>
            <h1 className="text-xl font-bold text-red-400 mb-2">{t("courtesy.endedTitle")}</h1>
            <p className="text-sm text-[#8A8F98]">{t("courtesy.endedText")}</p>
            {planStatus?.expiresAt && (
              <p className="text-xs text-[#8A8F98] mt-2">
                {t("courtesy.endedOn", { date: new Date(planStatus.expiresAt).toLocaleDateString(locale) })}
              </p>
            )}
          </div>
        )}

        {isActive && !isTrialing && !isCourtesy && (
          <div className="rounded-2xl border border-green-500/30 bg-green-500/5 p-5 text-center mb-8">
            <p className="text-sm text-green-400 font-semibold mb-1">
              {t("activePlanLabel", { plan: planStatus?.plan === "monthly" ? t("planNames.monthly") : planStatus?.plan === "quarterly" ? t("planNames.quarterly") : t("planNames.annual") })}
            </p>
            <p className="text-xs text-[#8A8F98]">
              {availablePlans.length > 0
                ? t("upgradeForSaving")
                : t("bestPlan")}
            </p>
          </div>
        )}

        {!canUpgrade && !isCourtesy && (
          <div className={cn(
            "rounded-2xl border p-6 text-center mb-8",
            planStatus?.status === "past_due"  ? "text-yellow-400 border-yellow-500/30 bg-yellow-500/5"
            : planStatus?.status === "disputed" ? "text-orange-400 border-orange-500/30 bg-orange-500/5"
            : "text-red-400 border-red-500/30 bg-red-500/5",
          )}>
            <CreditCard className="w-10 h-10 mx-auto mb-3 opacity-70" />
            <h1 className="text-xl font-bold mb-2">
              {planStatus?.status === "canceled"  ? t("status.canceledTitle")
              : planStatus?.status === "expired"   ? t("status.expiredTitle")
              : planStatus?.status === "past_due"  ? t("status.pastDueTitle")
              : planStatus?.status === "refunded"  ? t("status.refundedTitle")
              : planStatus?.status === "disputed"  ? t("status.disputedTitle")
              : t("status.noPlanTitle")}
            </h1>
            <p className="text-sm text-[#8A8F98]">
              {planStatus?.status === "past_due"  ? t("status.pastDueText")
              : planStatus?.status === "refunded"  ? t("status.refundedText")
              : planStatus?.status === "disputed"  ? t("status.disputedText")
              : t("status.defaultText")}
            </p>
            {planStatus?.expiresAt && planStatus.status === "canceled" && (
              <p className="text-xs text-[#8A8F98] mt-2">
                {t("status.accessUntil", { date: new Date(planStatus.expiresAt).toLocaleDateString(locale) })}
              </p>
            )}
          </div>
        )}

        {/* Portal para past_due */}
        {planStatus?.status === "past_due" && (
          <button
            onClick={handlePortal}
            disabled={portalLoading}
            className="w-full mb-6 py-3 px-4 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 font-medium text-sm hover:bg-yellow-500/20 transition-colors disabled:opacity-50"
          >
            {portalLoading ? t("opening") : t("updatePaymentMethod")}
          </button>
        )}

        {/* Seletor de plano */}
        {(canUpgrade || isCourtesy || !planStatus?.active) && (availablePlans.length > 0 || !canUpgrade) && (
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-center mb-4">
              {isCourtesy ? t("courtesy.chooseTitle") : isTrialing ? t("chooseYourPlan") : isActive ? t("doUpgrade") : planStatus?.status === "canceled" || planStatus?.status === "expired" ? t("renewSubscription") : t("chooseYourPlan")}
            </h2>

            <div className="flex gap-2 mb-6">
              {(canUpgrade ? availablePlans : PLANS).map((plan) => {
                const { key, labelKey, price, badge, badgeColor } = plan;
                // O mensal usa o badge "Trial grátis"; os demais usam o desconto literal.
                const baseBadge = key === "monthly" ? t("plans.trialBadge") : badge;
                // Para trialing: remove badge "Trial grátis" do mensal, nenhum card fica desabilitado
                const displayBadge = (isTrialing || isCourtesy) && key === "monthly" ? null : baseBadge;
                return (
                  <button
                    key={key}
                    onClick={() => setBillingCycle(key)}
                    className={cn(
                      "flex-1 relative p-3 rounded-xl border text-center transition-all duration-200",
                      billingCycle === key
                        ? "border-primary-500 bg-primary-500/10 ring-1 ring-primary-500/50"
                        : "border-slate-700/60 bg-surface-card hover:border-primary-500/40",
                    )}
                  >
                    {displayBadge && (
                      <span className={cn("absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 text-white text-[10px] font-bold rounded-full", badgeColor)}>{displayBadge}</span>
                    )}
                    <p className="text-xs text-[#8A8F98] mb-1">{t(labelKey)}</p>
                    <p className="text-sm font-bold">{price}</p>
                    <p className="text-[10px] text-[#8A8F98]">{t("plans.perMonth")}</p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 mb-6">
              {FEATURE_KEYS.map((item) => (
                <div key={item} className="flex items-center gap-2 text-sm text-[#8A8F98]">
                  <Check size={14} className="text-green-400 shrink-0" />
                  {t(item)}
                </div>
              ))}
            </div>

            {/* Botão de ação */}
            <button
              onClick={canUpgrade ? handleUpgrade : handleCheckout}
              disabled={actionLoading}
              className={cn(
                "w-full py-3.5 px-4 rounded-xl font-semibold text-base transition-all duration-200",
                "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
                "active:scale-[0.98] flex items-center justify-center gap-2",
                actionLoading && "opacity-70 cursor-not-allowed",
              )}
            >
              {actionLoading ? (
                t("processing")
              ) : canUpgrade ? (
                <>
                  <Zap size={18} />
                  {isTrialing ? t("activatePlanNow") : t("immediateUpgrade")}
                  <ArrowRight size={18} />
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  {!isCourtesy && (planStatus?.status === "canceled" || planStatus?.status === "expired") ? t("renewSubscription") : t("subscribeNow")}
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <p className="text-center text-xs text-[#8A8F98] mt-3">
              {isTrialing
                ? billingCycle === "quarterly"
                  ? t("billingTrialQuarterly")
                  : billingCycle === "annual"
                  ? t("billingTrialAnnual")
                  : t("billingTrialMonthly")
                : billingCycle === "quarterly"
                ? t("billingQuarterly")
                : billingCycle === "annual"
                ? t("billingAnnual")
                : t("billingMonthly")}
            </p>

            {actionError && (
              <p className="text-center text-xs text-red-400 mt-2">{actionError}</p>
            )}
          </div>
        )}

        {/* Cancelar assinatura (orientação via WhatsApp) — cortesia não tem o que cancelar */}
        {isActive && !isCourtesy && (
          <button
            onClick={() => setShowCancelModal(true)}
            className="w-full mb-4 py-3 px-4 rounded-xl bg-surface-card border border-slate-700/60 text-[#8A8F98] text-sm hover:border-slate-600 hover:text-white transition-colors"
          >
            {t("cancelSubscription")}
          </button>
        )}

        {/* Footer */}
        <div className="flex items-center justify-center pt-4 border-t border-slate-700/30">
          <button
            onClick={() => router.push("/dash")}
            className="flex items-center gap-1.5 text-sm text-[#8A8F98] hover:text-white transition-colors"
          >
            <ArrowRight size={14} className="rotate-180" />
            {t("backToApp")}
          </button>
        </div>
      </div>

      {/* ── Modal de Cancelamento ── */}
      {showCancelModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setShowCancelModal(false)}
        >
          <div
            className="w-full max-w-sm bg-surface-card border border-zinc-800 rounded-2xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center space-y-2">
              <div className="mx-auto w-12 h-12 rounded-full bg-red-500/15 flex items-center justify-center">
                <XCircle className="w-6 h-6 text-red-400" />
              </div>
              <h3 className="text-base font-semibold text-zinc-100">{t("cancelModal.title")}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {t("cancelModal.text")}
              </p>
            </div>

            {userEmail && (
              <div className="rounded-xl bg-zinc-800/50 border border-zinc-700/40 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500 mb-0.5">{t("cancelModal.accountEmailLabel")}</p>
                <p className="text-sm font-medium text-zinc-100 break-all">{userEmail}</p>
              </div>
            )}

            <a
              href={`https://wa.me/5511940887781?text=${encodeURIComponent(
                t("cancelModal.whatsappMessage", { email: userEmail ?? "" }),
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              {t("cancelModal.openWhatsapp")}
            </a>

            <button
              onClick={() => setShowCancelModal(false)}
              className="w-full py-2.5 rounded-xl bg-zinc-800/60 border border-zinc-700/50 text-sm text-zinc-400 hover:text-zinc-200 hover:border-zinc-600 transition-colors"
            >
              {t("cancelModal.close")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
