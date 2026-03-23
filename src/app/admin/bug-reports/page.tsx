"use client";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Bug, RefreshCw, ChevronDown, ChevronUp, Trash2, User, Globe, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

type ClientError = {
  id: string;
  message: string;
  stack: string | null;
  page: string;
  userId: string | null;
  browser: string | null;
  createdAt: string;
};

type GroupedError = {
  count: number;
  lastSeen: string;
  sample: ClientError;
};

export default function BugReportsPage() {
  const [errors, setErrors] = useState<ClientError[]>([]);
  const [grouped, setGrouped] = useState<GroupedError[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"grouped" | "recent">("grouped");
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/client-errors");
      if (!res.ok) return;
      const data = await res.json();
      setErrors(data.errors ?? []);
      setGrouped(data.grouped ?? []);
      setTotal(data.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const deleteAll = async () => {
    if (!confirm("Apagar todos os erros?")) return;
    await fetch("/api/admin/client-errors", { method: "DELETE" });
    load();
  };

  return (
    <div className="min-h-screen bg-surface-base p-4 sm:p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center">
              <Bug className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-zinc-100">Erros de Cliente</h1>
              <p className="text-sm text-zinc-400">{total} erros capturados automaticamente</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={load}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-400 hover:text-zinc-200 text-sm transition-colors"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              Atualizar
            </button>
            <button
              onClick={deleteAll}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 text-sm transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar
            </button>
          </div>
        </div>

        {/* View toggle */}
        <div className="flex gap-2 mb-6">
          {(["grouped", "recent"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn(
                "px-4 py-1.5 rounded-lg text-sm font-medium transition-colors",
                view === v
                  ? "bg-primary-500/20 text-primary-300 border border-primary-500/40"
                  : "text-zinc-400 hover:text-zinc-200 border border-zinc-700"
              )}
            >
              {v === "grouped" ? "Por tipo" : "Recentes"}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-16 text-zinc-500">Carregando...</div>
        ) : total === 0 ? (
          <Card className="p-12 text-center">
            <Bug className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-400 font-medium">Nenhum erro capturado ainda</p>
            <p className="text-sm text-zinc-600 mt-1">Os erros aparecerão aqui automaticamente quando ocorrerem</p>
          </Card>
        ) : view === "grouped" ? (
          <div className="space-y-3">
            {grouped.map((g, i) => {
              const key = `g-${i}`;
              const isOpen = expanded === key;
              return (
                <Card key={key} className="overflow-hidden border-zinc-800">
                  <div
                    className="p-4 cursor-pointer hover:bg-zinc-800/30 transition-colors"
                    onClick={() => setExpanded(isOpen ? null : key)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-bold">
                            {g.count}x
                          </span>
                          <span className="text-xs text-zinc-500">
                            último: {formatDistanceToNow(new Date(g.lastSeen), { locale: ptBR, addSuffix: true })}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-zinc-100 break-all">{g.sample.message}</p>
                        <p className="text-xs text-zinc-500 mt-0.5 flex items-center gap-1">
                          <Globe className="w-3 h-3" /> {g.sample.page}
                        </p>
                      </div>
                      {isOpen ? <ChevronUp className="w-4 h-4 text-zinc-500 flex-shrink-0 mt-1" /> : <ChevronDown className="w-4 h-4 text-zinc-500 flex-shrink-0 mt-1" />}
                    </div>
                  </div>
                  {isOpen && g.sample.stack && (
                    <div className="px-4 pb-4 border-t border-zinc-800 pt-3">
                      <p className="text-xs text-zinc-500 mb-2 font-medium">Stack trace:</p>
                      <pre className="text-xs text-zinc-400 bg-zinc-900 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap break-all max-h-60 overflow-y-auto">
                        {g.sample.stack}
                      </pre>
                      {g.sample.browser && (
                        <p className="text-xs text-zinc-600 mt-2 break-all">{g.sample.browser}</p>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {errors.map((e) => {
              const isOpen = expanded === e.id;
              return (
                <Card key={e.id} className="overflow-hidden border-zinc-800">
                  <div
                    className="p-4 cursor-pointer hover:bg-zinc-800/30 transition-colors"
                    onClick={() => setExpanded(isOpen ? null : e.id)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-1 flex-wrap">
                          <span className="flex items-center gap-1 text-xs text-zinc-500">
                            <Clock className="w-3 h-3" />
                            {formatDistanceToNow(new Date(e.createdAt), { locale: ptBR, addSuffix: true })}
                          </span>
                          {e.userId && (
                            <span className="flex items-center gap-1 text-xs text-zinc-500">
                              <User className="w-3 h-3" /> {e.userId.slice(0, 8)}…
                            </span>
                          )}
                          <span className="flex items-center gap-1 text-xs text-zinc-500">
                            <Globe className="w-3 h-3" /> {e.page}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-zinc-100 break-all">{e.message}</p>
                      </div>
                      {isOpen ? <ChevronUp className="w-4 h-4 text-zinc-500 flex-shrink-0 mt-1" /> : <ChevronDown className="w-4 h-4 text-zinc-500 flex-shrink-0 mt-1" />}
                    </div>
                  </div>
                  {isOpen && e.stack && (
                    <div className="px-4 pb-4 border-t border-zinc-800 pt-3">
                      <pre className="text-xs text-zinc-400 bg-zinc-900 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap break-all max-h-60 overflow-y-auto">
                        {e.stack}
                      </pre>
                      {e.browser && (
                        <p className="text-xs text-zinc-600 mt-2 break-all">{e.browser}</p>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
