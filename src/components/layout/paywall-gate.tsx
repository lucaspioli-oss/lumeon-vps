"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { signOut } from "next-auth/react"
import { useTranslations } from "next-intl"
import { CreditCard, ArrowRight, Gift, LogOut } from "lucide-react"

/**
 * Popup bloqueante do paywall no web.
 *
 * Cobre o app quando o acesso não está mais válido — cortesia encerrada, trial
 * vencido, assinatura cancelada/expirada — e leva direto ao checkout da Stripe.
 * O equivalente no app mobile vem de GET /api/me/access (paywallRequired).
 *
 * Não é gate de segurança: é a barreira de produto. A autorização de dados
 * continua sendo responsabilidade das rotas de API.
 */

type Status = {
  status: string | null
  active: boolean
  expiresAt: string | null
  courtesy?: boolean
}

const EXEMPT_PATHS = new Set([
  "/assinatura",        // é onde ele resolve o pagamento
  "/cancelar-assinatura",
  "/excluir-conta",     // exclusão de conta não pode ficar atrás do paywall
  "/suporte",
  // Quem acabou de pagar entra no wizard antes do webhook gravar o plano —
  // sem esta isenção veria o paywall por alguns segundos logo após comprar.
  "/onboarding",
  "/bem-vindo",
])

export function PaywallGate({ isAdmin, pathname }: { isAdmin: boolean; pathname: string }) {
  const t = useTranslations("subscription")
  const router = useRouter()
  const [status, setStatus] = useState<Status | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const exempt = isAdmin || EXEMPT_PATHS.has(pathname)

  const check = useCallback(() => {
    fetch("/api/stripe/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setStatus(data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (exempt) return
    check()
    // Revalida ao voltar pra aba: cobre o retorno do checkout numa outra janela.
    const onFocus = () => check()
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
  }, [exempt, check])

  const handleSubscribe = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "monthly" }),
      })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
        return
      }
      setError(data.error || t("sessionError"))
    } catch {
      setError(t("connectionError"))
    }
    setLoading(false)
  }, [t])

  // Enquanto não sabe, não mostra nada (evita flash de paywall pra quem paga).
  if (exempt || !status || status.active) return null

  const isCourtesy = status.courtesy === true

  return (
    // Acima do tutorial-overlay (z-9999/10000): sem plano, o paywall vem primeiro.
    <div className="fixed inset-0 z-[10050] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-surface-card border border-zinc-800 rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="text-center space-y-3">
          <div className="mx-auto w-14 h-14 rounded-full bg-primary-500/15 flex items-center justify-center">
            {isCourtesy
              ? <Gift className="w-7 h-7 text-primary-400" />
              : <CreditCard className="w-7 h-7 text-primary-400" />}
          </div>
          <h2 className="text-lg font-bold text-zinc-100">
            {isCourtesy ? t("courtesy.endedTitle") : t("status.expiredTitle")}
          </h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            {isCourtesy ? t("courtesy.endedText") : t("status.defaultText")}
          </p>
        </div>

        <button
          onClick={handleSubscribe}
          disabled={loading}
          className="w-full py-3.5 px-4 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-base shadow-lg shadow-primary-500/25 transition-all active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-70"
        >
          {loading ? t("processing") : (<>{t("subscribeNow")}<ArrowRight size={18} /></>)}
        </button>

        <p className="text-center text-xs text-zinc-500">{t("billingMonthly")}</p>

        {error && <p className="text-center text-xs text-red-400">{error}</p>}

        <div className="flex items-center justify-between pt-1">
          <button
            onClick={() => router.push("/assinatura")}
            className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            {t("gate.seeAllPlans")}
          </button>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <LogOut size={13} />
            {t("gate.signOut")}
          </button>
        </div>
      </div>
    </div>
  )
}
