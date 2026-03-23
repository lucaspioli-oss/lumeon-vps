"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import {
  Activity,
  RefreshCw,
  Wifi,
  WifiOff,
  Phone,
  Plus,
  Trash2,
  Power,
  QrCode,
  AlertTriangle,
  CheckCircle,
  XCircle,
  ArrowLeft,
  MessageSquare,
  Gauge,
  Server,
  Database,
  Cpu,
  Clock,
  TrendingUp,
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";

// ─── Types ───────────────────────────────────────────────────

interface HealthData {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  uptime: number;
  checks: {
    database: { status: string; latencyMs: number };
    whatsapp: { status: string };
    memory: { heapUsedMB: number; heapTotalMB: number; rssMB: number };
  };
}

interface PoolNumber {
  id: string;
  label: string;
  phone: string | null;
  name: string | null;
  connectionState: string;
  enabled: boolean;
  hasQR: boolean;
  messagesToday: number;
  dailyLimit: number;
  warmupDay: number;
  lastErrors: { at: string; message: string }[];
}

interface MetricsData {
  timestamp: string;
  uptime: number;
  whatsapp: {
    primary: { state: string; number: string | null; name: string | null };
    pool: {
      totalNumbers: number;
      connected: number;
      messagesToday: number;
      capacity: { totalDaily: number; remainingToday: number; activeNumbers: number };
      numbers: PoolNumber[];
    };
  };
  system: {
    memory: { heapUsedMB: number; heapTotalMB: number; rssMB: number; externalMB: number };
    uptime: number;
    nodeVersion: string;
    pid: number;
  };
  metrics: {
    counters: Record<string, number>;
    latencies: Record<string, { count: number; avgMs: number; p95Ms: number; maxMs: number }>;
    startedAt: string;
  } | null;
}

// ─── Component ──────────────────────────────────────────────

export default function SystemAdminPage() {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [addingNumber, setAddingNumber] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [qrImage, setQrImage] = useState<string | null>(null);
  const [qrNumberId, setQrNumberId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchData = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    try {
      const [healthRes, metricsRes] = await Promise.all([
        fetch("/api/health"),
        fetch("/api/admin/metrics"),
      ]);
      if (healthRes.ok) setHealth(await healthRes.json());
      if (metricsRes.ok) setMetrics(await metricsRes.json());
    } catch (err) {
      console.error("Failed to fetch system data:", err);
    }
    if (showRefresh) setRefreshing(false);
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => fetchData(), 120000); // Auto-refresh every 2min
    return () => clearInterval(interval);
  }, [fetchData]);

  // ─── Pool Actions ──────────────────────────────────────

  async function handleAddNumber() {
    if (!newLabel.trim()) return;
    setAddingNumber(true);
    try {
      const res = await fetch("/api/admin/whatsapp/pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", label: newLabel.trim() }),
      });
      const data = await res.json();
      if (data.ok) {
        setQrImage(data.qr);
        setQrNumberId(data.id);
        setNewLabel("");
        fetchData();
      }
    } catch (err) {
      console.error("Failed to add number:", err);
    }
    setAddingNumber(false);
  }

  async function handleRemoveNumber(numberId: string) {
    if (!confirm("Remover este número do pool?")) return;
    setActionLoading(numberId);
    try {
      await fetch("/api/admin/whatsapp/pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", numberId }),
      });
      fetchData();
    } catch (err) {
      console.error("Failed to remove number:", err);
    }
    setActionLoading(null);
  }

  async function handleToggleNumber(numberId: string, enabled: boolean) {
    setActionLoading(numberId);
    try {
      await fetch("/api/admin/whatsapp/pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle", numberId, enabled }),
      });
      fetchData();
    } catch (err) {
      console.error("Failed to toggle number:", err);
    }
    setActionLoading(null);
  }

  async function handleReconnect(numberId: string) {
    setActionLoading(numberId);
    try {
      const res = await fetch("/api/admin/whatsapp/pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reconnect", numberId }),
      });
      const data = await res.json();
      if (data.qr) {
        setQrImage(data.qr);
        setQrNumberId(numberId);
      }
      fetchData();
    } catch (err) {
      console.error("Failed to reconnect:", err);
    }
    setActionLoading(null);
  }

  async function handleGetQR(numberId: string) {
    setActionLoading(numberId);
    try {
      const res = await fetch("/api/admin/whatsapp/pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "qr", numberId }),
      });
      const data = await res.json();
      if (data.qr) {
        setQrImage(data.qr);
        setQrNumberId(numberId);
      }
      fetchData();
    } catch (err) {
      console.error("Failed to get QR:", err);
    }
    setActionLoading(null);
  }

  // ─── Helpers ──────────────────────────────────────────

  function formatUptime(seconds: number): string {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  function getStatusColor(status: string) {
    switch (status) {
      case "healthy": case "ok": case "connected": case "open": return "text-green-400";
      case "degraded": case "connecting": return "text-yellow-400";
      case "unhealthy": case "error": case "disconnected": return "text-red-400";
      default: return "text-zinc-400";
    }
  }

  function getStatusBg(status: string) {
    switch (status) {
      case "healthy": case "ok": case "connected": case "open": return "bg-green-500/10 border-green-500/20";
      case "degraded": case "connecting": return "bg-yellow-500/10 border-yellow-500/20";
      case "unhealthy": case "error": case "disconnected": return "bg-red-500/10 border-red-500/20";
      default: return "bg-zinc-500/10 border-zinc-500/20";
    }
  }

  const poolNumbers = metrics?.whatsapp?.pool?.numbers || [];
  const poolCapacity = metrics?.whatsapp?.pool?.capacity;
  const counters = metrics?.metrics?.counters || {};
  const latencies = metrics?.metrics?.latencies || {};

  // Calculate capacity warning
  const capacityPercent = poolCapacity && poolCapacity.totalDaily > 0
    ? Math.round(((poolCapacity.totalDaily - poolCapacity.remainingToday) / poolCapacity.totalDaily) * 100)
    : 0;
  const needsMoreNumbers = capacityPercent > 80 || (poolCapacity && poolCapacity.activeNumbers === 0 && (counters["notifications_sent_total"] || 0) > 50);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 p-4 lg:p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Link href="/admin" className="p-2 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800">
          <ArrowLeft className="w-5 h-5 text-zinc-400" />
        </Link>
        <div className="flex-1">
          <h1 className="text-xl font-bold text-zinc-800 dark:text-zinc-100">Saúde do Sistema</h1>
          <p className="text-xs text-zinc-500">Monitoramento, métricas e pool WhatsApp</p>
        </div>
        <button
          onClick={() => fetchData(true)}
          disabled={refreshing}
          className="p-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={cn("w-4 h-4 text-zinc-400", refreshing && "animate-spin")} />
        </button>
      </div>

      {/* ─── Capacity Warning Banner ──────────────── */}
      {needsMoreNumbers && (
        <div className="mb-6 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-amber-300">Capacidade de envio chegando no limite</p>
            <p className="text-xs text-amber-400/80 mt-1">
              {capacityPercent > 80
                ? `O pool está em ${capacityPercent}% da capacidade diária. Adicione mais números para evitar atrasos nas notificações.`
                : "Nenhum número no pool ativo. As notificações estão sendo enviadas apenas pelo número principal. Adicione números ao pool para escalar."
              }
            </p>
          </div>
        </div>
      )}

      {/* ─── Status Cards ─────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {/* Overall Health */}
        <Card className={cn("p-4 border", getStatusBg(health?.status || ""))}>
          <div className="flex items-center gap-2 mb-2">
            <Activity className={cn("w-4 h-4", getStatusColor(health?.status || ""))} />
            <span className="text-xs text-zinc-400">Sistema</span>
          </div>
          <p className={cn("text-lg font-bold capitalize", getStatusColor(health?.status || ""))}>
            {health?.status || "..."}
          </p>
          <p className="text-[10px] text-zinc-500 mt-1">
            Uptime: {health ? formatUptime(health.uptime) : "..."}
          </p>
        </Card>

        {/* Database */}
        <Card className={cn("p-4 border", getStatusBg(health?.checks?.database?.status || ""))}>
          <div className="flex items-center gap-2 mb-2">
            <Database className={cn("w-4 h-4", getStatusColor(health?.checks?.database?.status || ""))} />
            <span className="text-xs text-zinc-400">Banco de Dados</span>
          </div>
          <p className={cn("text-lg font-bold", getStatusColor(health?.checks?.database?.status || ""))}>
            {health?.checks?.database?.latencyMs ?? "..."}ms
          </p>
          <p className="text-[10px] text-zinc-500 mt-1">PgBouncer (pool 20)</p>
        </Card>

        {/* WhatsApp Primary */}
        <Card className={cn("p-4 border", getStatusBg(health?.checks?.whatsapp?.status || ""))}>
          <div className="flex items-center gap-2 mb-2">
            {health?.checks?.whatsapp?.status === "connected"
              ? <Wifi className="w-4 h-4 text-green-400" />
              : <WifiOff className="w-4 h-4 text-red-400" />
            }
            <span className="text-xs text-zinc-400">WhatsApp Principal</span>
          </div>
          <p className={cn("text-lg font-bold capitalize", getStatusColor(health?.checks?.whatsapp?.status || ""))}>
            {health?.checks?.whatsapp?.status || "..."}
          </p>
          <p className="text-[10px] text-zinc-500 mt-1">
            {metrics?.whatsapp?.primary?.number || "..."}
          </p>
        </Card>

        {/* Memory */}
        <Card className="p-4 border border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2 mb-2">
            <Cpu className="w-4 h-4 text-blue-400" />
            <span className="text-xs text-zinc-400">Memória</span>
          </div>
          <p className="text-lg font-bold text-zinc-200">
            {health?.checks?.memory?.rssMB ?? "..."}MB
          </p>
          <p className="text-[10px] text-zinc-500 mt-1">
            Heap: {health?.checks?.memory?.heapUsedMB ?? "..."}/{health?.checks?.memory?.heapTotalMB ?? "..."}MB
          </p>
        </Card>
      </div>

      {/* ─── Metrics ──────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        {/* Voice Metrics */}
        <Card className="p-5 border border-zinc-200 dark:border-zinc-800">
          <h3 className="text-sm font-semibold text-zinc-200 mb-4 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-primary-400" />
            Voice Pipeline
          </h3>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-[10px] text-zinc-500">Requisições</p>
              <p className="text-lg font-bold text-zinc-200">{counters["voice_requests_total"] || 0}</p>
              <p className="text-[10px] text-zinc-600">+{counters["voice_requests_today"] || 0} hoje</p>
            </div>
            <div>
              <p className="text-[10px] text-zinc-500">Erros</p>
              <p className="text-lg font-bold text-red-400">{counters["voice_errors_total"] || 0}</p>
              <p className="text-[10px] text-zinc-600">desde restart</p>
            </div>
            <div>
              <p className="text-[10px] text-zinc-500">Rate Limited</p>
              <p className="text-lg font-bold text-yellow-400">{counters["voice_rate_limited_total"] || 0}</p>
              <p className="text-[10px] text-zinc-600">desde restart</p>
            </div>
          </div>
          {latencies["voice_latency_ms"] && (
            <div className="mt-3 pt-3 border-t border-zinc-800 grid grid-cols-3 gap-3">
              <div>
                <p className="text-[10px] text-zinc-500">Latência média</p>
                <p className="text-sm font-semibold text-zinc-300">{latencies["voice_latency_ms"].avgMs}ms</p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500">P95</p>
                <p className="text-sm font-semibold text-zinc-300">{latencies["voice_latency_ms"].p95Ms}ms</p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500">Max</p>
                <p className="text-sm font-semibold text-zinc-300">{latencies["voice_latency_ms"].maxMs}ms</p>
              </div>
            </div>
          )}
        </Card>

        {/* WhatsApp Metrics */}
        <Card className="p-5 border border-zinc-200 dark:border-zinc-800">
          <h3 className="text-sm font-semibold text-zinc-200 mb-4 flex items-center gap-2">
            <Phone className="w-4 h-4 text-green-400" />
            WhatsApp
          </h3>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-[10px] text-zinc-500">Msgs Enviadas</p>
              <p className="text-lg font-bold text-green-400">{counters["whatsapp_messages_sent_total"] || 0}</p>
              <p className="text-[10px] text-zinc-600">+{counters["whatsapp_messages_sent_today"] || 0} hoje</p>
            </div>
            <div>
              <p className="text-[10px] text-zinc-500">Falhas</p>
              <p className="text-lg font-bold text-red-400">{counters["whatsapp_messages_failed_total"] || 0}</p>
            </div>
            <div>
              <p className="text-[10px] text-zinc-500">Desconexões</p>
              <p className="text-lg font-bold text-yellow-400">{counters["whatsapp_disconnects_total"] || 0}</p>
              <p className="text-[10px] text-zinc-600">desde restart</p>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-zinc-800 grid grid-cols-2 gap-3">
            <div>
              <p className="text-[10px] text-zinc-500">Notificações OK</p>
              <p className="text-sm font-semibold text-green-300">{counters["notifications_sent_total"] || 0}</p>
              <p className="text-[10px] text-zinc-600">+{counters["notifications_sent_today"] || 0} hoje</p>
            </div>
            <div>
              <p className="text-[10px] text-zinc-500">Notificações Falha</p>
              <p className="text-sm font-semibold text-red-300">{counters["notifications_failed_total"] || 0}</p>
              <p className="text-[10px] text-zinc-600">+{counters["notifications_failed_today"] || 0} hoje</p>
            </div>
          </div>
          {latencies["whatsapp_send_latency_ms"] && (
            <div className="mt-3 pt-3 border-t border-zinc-800 grid grid-cols-3 gap-3">
              <div>
                <p className="text-[10px] text-zinc-500">Latência média</p>
                <p className="text-sm font-semibold text-zinc-300">{latencies["whatsapp_send_latency_ms"].avgMs}ms</p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500">P95</p>
                <p className="text-sm font-semibold text-zinc-300">{latencies["whatsapp_send_latency_ms"].p95Ms}ms</p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500">Max</p>
                <p className="text-sm font-semibold text-zinc-300">{latencies["whatsapp_send_latency_ms"].maxMs}ms</p>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* ─── WhatsApp Pool ────────────────────────── */}
      <Card className="p-5 border border-zinc-200 dark:border-zinc-800 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-cyan-400" />
            Pool de Números WhatsApp
          </h3>
          {poolCapacity && (
            <div className="flex items-center gap-3 text-xs">
              <span className="text-zinc-500">
                {poolCapacity.activeNumbers} ativo{poolCapacity.activeNumbers !== 1 ? "s" : ""}
              </span>
              <span className="text-zinc-500">•</span>
              <span className="text-zinc-400">
                {poolCapacity.totalDaily - poolCapacity.remainingToday}/{poolCapacity.totalDaily} msgs hoje
              </span>
              {poolCapacity.totalDaily > 0 && (
                <>
                  <span className="text-zinc-500">•</span>
                  <span className={cn(
                    "font-semibold",
                    capacityPercent > 80 ? "text-red-400" : capacityPercent > 50 ? "text-yellow-400" : "text-green-400"
                  )}>
                    {capacityPercent}%
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Capacity bar */}
        {poolCapacity && poolCapacity.totalDaily > 0 && (
          <div className="mb-4">
            <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  capacityPercent > 80 ? "bg-red-500" : capacityPercent > 50 ? "bg-yellow-500" : "bg-green-500"
                )}
                style={{ width: `${Math.min(capacityPercent, 100)}%` }}
              />
            </div>
            <p className="text-[10px] text-zinc-500 mt-1">
              {poolCapacity.remainingToday} mensagens restantes hoje
              {capacityPercent > 80 && " — considere adicionar mais números"}
            </p>
          </div>
        )}

        {/* Pool numbers list */}
        <div className="space-y-3 mb-4">
          {poolNumbers.length === 0 ? (
            <div className="text-center py-6 text-zinc-500 text-sm">
              <Phone className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p>Nenhum número no pool</p>
              <p className="text-xs mt-1">Adicione números para escalar o envio de notificações</p>
            </div>
          ) : (
            poolNumbers.map((num) => (
              <div
                key={num.id}
                className={cn(
                  "p-3 rounded-lg border flex items-center gap-3",
                  num.connectionState === "open"
                    ? "border-green-500/20 bg-green-500/5"
                    : num.connectionState === "connecting"
                    ? "border-yellow-500/20 bg-yellow-500/5"
                    : "border-red-500/20 bg-red-500/5"
                )}
              >
                {/* Status icon */}
                {num.connectionState === "open" ? (
                  <CheckCircle className="w-5 h-5 text-green-400 shrink-0" />
                ) : num.connectionState === "connecting" ? (
                  <RefreshCw className="w-5 h-5 text-yellow-400 animate-spin shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-400 shrink-0" />
                )}

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-200 truncate">{num.label}</p>
                  <p className="text-[10px] text-zinc-500">
                    {num.phone || "Aguardando QR scan"} •
                    Dia {num.warmupDay} de warmup •
                    {num.messagesToday}/{num.dailyLimit} msgs hoje
                  </p>
                  {num.lastErrors.length > 0 && (
                    <p className="text-[10px] text-red-400 mt-0.5 truncate">
                      Último erro: {num.lastErrors[num.lastErrors.length - 1].message}
                    </p>
                  )}
                </div>

                {/* Progress bar */}
                <div className="w-16 shrink-0">
                  <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        num.messagesToday / num.dailyLimit > 0.8 ? "bg-red-500" : "bg-green-500"
                      )}
                      style={{ width: `${Math.min((num.messagesToday / num.dailyLimit) * 100, 100)}%` }}
                    />
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1 shrink-0">
                  {num.hasQR && (
                    <button
                      onClick={() => handleGetQR(num.id)}
                      className="p-1.5 rounded-md hover:bg-zinc-700 text-blue-400"
                      title="Ver QR Code"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                  )}
                  {num.connectionState !== "open" && (
                    <button
                      onClick={() => handleReconnect(num.id)}
                      disabled={actionLoading === num.id}
                      className="p-1.5 rounded-md hover:bg-zinc-700 text-yellow-400 disabled:opacity-50"
                      title="Reconectar"
                    >
                      <RefreshCw className={cn("w-4 h-4", actionLoading === num.id && "animate-spin")} />
                    </button>
                  )}
                  <button
                    onClick={() => handleToggleNumber(num.id, !num.enabled)}
                    disabled={actionLoading === num.id}
                    className={cn("p-1.5 rounded-md hover:bg-zinc-700 disabled:opacity-50", num.enabled ? "text-green-400" : "text-zinc-500")}
                    title={num.enabled ? "Desativar" : "Ativar"}
                  >
                    <Power className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleRemoveNumber(num.id)}
                    disabled={actionLoading === num.id}
                    className="p-1.5 rounded-md hover:bg-zinc-700 text-red-400 disabled:opacity-50"
                    title="Remover"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Add number form */}
        <div className="flex items-center gap-2 pt-3 border-t border-zinc-800">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Nome do número (ex: Notificações 2)"
            className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-primary-500"
            onKeyDown={(e) => e.key === "Enter" && handleAddNumber()}
          />
          <button
            onClick={handleAddNumber}
            disabled={addingNumber || !newLabel.trim()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Plus className="w-4 h-4" />
            {addingNumber ? "Adicionando..." : "Adicionar"}
          </button>
        </div>
      </Card>

      {/* ─── Pool Strategy Guide ──────────────────── */}
      <Card className="p-5 border border-zinc-200 dark:border-zinc-800 mb-6">
        <h3 className="text-sm font-semibold text-zinc-200 mb-3 flex items-center gap-2">
          <Shield className="w-4 h-4 text-violet-400" />
          Guia de Escala — WhatsApp Pool
        </h3>
        <div className="space-y-3 text-xs text-zinc-400">
          <div>
            <p className="text-zinc-300 font-medium mb-1">Roteamento Fixo</p>
            <p>Usuários são atribuídos em blocos de <span className="text-zinc-200 font-semibold">30</span> por número, pela ordem de criação da conta. Usuários 1-30 → número 1, 31-60 → número 2, etc.</p>
          </div>
          <div>
            <p className="text-zinc-300 font-medium mb-1">Aquecimento (Warmup)</p>
            <p>Novos números começam com 20 msgs/dia e ganham +20/dia até o máximo de 150. Capacidade total atingida em ~7 dias.</p>
          </div>
          <div>
            <p className="text-zinc-300 font-medium mb-1">Quando adicionar mais números?</p>
            <p>Quando a barra de capacidade acima ficar acima de 80%, ou quando atingir 30 novos usuários verificados. Fórmula: <code className="bg-zinc-800 px-1 py-0.5 rounded text-zinc-300">ceil(total_usuários / 30)</code> = números necessários.</p>
          </div>
          <div className="pt-2 border-t border-zinc-800">
            <p className="text-zinc-500">
              Referência completa: <code className="bg-zinc-800 px-1 py-0.5 rounded text-zinc-400">docs/whatsapp-pool-strategy.md</code>
            </p>
          </div>
        </div>
      </Card>

      {/* ─── QR Code Modal ────────────────────────── */}
      {qrImage && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => { setQrImage(null); setQrNumberId(null); }}>
          <div className="bg-zinc-900 rounded-2xl p-6 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-zinc-100 mb-2 text-center">Escaneie o QR Code</h3>
            <p className="text-xs text-zinc-400 text-center mb-4">
              Abra o WhatsApp no celular → Menu → Aparelhos conectados → Conectar
            </p>
            <div className="flex justify-center mb-4">
              <img src={qrImage} alt="QR Code WhatsApp" className="w-64 h-64 rounded-xl" />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => qrNumberId && handleGetQR(qrNumberId)}
                className="flex-1 px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300 text-sm hover:bg-zinc-700"
              >
                Atualizar QR
              </button>
              <button
                onClick={() => { setQrImage(null); setQrNumberId(null); fetchData(); }}
                className="flex-1 px-4 py-2 rounded-lg bg-primary-500 text-white text-sm hover:bg-primary-600"
              >
                Conectado!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── System Info Footer ───────────────────── */}
      <Card className="p-4 border border-zinc-200 dark:border-zinc-800">
        <h3 className="text-sm font-semibold text-zinc-200 mb-3 flex items-center gap-2">
          <Server className="w-4 h-4 text-zinc-400" />
          Informações do Sistema
        </h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <p className="text-zinc-500">Node.js</p>
            <p className="text-zinc-300">{metrics?.system?.nodeVersion || "..."}</p>
          </div>
          <div>
            <p className="text-zinc-500">PID</p>
            <p className="text-zinc-300">{metrics?.system?.pid || "..."}</p>
          </div>
          <div>
            <p className="text-zinc-500">Uptime</p>
            <p className="text-zinc-300">{metrics ? formatUptime(metrics.system.uptime) : "..."}</p>
          </div>
          <div>
            <p className="text-zinc-500">Métricas desde</p>
            <p className="text-zinc-300">
              {metrics?.metrics?.startedAt
                ? new Date(metrics.metrics.startedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })
                : "..."
              }
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
