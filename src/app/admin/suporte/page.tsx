"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Headphones,
  Bug,
  RefreshCw,
  ChevronLeft,
  MessageSquare,
  CheckCircle,
  Clock,
  XCircle,
  Trash2,
  Shield,
  Send,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

interface Reply {
  id: string;
  fromAdmin: boolean;
  authorEmail: string | null;
  message: string;
  createdAt: string;
}

interface Ticket {
  id: string;
  type: string;
  title: string;
  description: string;
  category: string;
  severity: string;
  status: string;
  adminNotes: string | null;
  createdAt: string;
  user: { name: string | null; email: string };
  replies: Reply[];
}

interface Summary {
  suporteAberto: number;
  suporteTotal: number;
  bugAberto: number;
  bugTotal: number;
}

const STATUS_OPTIONS = [
  { value: "aberto", label: "Aberto", icon: MessageSquare, color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/30" },
  { value: "em_andamento", label: "Em andamento", icon: Clock, color: "text-blue-400", bg: "bg-blue-500/10 border-blue-500/30" },
  { value: "resolvido", label: "Resolvido", icon: CheckCircle, color: "text-green-400", bg: "bg-green-500/10 border-green-500/30" },
  { value: "fechado", label: "Fechado", icon: XCircle, color: "text-zinc-400", bg: "bg-zinc-500/10 border-zinc-500/30" },
];

export default function AdminSuportePage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "suporte" | "bug">("all");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  const sendReply = async (id: string) => {
    if (!replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await fetch(`/api/admin/suporte/${id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: replyText.trim() }),
      });
      const data = await res.json();
      if (data.reply) {
        setTickets(prev => prev.map(t => t.id === id ? { ...t, replies: [...t.replies, data.reply], status: t.status === "aberto" ? "em_andamento" : t.status } : t));
        setSelected(prev => prev && prev.id === id ? { ...prev, replies: [...prev.replies, data.reply], status: prev.status === "aberto" ? "em_andamento" : prev.status } : prev);
        setReplyText("");
      }
    } finally {
      setSendingReply(false);
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filter !== "all") params.set("type", filter);
    if (statusFilter) params.set("status", statusFilter);
    const res = await fetch(`/api/admin/suporte?${params}`);
    const data = await res.json();
    setTickets(data.tickets || []);
    setSummary(data.summary || null);
    setLoading(false);
  }, [filter, statusFilter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const updateStatus = async (id: string, status: string) => {
    setSaving(true);
    await fetch(`/api/admin/suporte/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setTickets(prev => prev.map(t => t.id === id ? { ...t, status } : t));
    if (selected?.id === id) setSelected(prev => prev ? { ...prev, status } : prev);
    setSaving(false);
  };

  const saveNotes = async (id: string) => {
    setSaving(true);
    await fetch(`/api/admin/suporte/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminNotes: notes }),
    });
    setTickets(prev => prev.map(t => t.id === id ? { ...t, adminNotes: notes } : t));
    if (selected?.id === id) setSelected(prev => prev ? { ...prev, adminNotes: notes } : prev);
    setSaving(false);
  };

  const deleteTicket = async (id: string) => {
    await fetch(`/api/admin/suporte/${id}`, { method: "DELETE" });
    setTickets(prev => prev.filter(t => t.id !== id));
    if (selected?.id === id) setSelected(null);
  };

  const openTicket = (ticket: Ticket) => {
    setSelected(ticket);
    setNotes(ticket.adminNotes || "");
    setReplyText("");
  };

  return (
    <div className="min-h-screen bg-[#060912] text-zinc-200">
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-zinc-800 bg-[#0B0F1A]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3 flex-wrap">
          <div className="w-9 h-9 rounded-xl bg-primary-900/30 flex items-center justify-center">
            <Shield className="w-4 h-4 text-primary-400" />
          </div>
          <h1 className="text-base font-bold text-zinc-100 flex-1">Suporte & Bugs</h1>

          {summary && (
            <div className="flex items-center gap-2">
              {summary.suporteAberto > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-primary-500/20 text-primary-300 text-xs font-semibold">
                  {summary.suporteAberto} suporte pendente{summary.suporteAberto > 1 ? "s" : ""}
                </span>
              )}
              {summary.bugAberto > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 text-xs font-semibold">
                  {summary.bugAberto} bug{summary.bugAberto > 1 ? "s" : ""} aberto{summary.bugAberto > 1 ? "s" : ""}
                </span>
              )}
            </div>
          )}

          {/* Filtros */}
          <div className="flex items-center gap-1">
            {(["all", "suporte", "bug"] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors",
                  filter === f ? "bg-primary-500/20 text-primary-300" : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
                )}
              >
                {f === "all" ? "Todos" : f === "suporte" ? "Suporte" : "Bugs"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {STATUS_OPTIONS.map(s => (
              <button
                key={s.value}
                onClick={() => setStatusFilter(statusFilter === s.value ? null : s.value)}
                className={cn(
                  "px-2 py-1 rounded-lg text-[10px] font-medium transition-colors",
                  statusFilter === s.value ? s.bg + " " + s.color : "text-zinc-600 hover:text-zinc-400"
                )}
              >
                {s.label}
              </button>
            ))}
          </div>

          <button onClick={fetchData} disabled={loading} className="p-2 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-50">
            <RefreshCw className={cn("w-4 h-4 text-zinc-400", loading && "animate-spin")} />
          </button>

          <Link href="/admin" className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:bg-zinc-700 transition-colors text-xs font-medium">
            <ChevronLeft className="w-3.5 h-3.5" />
            Admin
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-4 flex gap-4 h-[calc(100vh-60px)]">
        {/* Lista */}
        <div className={cn("flex flex-col", selected ? "w-80 shrink-0" : "flex-1")}>
          {loading ? (
            <div className="flex items-center justify-center h-40 text-zinc-500 text-sm">Carregando...</div>
          ) : tickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-3 text-zinc-500">
              <Headphones className="w-10 h-10 opacity-40" />
              <p className="text-sm">Nenhum ticket encontrado</p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-1 pr-1">
              {tickets.map(ticket => {
                const statusOpt = STATUS_OPTIONS.find(s => s.value === ticket.status);
                const StatusIcon = statusOpt?.icon || MessageSquare;
                return (
                  <button
                    key={ticket.id}
                    onClick={() => openTicket(ticket)}
                    className={cn(
                      "group w-full text-left rounded-xl border px-3 py-2.5 transition-all",
                      selected?.id === ticket.id
                        ? "border-primary-500/40 bg-primary-500/10"
                        : "border-zinc-800 bg-zinc-900/40 hover:bg-zinc-800/60"
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <div className="mt-0.5 shrink-0">
                        {ticket.type === "suporte"
                          ? <Headphones className="w-3.5 h-3.5 text-primary-400" />
                          : <Bug className="w-3.5 h-3.5 text-orange-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-100 truncate">{ticket.title}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <StatusIcon className={cn("w-3 h-3", statusOpt?.color)} />
                            <span className="text-[10px] text-zinc-600">
                              {formatDistanceToNow(new Date(ticket.createdAt), { locale: ptBR, addSuffix: true })}
                            </span>
                            <div
                              role="button"
                              onClick={(e) => { e.stopPropagation(); deleteTicket(ticket.id); }}
                              className="p-0.5 rounded hover:bg-red-500/10 text-zinc-600 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                            >
                              <Trash2 className="w-3 h-3" />
                            </div>
                          </div>
                        </div>
                        <p className="text-[11px] text-zinc-500 truncate mt-0.5">{ticket.user.name || ticket.user.email}</p>
                        <p className="text-[11px] text-zinc-600 truncate">{ticket.description.slice(0, 80)}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Detalhe */}
        {selected && (
          <div className="flex-1 flex flex-col rounded-xl border border-zinc-800 bg-[#0B0F1A] overflow-hidden min-w-0">
            <div className="border-b border-zinc-800 px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    {selected.type === "suporte"
                      ? <Headphones className="w-4 h-4 text-primary-400" />
                      : <Bug className="w-4 h-4 text-orange-400" />}
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {selected.type === "suporte" ? "Chamado de suporte" : "Bug report"}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-zinc-100">{selected.title}</h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    {selected.user.name || selected.user.email} &middot; {selected.category} &middot; {new Date(selected.createdAt).toLocaleString("pt-BR")}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {STATUS_OPTIONS.map(s => (
                    <button
                      key={s.value}
                      onClick={() => updateStatus(selected.id, s.value)}
                      disabled={saving}
                      className={cn(
                        "px-2 py-1 rounded-lg border text-[10px] font-medium transition-all",
                        selected.status === s.value ? s.bg + " " + s.color : "border-zinc-700 text-zinc-500 hover:border-zinc-500"
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <p className="text-xs font-semibold text-zinc-500 mb-2 uppercase tracking-wider">Descricao</p>
                <pre className="text-sm text-zinc-300 whitespace-pre-wrap font-sans leading-relaxed">{selected.description}</pre>
              </div>

              {selected.type === "bug" && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-500">Severidade:</span>
                  <span className={cn(
                    "px-2 py-0.5 rounded-full text-xs font-medium",
                    selected.severity === "critico" ? "bg-red-500/10 text-red-400" :
                    selected.severity === "alto" ? "bg-orange-500/10 text-orange-400" :
                    selected.severity === "medio" ? "bg-yellow-500/10 text-yellow-400" :
                    "bg-green-500/10 text-green-400"
                  )}>
                    {selected.severity}
                  </span>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-zinc-500 mb-2 uppercase tracking-wider">Conversa</p>
                <div className="space-y-2 mb-3">
                  {selected.replies.length === 0 && (
                    <p className="text-xs text-zinc-600 italic">Nenhuma resposta ainda.</p>
                  )}
                  {selected.replies.map((r) => (
                    <div
                      key={r.id}
                      className={cn(
                        "rounded-lg p-3 border",
                        r.fromAdmin
                          ? "bg-primary-500/5 border-primary-500/20 ml-6"
                          : "bg-zinc-800/40 border-zinc-700 mr-6"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={cn("text-[10px] font-semibold uppercase tracking-wider", r.fromAdmin ? "text-primary-400" : "text-zinc-400")}>
                          {r.fromAdmin ? `Admin${r.authorEmail ? ` · ${r.authorEmail}` : ""}` : "Cliente"}
                        </span>
                        <span className="text-[10px] text-zinc-600">
                          {new Date(r.createdAt).toLocaleString("pt-BR")}
                        </span>
                      </div>
                      <pre className="text-sm text-zinc-200 whitespace-pre-wrap font-sans leading-relaxed">{r.message}</pre>
                    </div>
                  ))}
                </div>
                <textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Escreva uma resposta para o cliente... (sera enviada via WhatsApp se ele tiver vinculado)"
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-zinc-700 text-zinc-100 text-sm placeholder:text-zinc-500 focus:outline-none focus:border-primary-500 transition-colors resize-none"
                />
                <button
                  onClick={() => sendReply(selected.id)}
                  disabled={sendingReply || !replyText.trim()}
                  className="mt-2 px-4 py-1.5 rounded-lg bg-primary-500 text-white hover:bg-primary-600 text-xs font-medium transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Send className="w-3 h-3" />
                  {sendingReply ? "Enviando..." : "Enviar resposta"}
                </button>
              </div>

              <div>
                <p className="text-xs font-semibold text-zinc-500 mb-2 uppercase tracking-wider">Notas do admin</p>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Adicionar notas internas..."
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-zinc-700 text-zinc-100 text-sm placeholder:text-zinc-500 focus:outline-none focus:border-primary-500 transition-colors resize-none"
                />
                <button
                  onClick={() => saveNotes(selected.id)}
                  disabled={saving}
                  className="mt-2 px-4 py-1.5 rounded-lg bg-primary-500/10 text-primary-400 hover:bg-primary-500/20 text-xs font-medium transition-colors disabled:opacity-50"
                >
                  {saving ? "Salvando..." : "Salvar notas"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
