"use client"

import { useEffect, useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Clock, CheckCircle2, XCircle, RefreshCw } from "lucide-react"

interface FamilyUser {
  id: string
  name: string | null
  email: string
  familyApprovalStatus: "pending" | "approved" | "rejected" | null
  familyApprovedAt: string | null
  planExpiresAt: string | null
  createdAt: string
}

interface Props {
  secret: string
}

export function FamilyAdminPanel({ secret }: Props) {
  const [users, setUsers] = useState<FamilyUser[]>([])
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)
  const [acting, setActing] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/familia/admin/list?secret=${encodeURIComponent(secret)}`, { cache: "no-store" })
      if (res.status === 403) { setDenied(true); return }
      const data = await res.json()
      setUsers(data.users || [])
      setDenied(false)
    } catch {
      // silencioso; o usuário pode tentar atualizar
    } finally {
      setLoading(false)
    }
  }, [secret])

  useEffect(() => { load() }, [load])

  const decide = async (userId: string, action: "approve" | "reject") => {
    if (action === "reject" && !confirm("Recusar este pedido de acesso?")) return
    setActing(userId)
    try {
      const res = await fetch("/api/familia/admin/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret, userId, action }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        alert(data.error || "Não foi possível concluir a ação.")
        return
      }
      await load()
    } catch {
      alert("Erro de conexão. Tente novamente.")
    } finally {
      setActing(null)
    }
  }

  if (denied) {
    return (
      <Card className="w-full max-w-2xl p-8 bg-surface-card/80 border-slate-700/60 text-center">
        <XCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
        <h1 className="text-xl font-bold text-white">Link de aprovação inválido</h1>
        <p className="text-zinc-400 mt-2">Este link não confere. Use o link de aprovação correto.</p>
      </Card>
    )
  }

  const pending = users.filter(u => u.familyApprovalStatus === "pending")
  const others = users.filter(u => u.familyApprovalStatus !== "pending")

  const fmtDate = (s: string | null) =>
    s ? new Date(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—"

  return (
    <Card className="w-full max-w-2xl p-6 sm:p-8 bg-surface-card/80 border-slate-700/60">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Acessos de teste — família</h1>
          <p className="text-zinc-400 text-sm">Aprove quem pode usar o Lumeon de graça.</p>
        </div>
        <button onClick={load} className="p-2 text-zinc-400 hover:text-white transition-colors" title="Atualizar">
          <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Pendentes */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-3">
          <Clock className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-amber-400 uppercase tracking-wide">
            Aguardando aprovação ({pending.length})
          </h2>
        </div>
        {pending.length === 0 ? (
          <p className="text-zinc-500 text-sm">Nenhum pedido pendente. 🎉</p>
        ) : (
          <div className="space-y-3">
            {pending.map(u => (
              <div key={u.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-base/60 border border-slate-700/40">
                <div className="min-w-0">
                  <p className="text-white font-medium truncate">{u.name || "(sem nome)"}</p>
                  <p className="text-zinc-400 text-sm truncate">{u.email}</p>
                  <p className="text-zinc-600 text-xs mt-0.5">Pediu em {fmtDate(u.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="primary" size="sm" onClick={() => decide(u.id, "approve")} disabled={acting === u.id}>
                    Aprovar
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => decide(u.id, "reject")} disabled={acting === u.id}>
                    Recusar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Já decididos */}
      {others.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-zinc-500 uppercase tracking-wide mb-3">Histórico</h2>
          <div className="space-y-2">
            {others.map(u => (
              <div key={u.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-base/30 border border-slate-700/20">
                <div className="min-w-0">
                  <p className="text-zinc-200 text-sm truncate">{u.name || "(sem nome)"} · <span className="text-zinc-500">{u.email}</span></p>
                  {u.familyApprovalStatus === "approved" && (
                    <p className="text-zinc-600 text-xs">Liberado · expira em {fmtDate(u.planExpiresAt)}</p>
                  )}
                </div>
                {u.familyApprovalStatus === "approved" ? (
                  <span className="flex items-center gap-1 text-green-400 text-xs shrink-0">
                    <CheckCircle2 className="w-4 h-4" /> Liberado
                  </span>
                ) : (
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="flex items-center gap-1 text-red-400 text-xs">
                      <XCircle className="w-4 h-4" /> Recusado
                    </span>
                    <Button variant="secondary" size="sm" onClick={() => decide(u.id, "approve")} disabled={acting === u.id}>
                      Liberar
                    </Button>
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}
