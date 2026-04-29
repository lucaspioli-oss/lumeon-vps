"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { CreditCard, Check, Sparkles, ArrowRight, Zap, Clock, MessageCircle, XCircle } from "lucide-react";

type PlanStatus = {
  plan: string | null;
  status: string | null;
  expiresAt: string | null;
  active: boolean;
  pendingPlan?: string | null;
  renewsAt?: string | null;
};

const PLANS = [
  { key: "monthly" as const,   label: "Mensal",     price: "R$29,90", per: "/mês", badge: "Trial grátis", badgeColor: "bg-green-500", full: "R$29,90/mês",             saving: null },
  { key: "quarterly" as const, label: "Trimestral", price: "R$24,90", per: "/mês", badge: "-17%",         badgeColor: "bg-green-500", full: "R$74,90 a cada 3 meses",  saving: "Economize R$15" },
  { key: "annual" as const,    label: "Anual",      price: "R$19,90", per: "/mês", badge: "-33%",         badgeColor: "bg-yellow-500", full: "R$238,80/ano",            saving: "Economize R$120" },
];

const FEATURES = [
  "Todos os 12 módulos",
  "IA para nutrição e finanças",
  "Open Finance — conecte seu banco",
  "Gamificação com XP, coins e níveis",
  "WhatsApp copiloto integrado",
  "Quarto 3D e colecionáveis",
  "Cancele quando quiser",
];

export default function AssinaturaPage() {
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
        setActionError(data.error || "Erro ao criar sessão. Tente novamente.");
        setActionLoading(false);
      }
    } catch {
      setActionError("Erro de conexão. Tente novamente.");
      setActionLoading(false);
    }
  }, [billingCycle]);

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
        setActionError(data.error || "Erro ao fazer upgrade. Tente novamente.");
        setActionLoading(false);
      }
    } catch {
      setActionError("Erro de conexão. Tente novamente.");
      setActionLoading(false);
    }
  }, [billingCycle, fetchStatus, router]);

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
            <p className="text-white font-semibold">Ativando sua assinatura...</p>
            <p className="text-sm text-[#8A8F98] mt-1">Isso pode levar alguns segundos.</p>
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
        <p className="text-white text-xl font-bold">Upgrade realizado!</p>
        <p className="text-sm text-[#8A8F98]">Redirecionando para o app...</p>
      </div>
    );
  }

  const isTrialing = planStatus?.status === "trialing";
  const isActive = planStatus?.active;
  const canUpgrade = isTrialing || isActive;

  // Dias restantes de trial
  const trialDaysLeft = isTrialing && planStatus?.expiresAt
    ? Math.max(0, Math.ceil((new Date(planStatus.expiresAt).getTime() - Date.now()) / 86400000))
    : null;

  // Planos disponíveis para upgrade
  // - Trial ou vindo de email (?plan=X): todos os planos
  // - Ativo sem planParam: só planos superiores ao atual
  const planOrder = ["monthly", "quarterly", "annual"];
  const currentPlanIndex = planOrder.indexOf(planStatus?.plan || "");
  const availablePlans = (isTrialing || !!planParam)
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
            <h1 className="text-xl font-bold text-white mb-1">Você está no trial gratuito</h1>
            {trialDaysLeft !== null && (
              <p className="text-sm text-primary-300 font-medium mb-2">
                {trialDaysLeft === 0 ? "Último dia de trial!" : `${trialDaysLeft} ${trialDaysLeft === 1 ? "dia restante" : "dias restantes"}`}
              </p>
            )}
            <p className="text-sm text-[#8A8F98]">
              Ative seu plano agora para liberar o Open Finance e garantir acesso completo.
            </p>
          </div>
        )}

        {isActive && !isTrialing && (
          <div className="rounded-2xl border border-green-500/30 bg-green-500/5 p-5 text-center mb-8">
            <p className="text-sm text-green-400 font-semibold mb-1">
              Plano {planStatus?.plan === "monthly" ? "Mensal" : planStatus?.plan === "quarterly" ? "Trimestral" : "Anual"} ativo
            </p>
            <p className="text-xs text-[#8A8F98]">
              {availablePlans.length > 0
                ? "Faça upgrade para um plano com mais economia."
                : "Você já está no melhor plano disponível."}
            </p>
          </div>
        )}

        {!canUpgrade && (
          <div className={cn(
            "rounded-2xl border p-6 text-center mb-8",
            planStatus?.status === "past_due"  ? "text-yellow-400 border-yellow-500/30 bg-yellow-500/5"
            : planStatus?.status === "disputed" ? "text-orange-400 border-orange-500/30 bg-orange-500/5"
            : "text-red-400 border-red-500/30 bg-red-500/5",
          )}>
            <CreditCard className="w-10 h-10 mx-auto mb-3 opacity-70" />
            <h1 className="text-xl font-bold mb-2">
              {planStatus?.status === "canceled"  ? "Sua assinatura foi cancelada"
              : planStatus?.status === "expired"   ? "Sua assinatura expirou"
              : planStatus?.status === "past_due"  ? "Pagamento pendente"
              : planStatus?.status === "refunded"  ? "Sua compra foi reembolsada"
              : planStatus?.status === "disputed"  ? "Acesso suspenso"
              : "Você ainda não tem um plano ativo"}
            </h1>
            <p className="text-sm text-[#8A8F98]">
              {planStatus?.status === "past_due"  ? "Atualize seu método de pagamento para continuar usando o Lumeon."
              : planStatus?.status === "refunded"  ? "O reembolso foi processado. Assine novamente para continuar."
              : planStatus?.status === "disputed"  ? "Há uma contestação em aberto. Entre em contato pelo suporte."
              : "Assine para ter acesso a todos os módulos do Lumeon."}
            </p>
            {planStatus?.expiresAt && planStatus.status === "canceled" && (
              <p className="text-xs text-[#8A8F98] mt-2">
                Acesso até: {new Date(planStatus.expiresAt).toLocaleDateString("pt-BR")}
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
            {portalLoading ? "Abrindo..." : "Atualizar método de pagamento"}
          </button>
        )}

        {/* Seletor de plano */}
        {(canUpgrade || !planStatus?.active) && (availablePlans.length > 0 || !canUpgrade) && (
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-center mb-4">
              {isTrialing ? "Escolha seu plano" : isActive ? "Fazer upgrade" : planStatus?.status === "canceled" || planStatus?.status === "expired" ? "Renovar assinatura" : "Escolha seu plano"}
            </h2>

            <div className="flex gap-2 mb-6">
              {(canUpgrade ? availablePlans : PLANS).map(({ key, label, price, per, badge, badgeColor }) => {
                // Para trialing: remove badge "Trial grátis" do mensal, nenhum card fica desabilitado
                const displayBadge = isTrialing && key === "monthly" ? null : badge;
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
                    <p className="text-xs text-[#8A8F98] mb-1">{label}</p>
                    <p className="text-sm font-bold">{price}</p>
                    <p className="text-[10px] text-[#8A8F98]">{per}</p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 mb-6">
              {FEATURES.map((item) => (
                <div key={item} className="flex items-center gap-2 text-sm text-[#8A8F98]">
                  <Check size={14} className="text-green-400 shrink-0" />
                  {item}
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
                "Processando..."
              ) : canUpgrade ? (
                <>
                  <Zap size={18} />
                  {isTrialing ? "Ativar plano agora" : "Upgrade imediato"}
                  <ArrowRight size={18} />
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  {planStatus?.status === "canceled" || planStatus?.status === "expired" ? "Renovar assinatura" : "Assinar agora"}
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <p className="text-center text-xs text-[#8A8F98] mt-3">
              {isTrialing
                ? billingCycle === "quarterly"
                  ? "R$74,90 cobrado agora. Trial encerrado imediatamente. Cancele quando quiser."
                  : billingCycle === "annual"
                  ? "R$238,80 cobrado agora. Trial encerrado imediatamente. Cancele quando quiser."
                  : "R$29,90 cobrado agora. Trial encerrado imediatamente. Cancele quando quiser."
                : billingCycle === "quarterly"
                ? "R$74,90 cobrado a cada 3 meses. Cancele quando quiser."
                : billingCycle === "annual"
                ? "R$238,80 cobrado anualmente. Cancele quando quiser."
                : "R$29,90/mês. Cancele quando quiser."}
            </p>

            {actionError && (
              <p className="text-center text-xs text-red-400 mt-2">{actionError}</p>
            )}
          </div>
        )}

        {/* Cancelar assinatura (orientação via WhatsApp) */}
        {isActive && (
          <button
            onClick={() => setShowCancelModal(true)}
            className="w-full mb-4 py-3 px-4 rounded-xl bg-surface-card border border-slate-700/60 text-[#8A8F98] text-sm hover:border-slate-600 hover:text-white transition-colors"
          >
            Cancelar assinatura
          </button>
        )}

        {/* Footer */}
        <div className="flex items-center justify-center pt-4 border-t border-slate-700/30">
          <button
            onClick={() => router.push("/dash")}
            className="flex items-center gap-1.5 text-sm text-[#8A8F98] hover:text-white transition-colors"
          >
            <ArrowRight size={14} className="rotate-180" />
            Voltar ao app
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
              <h3 className="text-base font-semibold text-zinc-100">Cancelar assinatura</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Para cancelar, envie uma mensagem no WhatsApp do suporte informando o e-mail da sua conta.
              </p>
            </div>

            {userEmail && (
              <div className="rounded-xl bg-zinc-800/50 border border-zinc-700/40 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500 mb-0.5">E-mail da sua conta</p>
                <p className="text-sm font-medium text-zinc-100 break-all">{userEmail}</p>
              </div>
            )}

            <a
              href={`https://wa.me/5511940887781?text=${encodeURIComponent(
                `Olá! Gostaria de cancelar minha assinatura do Lumeon.\nE-mail da conta: ${userEmail ?? ""}`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Abrir WhatsApp do suporte
            </a>

            <button
              onClick={() => setShowCancelModal(false)}
              className="w-full py-2.5 rounded-xl bg-zinc-800/60 border border-zinc-700/50 text-sm text-zinc-400 hover:text-zinc-200 hover:border-zinc-600 transition-colors"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
