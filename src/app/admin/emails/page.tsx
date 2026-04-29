"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Mail,
  MailOpen,
  Trash2,
  Reply,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Inbox,
  CheckCheck,
  ExternalLink,
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

interface InboundEmail {
  id: string;
  from: string;
  fromName: string | null;
  to: string;
  subject: string | null;
  textBody: string | null;
  htmlBody: string | null;
  read: boolean;
  repliedAt: string | null;
  receivedAt: string;
}

export default function AdminEmailsPage() {
  const [emails, setEmails] = useState<InboundEmail[]>([]);
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<InboundEmail | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const perPage = 30;
  const totalPages = Math.ceil(total / perPage);

  const fetchEmails = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (unreadOnly) params.set("unread", "true");
      const res = await fetch(`/api/admin/emails?${params}`);
      const data = await res.json();
      setEmails(data.emails || []);
      setTotal(data.total || 0);
      setUnreadCount(data.unreadCount || 0);
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => { fetchEmails(); }, [fetchEmails]);

  const markRead = useCallback(async (id: string, read: boolean) => {
    await fetch(`/api/admin/emails/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read }),
    });
    setEmails(prev => prev.map(e => e.id === id ? { ...e, read } : e));
    if (selected?.id === id) setSelected(prev => prev ? { ...prev, read } : prev);
    if (!read) setUnreadCount(c => c + 1);
    else setUnreadCount(c => Math.max(0, c - 1));
  }, [selected?.id]);

  const markReplied = useCallback(async (id: string) => {
    await fetch(`/api/admin/emails/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ replied: true, read: true }),
    });
    const now = new Date().toISOString();
    setEmails(prev => prev.map(e => e.id === id ? { ...e, repliedAt: now, read: true } : e));
    if (selected?.id === id) setSelected(prev => prev ? { ...prev, repliedAt: now, read: true } : prev);
  }, [selected?.id]);

  const deleteEmail = useCallback(async (id: string) => {
    setDeletingId(id);
    await fetch(`/api/admin/emails/${id}`, { method: "DELETE" });
    setEmails(prev => prev.filter(e => e.id !== id));
    if (selected?.id === id) setSelected(null);
    setTotal(t => t - 1);
    setDeletingId(null);
  }, [selected?.id]);

  const openEmail = useCallback(async (email: InboundEmail) => {
    setSelected(email);
    if (!email.read) markRead(email.id, true);
  }, [markRead]);

  const replyUrl = (email: InboundEmail) => {
    const subject = encodeURIComponent(`Re: ${email.subject || ""}`);
    return `mailto:${email.from}?subject=${subject}`;
  };

  return (
    <div className="min-h-screen bg-[#060912] text-zinc-200">
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-zinc-800 bg-[#0B0F1A]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3 flex-wrap">
          <div className="w-9 h-9 rounded-xl bg-primary-900/30 flex items-center justify-center">
            <Shield className="w-4 h-4 text-primary-400" />
          </div>
          <h1 className="text-base font-bold text-zinc-100 flex-1">Inbox de Emails</h1>

          {unreadCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-primary-500/20 text-primary-300 text-xs font-semibold">
              {unreadCount} não {unreadCount === 1 ? "lido" : "lidos"}
            </span>
          )}

          <button
            onClick={() => { setUnreadOnly(v => !v); setPage(1); }}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
              unreadOnly
                ? "bg-primary-500/20 text-primary-300"
                : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
            )}
          >
            <Mail className="w-3.5 h-3.5" />
            Só não lidos
          </button>

          <button
            onClick={fetchEmails}
            disabled={loading}
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4 text-zinc-400", loading && "animate-spin")} />
          </button>

          <Link
            href="/admin"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:bg-zinc-700 transition-colors text-xs font-medium"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Admin
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-4 flex gap-4 h-[calc(100vh-60px)]">
        {/* Lista */}
        <div className={cn(
          "flex flex-col",
          selected ? "w-80 shrink-0" : "flex-1"
        )}>
          {loading ? (
            <div className="flex items-center justify-center h-40 text-zinc-500 text-sm">
              Carregando...
            </div>
          ) : emails.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-3 text-zinc-500">
              <Inbox className="w-10 h-10 opacity-40" />
              <p className="text-sm">{unreadOnly ? "Nenhum email não lido" : "Nenhum email recebido ainda"}</p>
              <p className="text-xs text-center max-w-60 opacity-70">
                Configure o Resend Inbound para receber respostas em suporte@lumeonapp.com
              </p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-1 pr-1">
              {emails.map(email => (
                <button
                  key={email.id}
                  onClick={() => openEmail(email)}
                  className={cn(
                    "group w-full text-left rounded-xl border px-3 py-2.5 transition-all",
                    selected?.id === email.id
                      ? "border-primary-500/40 bg-primary-500/10"
                      : email.read
                        ? "border-zinc-800 bg-zinc-900/40 hover:bg-zinc-800/60"
                        : "border-zinc-700 bg-[#0F172A] hover:bg-zinc-800/60"
                  )}
                >
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5 shrink-0">
                      {email.read
                        ? <MailOpen className="w-3.5 h-3.5 text-zinc-500" />
                        : <Mail className="w-3.5 h-3.5 text-primary-400" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn(
                          "text-xs truncate",
                          email.read ? "text-zinc-400 font-normal" : "text-zinc-100 font-semibold"
                        )}>
                          {email.fromName || email.from}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] text-zinc-600">
                            {formatDistanceToNow(new Date(email.receivedAt), { locale: ptBR, addSuffix: true })}
                          </span>
                          <div
                            role="button"
                            onClick={(e) => { e.stopPropagation(); deleteEmail(email.id); }}
                            className="p-0.5 rounded hover:bg-red-500/10 text-zinc-600 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                          >
                            <Trash2 className="w-3 h-3" />
                          </div>
                        </div>
                      </div>
                      <p className={cn(
                        "text-xs truncate mt-0.5",
                        email.read ? "text-zinc-500" : "text-zinc-300"
                      )}>
                        {email.subject || "(sem assunto)"}
                      </p>
                      {email.textBody && (
                        <p className="text-[11px] text-zinc-600 truncate mt-0.5">
                          {email.textBody.slice(0, 80)}
                        </p>
                      )}
                      {email.repliedAt && (
                        <span className="inline-flex items-center gap-1 mt-1 text-[10px] text-emerald-500">
                          <CheckCheck className="w-3 h-3" /> Respondido
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Paginação */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 mt-2 border-t border-zinc-800">
              <span className="text-xs text-zinc-500">{total} emails</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1 rounded hover:bg-zinc-800 disabled:opacity-40 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4 text-zinc-400" />
                </button>
                <span className="text-xs text-zinc-400 px-1">{page}/{totalPages}</span>
                <button
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-1 rounded hover:bg-zinc-800 disabled:opacity-40 transition-colors"
                >
                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Painel de leitura */}
        {selected && (
          <div className="flex-1 flex flex-col rounded-xl border border-zinc-800 bg-[#0B0F1A] overflow-hidden min-w-0">
            {/* Cabeçalho do email */}
            <div className="border-b border-zinc-800 px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <h2 className="text-base font-semibold text-zinc-100 truncate">
                    {selected.subject || "(sem assunto)"}
                  </h2>
                  <div className="mt-1 space-y-0.5">
                    <p className="text-xs text-zinc-400">
                      <span className="text-zinc-500">De: </span>
                      <span className="text-zinc-300">{selected.fromName ? `${selected.fromName} <${selected.from}>` : selected.from}</span>
                    </p>
                    <p className="text-xs text-zinc-500">
                      {new Date(selected.receivedAt).toLocaleString("pt-BR", { dateStyle: "full", timeStyle: "short" })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={replyUrl(selected)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markReplied(selected.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-500/10 text-primary-400 hover:bg-primary-500/20 transition-colors text-xs font-medium"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    Responder
                  </a>
                  <a
                    href={replyUrl(selected)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
                    title="Abrir no cliente de email"
                  >
                    <ExternalLink className="w-4 h-4 text-zinc-500" />
                  </a>
                  <button
                    onClick={() => markRead(selected.id, !selected.read)}
                    className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
                    title={selected.read ? "Marcar como não lido" : "Marcar como lido"}
                  >
                    {selected.read
                      ? <Mail className="w-4 h-4 text-zinc-500" />
                      : <MailOpen className="w-4 h-4 text-zinc-400" />
                    }
                  </button>
                  <button
                    onClick={() => deleteEmail(selected.id)}
                    disabled={deletingId === selected.id}
                    className="p-2 rounded-lg hover:bg-red-500/10 text-zinc-500 hover:text-red-400 transition-colors disabled:opacity-50"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Corpo do email */}
            <div className="flex-1 overflow-y-auto p-5">
              {selected.htmlBody ? (
                <div
                  className="prose prose-invert prose-sm max-w-none text-zinc-300 [&_a]:text-primary-400"
                  dangerouslySetInnerHTML={{ __html: selected.htmlBody }}
                />
              ) : selected.textBody ? (
                <pre className="text-sm text-zinc-300 whitespace-pre-wrap font-sans leading-relaxed">
                  {selected.textBody}
                </pre>
              ) : (
                <p className="text-sm text-zinc-500 italic">Sem conteúdo</p>
              )}
            </div>

            {selected.repliedAt && (
              <div className="border-t border-zinc-800 px-5 py-2">
                <span className="flex items-center gap-1.5 text-xs text-emerald-500">
                  <CheckCheck className="w-3.5 h-3.5" />
                  Respondido em {new Date(selected.repliedAt).toLocaleString("pt-BR")}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
