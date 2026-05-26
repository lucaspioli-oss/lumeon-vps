"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Check,
  X,
  Clock,
  ExternalLink,
  Users,
  MessageSquare,
  AlertTriangle,
  ShieldCheck,
  Mail,
  Loader2,
  Send,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";

interface PendingItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  iconEmoji: string | null;
  moduleType: string;
  createdAt: string;
  createdBy: { name: string | null; email: string; username: string | null } | null;
  parent: { slug: string; name: string } | null;
}

interface ApprovedItem {
  id: string;
  slug: string;
  name: string;
  iconEmoji: string | null;
  type: string;
  moduleType: string;
  memberCount: number;
  postCount: number;
  createdBy: { name: string | null; email: string } | null;
  approvedBy: { name: string | null } | null;
}

interface RejectedItem {
  id: string;
  name: string;
  createdBy: { name: string | null; email: string } | null;
  rejectedAt: string | null;
  rejectedReason: string | null;
  rejectedBy: { name: string | null } | null;
}

interface Props {
  pending: PendingItem[];
  approved: ApprovedItem[];
  rejected: RejectedItem[];
}

type Tab = "pending" | "approved" | "rejected";

export function AdminCommunitiesClient({ pending, approved, rejected }: Props) {
  const router = useRouter();
  const intlLocale = useIntlLocale();
  const [tab, setTab] = useState<Tab>(pending.length > 0 ? "pending" : "approved");
  const [actioning, setActioning] = useState<string | null>(null);
  const [showBroadcast, setShowBroadcast] = useState(false);

  async function handleApprove(id: string) {
    if (actioning) return;
    setActioning(id);
    try {
      const res = await fetch(`/api/admin/communities/${id}/approve`, {
        method: "POST",
      });
      if (res.ok) router.refresh();
      else alert("Erro ao aprovar");
    } finally {
      setActioning(null);
    }
  }

  async function handleReject(id: string) {
    if (actioning) return;
    const reason = prompt("Motivo da rejeição (opcional):");
    if (reason === null) return;
    setActioning(id);
    try {
      const res = await fetch(`/api/admin/communities/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      if (res.ok) router.refresh();
      else alert("Erro ao rejeitar");
    } finally {
      setActioning(null);
    }
  }

  return (
    <div>
      {/* Broadcast banner */}
      <div className="mb-6 rounded-2xl border border-violet-500/40 bg-violet-500/5 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <Mail className="w-5 h-5 text-violet-300 shrink-0" />
        <div className="flex-1">
          <p className="text-sm font-semibold text-zinc-100">
            Email de lançamento
          </p>
          <p className="text-xs text-zinc-400">
            Dispara um broadcast pra todos usuários anunciando a feature.
            Recomendado fazer junto com o post no Instagram.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowBroadcast(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          Configurar disparo
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-700/60 mb-6">
        <TabButton
          active={tab === "pending"}
          onClick={() => setTab("pending")}
          badge={pending.length > 0 ? pending.length : undefined}
          urgent={pending.length > 0}
        >
          <Clock className="w-4 h-4" />
          Pendentes
        </TabButton>
        <TabButton active={tab === "approved"} onClick={() => setTab("approved")}>
          <ShieldCheck className="w-4 h-4" />
          Aprovadas ({approved.length})
        </TabButton>
        <TabButton active={tab === "rejected"} onClick={() => setTab("rejected")}>
          <X className="w-4 h-4" />
          Rejeitadas
        </TabButton>
      </div>

      {/* Content */}
      {tab === "pending" && (
        <div className="space-y-3">
          {pending.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-12 h-12" />}
              title="Nenhuma proposta pendente"
              description="Quando usuários propuserem novas subcomunidades, elas aparecerão aqui pra aprovação."
            />
          ) : (
            pending.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl bg-surface-card border border-amber-500/30 p-5"
              >
                <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                  <div className="text-4xl shrink-0">{c.iconEmoji ?? "🌐"}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h3 className="text-lg font-bold text-zinc-100">{c.name}</h3>
                      <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
                        {c.moduleType}
                      </span>
                      {c.parent && (
                        <span className="text-xs text-zinc-500">
                          → {c.parent.name}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-300 mb-3 leading-relaxed">
                      {c.description}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-zinc-500">
                      <span>
                        Por:{" "}
                        <span className="text-zinc-300">
                          {c.createdBy?.name ?? c.createdBy?.email ?? "Anônimo"}
                        </span>
                      </span>
                      <span>·</span>
                      <span>{new Date(c.createdAt).toLocaleString(intlLocale)}</span>
                      <span>·</span>
                      <span className="font-mono text-[10px]">/{c.slug}</span>
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApprove(c.id)}
                      disabled={actioning === c.id}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-sm disabled:opacity-50 transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      Aprovar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReject(c.id)}
                      disabled={actioning === c.id}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-semibold text-sm disabled:opacity-50 transition-colors"
                    >
                      <X className="w-4 h-4" />
                      Rejeitar
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "approved" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {approved.length === 0 ? (
            <EmptyState
              icon={<AlertTriangle className="w-12 h-12" />}
              title="Nenhuma comunidade aprovada"
              description="Rode o seed para criar as 8 comunidades oficiais."
            />
          ) : (
            approved.map((c) => (
              <Link
                key={c.id}
                href={`/comunidade/${c.slug}`}
                className="group flex items-center gap-3 rounded-2xl bg-surface-card border border-slate-700/60 hover:border-slate-600 p-4 transition-colors"
              >
                <div className="text-3xl">{c.iconEmoji ?? "🌐"}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <h3 className="font-semibold text-zinc-100 truncate">{c.name}</h3>
                    {c.type === "OFFICIAL" && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-primary-500/20 text-primary-300 uppercase tracking-wider">
                        Oficial
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {c.memberCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3 h-3" />
                      {c.postCount}
                    </span>
                    <span className="font-mono text-[10px]">/{c.slug}</span>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-zinc-600 group-hover:text-zinc-400 shrink-0" />
              </Link>
            ))
          )}
        </div>
      )}

      {showBroadcast && (
        <BroadcastModal onClose={() => setShowBroadcast(false)} />
      )}

      {tab === "rejected" && (
        <div className="space-y-2">
          {rejected.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="w-12 h-12" />}
              title="Nenhuma proposta rejeitada"
              description=""
            />
          ) : (
            rejected.map((c) => (
              <div
                key={c.id}
                className="rounded-xl bg-surface-card border border-slate-700/40 p-4 opacity-70"
              >
                <div className="flex items-start justify-between gap-3 mb-1">
                  <h3 className="font-semibold text-zinc-300">{c.name}</h3>
                  <span className="text-xs text-zinc-500 shrink-0">
                    {c.rejectedAt &&
                      new Date(c.rejectedAt).toLocaleDateString(intlLocale)}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mb-2">
                  Por {c.createdBy?.name ?? c.createdBy?.email ?? "Anônimo"} ·
                  Rejeitado por {c.rejectedBy?.name ?? "admin"}
                </p>
                {c.rejectedReason && (
                  <p className="text-xs text-rose-400/80 italic">
                    Motivo: {c.rejectedReason}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
  badge,
  urgent,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  badge?: number;
  urgent?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors",
        active
          ? "text-primary-400 border-primary-500"
          : "text-zinc-500 border-transparent hover:text-zinc-300",
      )}
    >
      {children}
      {badge !== undefined && (
        <span
          className={cn(
            "inline-flex items-center justify-center min-w-[20px] px-1.5 h-5 text-[10px] font-bold rounded-full",
            urgent ? "bg-amber-500 text-amber-950" : "bg-zinc-700 text-zinc-300",
          )}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="text-center py-16 col-span-full">
      <div className="text-zinc-700 mb-3 flex justify-center">{icon}</div>
      <p className="text-zinc-300 font-semibold mb-1">{title}</p>
      {description && <p className="text-sm text-zinc-500">{description}</p>}
    </div>
  );
}

function BroadcastModal({ onClose }: { onClose: () => void }) {
  const [preview, setPreview] = useState<{
    totalRecipients: number;
    sample: Array<{ email: string; name: string | null }>;
    estimatedDurationMinutes: number;
  } | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [sending, setSending] = useState<"none" | "test" | "broadcast">("none");
  const [result, setResult] = useState<{
    sent: number;
    failed: number;
    totalRecipients: number;
  } | null>(null);

  // Carrega preview
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/emails/community-launch")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setPreview(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function sendTest() {
    if (!testEmail.trim() || sending !== "none") return;
    setSending("test");
    try {
      const res = await fetch("/api/admin/emails/community-launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirm: true,
          onlyEmail: testEmail.trim().toLowerCase(),
        }),
      });
      const data = await res.json();
      if (res.ok) alert(`Email de teste enviado pra ${testEmail}`);
      else alert(data.error ?? "Erro");
    } finally {
      setSending("none");
    }
  }

  async function sendBroadcast() {
    if (!preview) return;
    if (
      !confirm(
        `Disparar email de lançamento pra ${preview.totalRecipients} usuários?\n\nVai demorar ~${preview.estimatedDurationMinutes} min. Não pode ser desfeito.`,
      )
    )
      return;
    setSending("broadcast");
    setResult(null);
    try {
      const res = await fetch("/api/admin/emails/community-launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult({
          sent: data.sent,
          failed: data.failed,
          totalRecipients: data.totalRecipients,
        });
      } else {
        alert(data.error ?? "Erro");
      }
    } finally {
      setSending("none");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-surface-card border border-violet-500/40 p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-5">
          <h3 className="text-lg font-bold text-zinc-100 inline-flex items-center gap-2">
            <Mail className="w-5 h-5 text-violet-300" />
            Email de lançamento
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={sending !== "none"}
            aria-label="Fechar"
            className="text-zinc-500 hover:text-zinc-300 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {result ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-4 text-center">
              <Check className="w-10 h-10 mx-auto mb-2 text-emerald-400" />
              <p className="text-zinc-100 font-semibold mb-1">Disparo finalizado!</p>
              <p className="text-sm text-zinc-400">
                {result.sent} de {result.totalRecipients} emails enviados.
                {result.failed > 0 && ` ${result.failed} falharam.`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full px-4 py-2.5 rounded-xl bg-surface-elevated border border-slate-700/60 text-sm font-semibold text-zinc-300"
            >
              Fechar
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface-elevated border border-slate-700/60 p-4">
              <p className="text-xs text-zinc-500 mb-1">Vai enviar pra</p>
              <p className="text-2xl font-bold text-zinc-100">
                {preview ? preview.totalRecipients.toLocaleString("pt-BR") : "..."}
                <span className="text-sm font-normal text-zinc-400 ml-2">
                  usuários
                </span>
              </p>
              {preview && (
                <p className="text-xs text-zinc-500 mt-1">
                  Duração estimada: ~{preview.estimatedDurationMinutes} min
                </p>
              )}
            </div>

            <div className="rounded-xl bg-surface-elevated border border-slate-700/60 p-4">
              <p className="text-xs font-semibold text-zinc-300 mb-2">
                Teste primeiro (recomendado)
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="seu-email@exemplo.com"
                  className="flex-1 px-3 py-2 rounded-lg bg-surface-card border border-slate-700/60 text-sm text-zinc-100"
                />
                <button
                  type="button"
                  onClick={sendTest}
                  disabled={sending !== "none" || !testEmail.trim()}
                  className="px-3 py-2 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {sending === "test" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Enviar teste
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-4">
              <div className="flex gap-2 mb-3">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <p className="text-xs text-rose-300">
                  Disparo NÃO pode ser desfeito. Confirme que está pronto pro
                  lançamento (deploy live, post Instagram preparado, grupo
                  WhatsApp ativo).
                </p>
              </div>
              <button
                type="button"
                onClick={sendBroadcast}
                disabled={sending !== "none" || !preview}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold disabled:opacity-50"
              >
                {sending === "broadcast" ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Disparando...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Disparar pra todos
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
