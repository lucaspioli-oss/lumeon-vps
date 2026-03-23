"use client";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import {
  Shield,
  ArrowLeft,
  RefreshCw,
  Search,
  AlertTriangle,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  X,
  History,
  Zap,
  Coins,
  Trophy,
  ShoppingBag,
  Flame,
  ArrowUp,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";

// ─── Types ───────────────────────────────────────────────────

interface AuditLogEntry {
  id: string;
  userId: string;
  action: string;
  amount: number;
  field: string | null;
  before: number | null;
  after: number | null;
  source: string;
  detail: string | null;
  snapshot: Record<string, unknown> | null;
  createdAt: string;
  user: { name: string | null; email: string };
}

interface AnomalyFlag {
  userId: string;
  email: string;
  name: string | null;
  flags: string[];
}

interface UserOption {
  id: string;
  name: string | null;
  email: string;
}

// ─── Constants ───────────────────────────────────────────────

const ACTION_CONFIG: Record<string, { label: string; color: string; icon: typeof Zap }> = {
  xp_earn: { label: "XP Ganho", color: "text-emerald-400", icon: Zap },
  xp_lose: { label: "XP Perdido", color: "text-red-400", icon: Zap },
  coins_earn: { label: "Coins Ganho", color: "text-yellow-400", icon: Coins },
  coins_spend: { label: "Coins Gasto", color: "text-orange-400", icon: Coins },
  shield_buy: { label: "Shield Comprado", color: "text-blue-400", icon: Shield },
  shield_use: { label: "Shield Usado", color: "text-blue-300", icon: Shield },
  badge_unlock: { label: "Badge", color: "text-purple-400", icon: Trophy },
  room_purchase: { label: "Quarto", color: "text-pink-400", icon: ShoppingBag },
  character_purchase: { label: "Personagem", color: "text-cyan-400", icon: ShoppingBag },
  streak_update: { label: "Streak", color: "text-orange-400", icon: Flame },
  level_up: { label: "Level Up", color: "text-violet-400", icon: ArrowUp },
  admin_rollback: { label: "Rollback", color: "text-red-500", icon: RotateCcw },
};

const SOURCE_LABELS: Record<string, string> = {
  habit: "Hábito",
  task: "Tarefa",
  water: "Água",
  meal: "Refeição",
  transaction: "Transação",
  reminder: "Lembrete",
  checkout: "Check-out",
  shield_buy: "Shield",
  shop: "Loja",
  whatsapp: "WhatsApp",
  admin: "Admin",
  streak: "Streak",
  badge: "Badge",
};

// ─── Helpers ─────────────────────────────────────────────────

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatAmount(amount: number): string {
  if (amount > 0) return `+${amount}`;
  return String(amount);
}

// ─── Component ───────────────────────────────────────────────

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [anomalies, setAnomalies] = useState<AnomalyFlag[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [filterUserId, setFilterUserId] = useState("");
  const [filterAction, setFilterAction] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");

  // Rollback individual
  const [rollbackUserId, setRollbackUserId] = useState("");
  const [rollbackDate, setRollbackDate] = useState("");
  const [rollbackPassword, setRollbackPassword] = useState("");
  const [rollbackConfirmPhrase, setRollbackConfirmPhrase] = useState("");
  const [rollbackLoading, setRollbackLoading] = useState(false);
  const [rollbackResult, setRollbackResult] = useState<{ success: boolean; changes: string[] } | null>(null);
  const [showRollback, setShowRollback] = useState(false);

  // Rollback em massa
  const [massRollbackDate, setMassRollbackDate] = useState("");
  const [massRollbackPassword, setMassRollbackPassword] = useState("");
  const [massRollbackPhrase, setMassRollbackPhrase] = useState("");
  const [massRollbackLoading, setMassRollbackLoading] = useState(false);
  const [massRollbackConfirm, setMassRollbackConfirm] = useState(false);
  const [massRollbackResult, setMassRollbackResult] = useState<{
    success: boolean;
    totalUsers: number;
    restored: number;
    skipped: number;
    errors: number;
    details: { userId: string; email: string; name: string | null; status: string; reason?: string }[];
  } | null>(null);

  // Snapshot viewer
  const [viewingSnapshot, setViewingSnapshot] = useState<Record<string, unknown> | null>(null);

  const fetchLogs = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const params = new URLSearchParams();
      if (filterUserId) params.set("userId", filterUserId);
      if (filterAction) params.set("action", filterAction);
      if (filterSource) params.set("source", filterSource);
      if (filterFrom) params.set("from", filterFrom);
      if (filterTo) params.set("to", filterTo);
      params.set("page", String(page));
      params.set("perPage", "50");

      const res = await fetch(`/api/admin/audit?${params}`);
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();

      setLogs(data.logs);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      setUsers(data.users);
    } catch (err) {
      console.error("Fetch logs error:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filterUserId, filterAction, filterSource, filterFrom, filterTo, page]);

  const fetchAnomalies = useCallback(async () => {
    try {
      const params = new URLSearchParams({ mode: "anomalies" });
      if (filterFrom) params.set("from", filterFrom);
      const res = await fetch(`/api/admin/audit?${params}`);
      if (!res.ok) return;
      const data = await res.json();
      setAnomalies(data.anomalies || []);
    } catch {
      // silent
    }
  }, [filterFrom]);

  useEffect(() => {
    fetchLogs();
    fetchAnomalies();
  }, [fetchLogs, fetchAnomalies]);

  const handleRollback = async () => {
    if (!rollbackUserId || !rollbackDate || !rollbackPassword || !rollbackConfirmPhrase) return;
    setRollbackLoading(true);
    setRollbackResult(null);

    try {
      const res = await fetch("/api/admin/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: rollbackUserId,
          targetDate: rollbackDate,
          password: rollbackPassword,
          confirmPhrase: rollbackConfirmPhrase,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rollback failed");
      setRollbackResult(data);
      setRollbackPassword("");
      setRollbackConfirmPhrase("");
      fetchLogs(true);
      fetchAnomalies();
    } catch (err) {
      setRollbackResult({ success: false, changes: [(err as Error).message] });
    } finally {
      setRollbackLoading(false);
    }
  };

  const handleMassRollback = async () => {
    if (!massRollbackDate || !massRollbackConfirm || !massRollbackPassword || !massRollbackPhrase) return;
    setMassRollbackLoading(true);
    setMassRollbackResult(null);

    try {
      const res = await fetch("/api/admin/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetDate: massRollbackDate,
          mode: "all",
          password: massRollbackPassword,
          confirmPhrase: massRollbackPhrase,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Mass rollback failed");
      setMassRollbackResult(data);
      setMassRollbackConfirm(false);
      setMassRollbackPassword("");
      setMassRollbackPhrase("");
      fetchLogs(true);
      fetchAnomalies();
    } catch (err) {
      setMassRollbackResult({
        success: false,
        totalUsers: 0,
        restored: 0,
        skipped: 0,
        errors: 1,
        details: [{ userId: "", email: "", name: null, status: "error", reason: (err as Error).message }],
      });
    } finally {
      setMassRollbackLoading(false);
    }
  };

  const clearFilters = () => {
    setFilterUserId("");
    setFilterAction("");
    setFilterSource("");
    setFilterFrom("");
    setFilterTo("");
    setPage(1);
  };

  const hasFilters = filterUserId || filterAction || filterSource || filterFrom || filterTo;

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-base p-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="h-12 bg-zinc-800/50 rounded-lg animate-pulse" />
          <div className="h-64 bg-zinc-800/50 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-base p-4 lg:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Link href="/admin" className="p-2 rounded-lg hover:bg-zinc-800 transition-colors">
            <ArrowLeft className="w-4 h-4 text-zinc-400" />
          </Link>
          <div className="w-10 h-10 rounded-xl bg-violet-900/30 flex items-center justify-center">
            <History className="w-5 h-5 text-violet-400" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-zinc-100">Audit Log</h1>
            <p className="text-xs text-zinc-500">Rastreamento de XP, coins, badges e compras</p>
          </div>
          <button
            onClick={() => setShowRollback(!showRollback)}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
              showRollback ? "bg-red-500/20 text-red-400" : "bg-red-500/10 text-red-400 hover:bg-red-500/20"
            )}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Rollback
          </button>
          <button onClick={() => fetchLogs(true)} disabled={refreshing} className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-50">
            <RefreshCw className={cn("w-4 h-4 text-zinc-400", refreshing && "animate-spin")} />
          </button>
        </div>

        {/* Anomalies Alert */}
        {anomalies.length > 0 && (
          <Card className="p-4 border-red-500/30 bg-red-500/5">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <span className="text-sm font-semibold text-red-400">
                {anomalies.length} anomalia{anomalies.length > 1 ? "s" : ""} detectada{anomalies.length > 1 ? "s" : ""}
              </span>
            </div>
            <div className="space-y-2">
              {anomalies.map((a) => (
                <div key={a.userId} className="p-2.5 bg-red-500/10 rounded-lg">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-medium text-zinc-200">{a.name || a.email}</span>
                    <span className="text-[10px] text-zinc-500">{a.email}</span>
                  </div>
                  {a.flags.map((flag, i) => (
                    <p key={i} className="text-xs text-red-300/80 ml-2">- {flag}</p>
                  ))}
                  <button
                    onClick={() => {
                      setFilterUserId(a.userId);
                      setPage(1);
                    }}
                    className="mt-1 text-[10px] text-violet-400 hover:underline"
                  >
                    Ver logs deste usuário
                  </button>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Rollback Panel */}
        {showRollback && (
          <Card className="p-4 border-red-500/30">
            <div className="flex items-center gap-2 mb-3">
              <RotateCcw className="w-4 h-4 text-red-400" />
              <span className="text-sm font-semibold text-red-400">Rollback de Usuário</span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <select
                value={rollbackUserId}
                onChange={(e) => setRollbackUserId(e.target.value)}
                className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200"
              >
                <option value="">Selecionar usuário...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name || u.email} ({u.email})
                  </option>
                ))}
              </select>
              <input
                type="datetime-local"
                value={rollbackDate}
                onChange={(e) => setRollbackDate(e.target.value)}
                className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200"
              />
              <input
                type="password"
                value={rollbackPassword}
                onChange={(e) => setRollbackPassword(e.target.value)}
                placeholder="Sua senha de admin"
                className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600"
              />
              <input
                type="text"
                value={rollbackConfirmPhrase}
                onChange={(e) => setRollbackConfirmPhrase(e.target.value)}
                placeholder='Digite "REVERTER" para confirmar'
                className={cn(
                  "bg-zinc-800/70 border rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600",
                  rollbackConfirmPhrase === "REVERTER" ? "border-emerald-500/50" : "border-zinc-700"
                )}
              />
            </div>
            <button
              onClick={handleRollback}
              disabled={!rollbackUserId || !rollbackDate || !rollbackPassword || rollbackConfirmPhrase !== "REVERTER" || rollbackLoading}
              className="mt-3 w-full bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors"
            >
              {rollbackLoading ? "Revertendo..." : "Executar Rollback"}
            </button>
            {rollbackResult && (
              <div className={cn("mt-3 p-3 rounded-lg text-sm", rollbackResult.success ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400")}>
                <p className="font-medium mb-1">{rollbackResult.success ? "Rollback realizado!" : "Erro no rollback"}</p>
                {rollbackResult.changes.map((c, i) => (
                  <p key={i} className="text-xs opacity-80">- {c}</p>
                ))}
              </div>
            )}

            {/* Divider */}
            <div className="border-t border-zinc-700 my-4" />

            {/* Mass Rollback */}
            <div className="flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-red-500" />
              <span className="text-sm font-semibold text-red-500">Rollback Universal (TODOS os usuários)</span>
            </div>
            <p className="text-xs text-zinc-500 mb-3">
              Reverte TODOS os usuários que possuem snapshot antes da data selecionada. Usuários sem snapshot ou sem alterações após a data serão ignorados.
            </p>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <input
                type="datetime-local"
                value={massRollbackDate}
                onChange={(e) => { setMassRollbackDate(e.target.value); setMassRollbackConfirm(false); }}
                className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200"
              />
              <input
                type="password"
                value={massRollbackPassword}
                onChange={(e) => setMassRollbackPassword(e.target.value)}
                placeholder="Sua senha de admin"
                className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600"
              />
              <input
                type="text"
                value={massRollbackPhrase}
                onChange={(e) => setMassRollbackPhrase(e.target.value)}
                placeholder='Digite "REVERTER TODOS" para confirmar'
                className={cn(
                  "bg-zinc-800/70 border rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600",
                  massRollbackPhrase === "REVERTER TODOS" ? "border-red-500/50" : "border-zinc-700"
                )}
              />
              {!massRollbackConfirm ? (
                <button
                  onClick={() => setMassRollbackConfirm(true)}
                  disabled={!massRollbackDate || !massRollbackPassword || massRollbackPhrase !== "REVERTER TODOS" || massRollbackLoading}
                  className="bg-red-900 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed text-red-200 font-medium rounded-lg px-4 py-2 text-sm transition-colors border border-red-700"
                >
                  Preparar Rollback Universal
                </button>
              ) : (
                <button
                  onClick={handleMassRollback}
                  disabled={!massRollbackDate || !massRollbackPassword || massRollbackPhrase !== "REVERTER TODOS" || massRollbackLoading}
                  className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-lg px-4 py-2 text-sm transition-colors animate-pulse"
                >
                  {massRollbackLoading ? "Revertendo todos..." : "CONFIRMAR — REVERTER TODOS"}
                </button>
              )}
            </div>
            {massRollbackConfirm && !massRollbackLoading && (
              <div className="mt-2 p-2 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center justify-between">
                <p className="text-xs text-red-400 font-medium">
                  Atenção: Isso vai reverter TODOS os usuários para o estado antes de {new Date(massRollbackDate).toLocaleString("pt-BR")}. Essa ação não pode ser desfeita facilmente.
                </p>
                <button
                  onClick={() => setMassRollbackConfirm(false)}
                  className="ml-3 text-xs text-zinc-400 hover:text-zinc-200 underline flex-shrink-0"
                >
                  Cancelar
                </button>
              </div>
            )}
            {massRollbackResult && (
              <div className={cn("mt-3 p-4 rounded-lg text-sm", massRollbackResult.errors === 0 ? "bg-emerald-500/10 border border-emerald-500/30" : "bg-yellow-500/10 border border-yellow-500/30")}>
                <div className="grid grid-cols-4 gap-3 mb-3">
                  <div>
                    <p className="text-[10px] text-zinc-500 uppercase">Total</p>
                    <p className="text-lg font-bold text-zinc-200">{massRollbackResult.totalUsers}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-emerald-500 uppercase">Restaurados</p>
                    <p className="text-lg font-bold text-emerald-400">{massRollbackResult.restored}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500 uppercase">Ignorados</p>
                    <p className="text-lg font-bold text-zinc-400">{massRollbackResult.skipped}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-red-500 uppercase">Erros</p>
                    <p className="text-lg font-bold text-red-400">{massRollbackResult.errors}</p>
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {massRollbackResult.details.map((d, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs">
                      <span className={cn(
                        "w-1.5 h-1.5 rounded-full flex-shrink-0",
                        d.status === "restored" ? "bg-emerald-400" : d.status === "skipped" ? "bg-zinc-500" : "bg-red-400"
                      )} />
                      <span className="text-zinc-300 truncate">{d.name || d.email}</span>
                      <span className={cn(
                        "ml-auto flex-shrink-0",
                        d.status === "restored" ? "text-emerald-400" : d.status === "skipped" ? "text-zinc-500" : "text-red-400"
                      )}>
                        {d.reason || d.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        )}

        {/* Filters */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Search className="w-4 h-4 text-zinc-400" />
            <span className="text-sm font-medium text-zinc-300">Filtros</span>
            {hasFilters && (
              <button onClick={clearFilters} className="ml-auto text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1">
                <X className="w-3 h-3" />
                Limpar
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              value={filterUserId}
              onChange={(e) => { setFilterUserId(e.target.value); setPage(1); }}
              className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-200"
            >
              <option value="">Todos os usuários</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name || u.email}
                </option>
              ))}
            </select>
            <select
              value={filterAction}
              onChange={(e) => { setFilterAction(e.target.value); setPage(1); }}
              className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-200"
            >
              <option value="">Todas as ações</option>
              {Object.entries(ACTION_CONFIG).map(([key, { label }]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <select
              value={filterSource}
              onChange={(e) => { setFilterSource(e.target.value); setPage(1); }}
              className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-200"
            >
              <option value="">Todas as fontes</option>
              {Object.entries(SOURCE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <input
              type="date"
              value={filterFrom}
              onChange={(e) => { setFilterFrom(e.target.value); setPage(1); }}
              placeholder="De"
              className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-200"
            />
            <input
              type="date"
              value={filterTo}
              onChange={(e) => { setFilterTo(e.target.value); setPage(1); }}
              placeholder="Até"
              className="bg-zinc-800/70 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-200"
            />
          </div>
        </Card>

        {/* Stats Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3">
            <div className="text-xs text-zinc-500 mb-1">Total de Logs</div>
            <div className="text-lg font-bold text-zinc-100">{total.toLocaleString()}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs text-zinc-500 mb-1">Nesta Página</div>
            <div className="text-lg font-bold text-zinc-100">{logs.length}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs text-zinc-500 mb-1">Anomalias</div>
            <div className={cn("text-lg font-bold", anomalies.length > 0 ? "text-red-400" : "text-emerald-400")}>
              {anomalies.length}
            </div>
          </Card>
          <Card className="p-3">
            <div className="text-xs text-zinc-500 mb-1">Página</div>
            <div className="text-lg font-bold text-zinc-100">{page} / {totalPages}</div>
          </Card>
        </div>

        {/* Logs Table */}
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-800">
                  <th className="px-3 py-2.5 text-left text-zinc-500 font-medium">Data</th>
                  <th className="px-3 py-2.5 text-left text-zinc-500 font-medium">Usuário</th>
                  <th className="px-3 py-2.5 text-left text-zinc-500 font-medium">Ação</th>
                  <th className="px-3 py-2.5 text-left text-zinc-500 font-medium">Fonte</th>
                  <th className="px-3 py-2.5 text-right text-zinc-500 font-medium">Valor</th>
                  <th className="px-3 py-2.5 text-right text-zinc-500 font-medium">Antes</th>
                  <th className="px-3 py-2.5 text-right text-zinc-500 font-medium">Depois</th>
                  <th className="px-3 py-2.5 text-left text-zinc-500 font-medium">Detalhe</th>
                  <th className="px-3 py-2.5 text-center text-zinc-500 font-medium">Snap</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const config = ACTION_CONFIG[log.action] || { label: log.action, color: "text-zinc-400", icon: Zap };
                  const Icon = config.icon;
                  return (
                    <tr key={log.id} className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors">
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="text-zinc-300">{formatDate(log.createdAt)}</div>
                        <div className="text-zinc-600">{formatTime(log.createdAt)}</div>
                      </td>
                      <td className="px-3 py-2">
                        <button
                          onClick={() => { setFilterUserId(log.userId); setPage(1); }}
                          className="text-left hover:text-violet-400 transition-colors"
                        >
                          <div className="text-zinc-300 truncate max-w-[120px]">{log.user.name || "—"}</div>
                          <div className="text-zinc-600 truncate max-w-[120px]">{log.user.email}</div>
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        <div className={cn("flex items-center gap-1.5", config.color)}>
                          <Icon className="w-3 h-3" />
                          <span className="font-medium">{config.label}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-400">
                          {SOURCE_LABELS[log.source] || log.source}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className={cn("font-mono font-medium", log.amount > 0 ? "text-emerald-400" : log.amount < 0 ? "text-red-400" : "text-zinc-500")}>
                          {log.amount !== 0 ? formatAmount(log.amount) : "—"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-zinc-500">
                        {log.before !== null ? log.before.toLocaleString() : "—"}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-zinc-300">
                        {log.after !== null ? log.after.toLocaleString() : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <span className="text-zinc-400 truncate block max-w-[200px]" title={log.detail || ""}>
                          {log.detail || "—"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        {log.snapshot ? (
                          <button
                            onClick={() => setViewingSnapshot(log.snapshot)}
                            className="text-violet-400 hover:text-violet-300 text-[10px] font-medium"
                          >
                            Ver
                          </button>
                        ) : (
                          <span className="text-zinc-700">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-3 py-8 text-center text-zinc-600">
                      Nenhum log encontrado
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-800">
              <span className="text-xs text-zinc-500">
                {total.toLocaleString()} registro{total !== 1 ? "s" : ""}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page <= 1}
                  className="p-1.5 rounded-lg hover:bg-zinc-800 disabled:opacity-30 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4 text-zinc-400" />
                </button>
                <span className="text-xs text-zinc-400 font-medium min-w-[60px] text-center">
                  {page} / {totalPages}
                </span>
                <button
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page >= totalPages}
                  className="p-1.5 rounded-lg hover:bg-zinc-800 disabled:opacity-30 transition-colors"
                >
                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                </button>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Snapshot Modal */}
      {viewingSnapshot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setViewingSnapshot(null)}>
          <div className="bg-surface-card border border-zinc-800 rounded-xl p-5 max-w-md w-full mx-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-zinc-100">Snapshot do UserStats</h3>
              <button onClick={() => setViewingSnapshot(null)} className="p-1 rounded-lg hover:bg-zinc-800">
                <X className="w-4 h-4 text-zinc-400" />
              </button>
            </div>
            <div className="space-y-2">
              {Object.entries(viewingSnapshot).map(([key, value]) => (
                <div key={key} className="flex items-center justify-between py-1.5 border-b border-zinc-800/50">
                  <span className="text-xs text-zinc-500">{key}</span>
                  <span className="text-xs font-mono text-zinc-200">
                    {typeof value === "object" ? JSON.stringify(value) : String(value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
