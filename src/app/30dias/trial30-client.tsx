"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Gift, Check } from "lucide-react"

const BENEFITS = [
  "Acesso completo ao Lumeon Pro por 30 dias, sem pagar nada agora",
  "Depois R$ 29,90/mês — cancele quando quiser, direto no app",
  "Hábitos, finanças, treinos, estudos e tudo mais, sem limites",
]

export function Trial30Card() {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")

  const handleStart = async () => {
    setIsLoading(true)
    setError("")
    try {
      const res = await fetch("/api/stripe/embedded-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: "monthly",
          trial: true,
          trialDays: 30,
          hosted: true,
          lpPage: "trial30",
          lpPath: "/30dias",
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.url) {
        setError(data.error === "already_subscribed" ? "Você já tem uma assinatura ativa." : "Não foi possível abrir o checkout. Tente novamente.")
        return
      }
      window.location.href = data.url
    } catch {
      setError("Erro de conexão. Tente novamente.")
      setIsLoading(false)
    }
  }

  return (
    <Card className="w-full max-w-md p-8">
      <div className="flex flex-col items-center text-center mb-6">
        <div className="w-14 h-14 rounded-full bg-primary-600/15 flex items-center justify-center mb-4">
          <Gift size={28} className="text-primary-600" />
        </div>
        <p className="text-sm font-medium text-primary-600 uppercase tracking-wide mb-2">Convite especial</p>
        <h1 className="text-2xl font-bold leading-tight">30 dias grátis do Lumeon Pro</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-2">
          Você recebeu um mês inteiro pra testar tudo — sem cobrança hoje.
        </p>
      </div>

      <ul className="space-y-3 mb-8">
        {BENEFITS.map((benefit) => (
          <li key={benefit} className="flex items-start gap-3 text-sm text-zinc-700 dark:text-zinc-300">
            <Check size={18} className="text-green-500 shrink-0 mt-0.5" />
            <span>{benefit}</span>
          </li>
        ))}
      </ul>

      {error && <p className="text-sm text-red-500 text-center mb-4">{error}</p>}

      <Button variant="primary" size="lg" className="w-full" loading={isLoading} onClick={handleStart}>
        {!isLoading && <Gift size={18} className="mr-2" />}
        {isLoading ? "Abrindo checkout…" : "Começar 30 dias grátis"}
      </Button>

      <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center mt-4">
        Sem cobrança nos primeiros 30 dias. Pagamento seguro via Stripe.
      </p>
    </Card>
  )
}
