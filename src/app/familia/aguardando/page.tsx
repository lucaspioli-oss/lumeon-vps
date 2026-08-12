"use client"

import { useEffect, useState, useCallback } from "react"
import { signOut } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Clock, CheckCircle2, XCircle, Loader2 } from "lucide-react"

type Status = "pending" | "approved" | "rejected" | "unknown"

export default function AguardandoPage() {
  const [status, setStatus] = useState<Status>("pending")
  const [checking, setChecking] = useState(false)

  const check = useCallback(async () => {
    setChecking(true)
    try {
      const res = await fetch("/api/familia/me-status", { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        if (data.status === "approved") setStatus("approved")
        else if (data.status === "rejected") setStatus("rejected")
        else if (data.status === "pending") setStatus("pending")
        else setStatus("unknown")
      }
    } catch {
      // mantém estado atual em caso de falha de rede
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    check()
    const id = setInterval(check, 12000)
    return () => clearInterval(id)
  }, [check])

  // Ao ser liberado, desloga e manda relogar: o novo login gera um token já
  // com o acesso ativo, levando direto ao onboarding/tutorial sem loop.
  useEffect(() => {
    if (status === "approved") {
      const t = setTimeout(() => {
        signOut({ redirectTo: "/login?liberado=1" }).catch(() => {
          window.location.href = "/login?liberado=1"
        })
      }, 1500)
      return () => clearTimeout(t)
    }
  }, [status])

  return (
    <div className="min-h-screen bg-gradient-to-br from-surface-base via-surface-card to-surface-base flex items-center justify-center px-4">
      <Card className="w-full max-w-md p-8 bg-surface-card/80 border-slate-700/60 text-center space-y-4">
        {status === "approved" ? (
          <>
            <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8 text-green-400" />
            </div>
            <h1 className="text-2xl font-bold text-white">Acesso liberado! 🎉</h1>
            <p className="text-zinc-400">Redirecionando para você entrar...</p>
            <Loader2 className="w-5 h-5 text-primary-400 animate-spin mx-auto" />
          </>
        ) : status === "rejected" ? (
          <>
            <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mx-auto">
              <XCircle className="w-8 h-8 text-red-400" />
            </div>
            <h1 className="text-2xl font-bold text-white">Acesso não liberado</h1>
            <p className="text-zinc-400">Seu pedido de teste não foi aprovado. Em caso de dúvida, fale com quem te enviou o convite.</p>
            <Button variant="secondary" size="lg" className="w-full" onClick={() => signOut({ redirectTo: "/login" })}>
              Sair
            </Button>
          </>
        ) : (
          <>
            <div className="w-16 h-16 rounded-full bg-amber-500/20 flex items-center justify-center mx-auto">
              <Clock className="w-8 h-8 text-amber-400" />
            </div>
            <h1 className="text-2xl font-bold text-white">Aguardando liberação</h1>
            <p className="text-zinc-400">
              Sua conta de teste está em análise. Assim que for liberada, esta tela atualiza sozinha e leva você para dentro do app.
            </p>
            <Button variant="primary" size="lg" className="w-full" onClick={check} disabled={checking}>
              {checking ? "Verificando..." : "Verificar agora"}
            </Button>
            <button
              onClick={() => signOut({ redirectTo: "/login" })}
              className="text-zinc-500 hover:text-zinc-300 text-sm transition-colors"
            >
              Sair
            </button>
          </>
        )}
      </Card>
    </div>
  )
}
