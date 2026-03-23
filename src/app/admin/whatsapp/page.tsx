"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Wifi, WifiOff, RefreshCw, Smartphone, LogOut,
  AlertTriangle, CheckCircle, ShieldAlert, Users,
  MessageSquare, TrendingUp, BarChart2,
} from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";

// ── Types ─────────────────────────────────────────────────────────────
type RiskLevel = "safe" | "caution" | "warning" | "danger";

interface UserStat {
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  verified: boolean;
  optIn: boolean;
  total24h: number;
  total7d: number;
  totalAll: number;
  avg7d: number;
  risk: RiskLevel;
}

interface DailyPoint { date: string; count: number; }
interface CategoryStat { category: string; count: number; }

interface Stats {
  summary: {
    total24h: number;
    total7d: number;
    avgDaily30: number;
    avgPerUser: number;
    registeredCount: number;
    globalRisk: RiskLevel;
  };
  users: UserStat[];
  daily: DailyPoint[];
  categories: CategoryStat[];
  thresholds: { safe: number; caution: number; warning: number };
}

// ── Helpers ───────────────────────────────────────────────────────────
const RISK_COLOR: Record<RiskLevel, string> = {
  safe: "text-green-400",
  caution: "text-yellow-400",
  warning: "text-orange-400",
  danger: "text-red-400",
};

const RISK_BG: Record<RiskLevel, string> = {
  safe: "bg-green-500/10 border-green-500/20",
  caution: "bg-yellow-500/10 border-yellow-500/20",
  warning: "bg-orange-500/10 border-orange-500/20",
  danger: "bg-red-500/10 border-red-500/20",
};

const RISK_LABEL: Record<RiskLevel, string> = {
  safe: "Seguro",
  caution: "Atenção",
  warning: "Risco",
  danger: "Perigo",
};

const RISK_ICON: Record<RiskLevel, React.ReactNode> = {
  safe: <CheckCircle className="w-4 h-4" />,
  caution: <AlertTriangle className="w-4 h-4" />,
  warning: <ShieldAlert className="w-4 h-4" />,
  danger: <ShieldAlert className="w-4 h-4" />,
};

const CATEGORY_LABEL: Record<string, string> = {
  checkin_reminder: "Lembrete de check-in",
  checkout_reminder: "Lembrete de check-out",
  habit_reminder: "Hábitos",
  streak_risk: "Risco de streak",
  daily_summary: "Resumo diário",
  medicine_followup: "Medicamentos",
  event_reminder: "Eventos",
  other: "Outros",
};

function fmtDate(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

function RiskBadge({ level }: { level: RiskLevel }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${RISK_BG[level]} ${RISK_COLOR[level]}`}>
      {RISK_ICON[level]}
      {RISK_LABEL[level]}
    </span>
  );
}

// Simple bar chart for daily data
function MiniBarChart({ data }: { data: DailyPoint[] }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <div className="flex items-end gap-1 h-16">
      {data.map((d) => (
        <div key={d.date} className="flex-1 flex flex-col items-center gap-0.5 group relative">
          <div
            className="w-full rounded-sm bg-violet-500/60 hover:bg-violet-400 transition-colors"
            style={{ height: `${Math.max((d.count / max) * 56, d.count > 0 ? 4 : 0)}px` }}
          />
          <span className="text-[9px] text-zinc-500 hidden group-hover:block absolute -bottom-4 whitespace-nowrap">
            {fmtDate(d.date)}: {d.count}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────
export default function AdminWhatsAppPage() {
  const [state, setState] = useState<string>("disconnected");
  const [qr, setQr] = useState<string | null>(null);
  const [number, setNumber] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [polling, setPolling] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/whatsapp");
      if (!res.ok) return;
      const data = await res.json();
      setState(data.state);
      setQr(data.qr);
      setNumber(data.number);
      setName(data.name);
    } catch {}
  }, []);

  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const res = await fetch("/api/admin/whatsapp-stats");
      if (!res.ok) return;
      setStats(await res.json());
    } catch {}
    setStatsLoading(false);
  }, []);

  const handleConnect = async () => {
    setLoading(true);
    setQr(null);
    try {
      const res = await fetch("/api/admin/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "connect" }),
      });
      const data = await res.json();
      setState(data.state);
      setQr(data.qr);
      setNumber(data.number);
      setName(data.name);
      if (data.state !== "open") setPolling(true);
    } catch {}
    setLoading(false);
  };

  const handleDisconnect = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disconnect" }),
      });
      const data = await res.json();
      setState(data.state);
      setQr(null);
      setNumber(null);
      setName(null);
      setPolling(false);
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    if (!polling) return;
    const interval = setInterval(fetchStatus, 3000);
    return () => clearInterval(interval);
  }, [polling, fetchStatus]);

  useEffect(() => {
    if (state === "open") setPolling(false);
  }, [state]);

  useEffect(() => {
    fetchStatus();
    fetchStats();
  }, [fetchStatus, fetchStats]);

  return (
    <div className="min-h-screen bg-white dark:bg-surface-base p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">WhatsApp — Lumeon</h1>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* ── Connection card ── */}
          <Card className="p-6 space-y-6">
            <div className="text-center">
              <p className="text-sm text-zinc-500">Número que envia notificações</p>
            </div>

            <div className="flex items-center justify-center gap-2">
              {state === "open" ? (
                <><Wifi className="w-5 h-5 text-green-500" /><span className="text-green-400 font-medium">Conectado</span></>
              ) : state === "connecting" ? (
                <><DotSpinner size="sm" className="text-yellow-500" /><span className="text-yellow-400 font-medium">Conectando...</span></>
              ) : (
                <><WifiOff className="w-5 h-5 text-red-500" /><span className="text-red-400 font-medium">Desconectado</span></>
              )}
            </div>

            {state === "open" && (
              <>
                <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 text-center space-y-1">
                  <Smartphone className="w-8 h-8 text-green-500 mx-auto mb-2" />
                  <p className="text-lg font-bold text-green-400">+{number}</p>
                  {name && <p className="text-sm text-zinc-400">{name}</p>}
                  <p className="text-xs text-zinc-500 mt-2">Notificações ativas</p>
                </div>
                <Button variant="secondary" onClick={handleDisconnect} disabled={loading} className="w-full gap-2">
                  {loading ? <DotSpinner size="sm" /> : <LogOut className="w-4 h-4" />}
                  Desconectar
                </Button>
              </>
            )}

            {qr && state !== "open" && (
              <div className="space-y-3">
                <div className="bg-white rounded-xl p-4 mx-auto w-fit">
                  <img src={qr} alt="QR Code" className="w-64 h-64" />
                </div>
                <div className="text-center space-y-1">
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 font-medium">Escaneie com o WhatsApp</p>
                  <p className="text-xs text-zinc-500">Abra o WhatsApp &gt; Dispositivos vinculados &gt; Vincular dispositivo</p>
                </div>
              </div>
            )}

            {state !== "open" && !qr && (
              <Button onClick={handleConnect} disabled={loading} className="w-full gap-2">
                {loading ? <DotSpinner size="sm" /> : <RefreshCw className="w-4 h-4" />}
                {loading ? "Gerando QR Code..." : "Conectar WhatsApp"}
              </Button>
            )}

            {qr && state !== "open" && (
              <Button variant="secondary" onClick={handleConnect} disabled={loading} className="w-full gap-2">
                {loading ? <DotSpinner size="sm" /> : <RefreshCw className="w-4 h-4" />}
                Gerar novo QR Code
              </Button>
            )}
          </Card>

          {/* ── Summary card ── */}
          <Card className="p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-zinc-100 flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-violet-400" />
                Visão Geral
              </h2>
              {stats && <RiskBadge level={stats.summary.globalRisk} />}
            </div>

            {statsLoading ? (
              <div className="flex justify-center py-8"><DotSpinner size="md" /></div>
            ) : stats ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: "Enviadas (24h)", value: stats.summary.total24h, icon: <MessageSquare className="w-4 h-4" /> },
                    { label: "Enviadas (7 dias)", value: stats.summary.total7d, icon: <TrendingUp className="w-4 h-4" /> },
                    { label: "Média/dia (30d)", value: stats.summary.avgDaily30, icon: <BarChart2 className="w-4 h-4" /> },
                    { label: "Usuários cadastrados", value: stats.summary.registeredCount, icon: <Users className="w-4 h-4" /> },
                  ].map((item) => (
                    <div key={item.label} className="bg-surface-elevated rounded-xl p-3 space-y-1">
                      <div className="flex items-center gap-1.5 text-zinc-400 text-xs">
                        {item.icon}
                        {item.label}
                      </div>
                      <p className="text-xl font-bold text-zinc-100">{item.value}</p>
                    </div>
                  ))}
                </div>

                {stats.summary.registeredCount > 0 && (
                  <div className="text-sm text-zinc-400">
                    Média de <span className="text-zinc-200 font-medium">{stats.summary.avgPerUser}</span> msgs/dia por usuário cadastrado
                  </div>
                )}

                {/* Risk thresholds reference */}
                <div className="text-xs text-zinc-500 space-y-0.5">
                  <p className="font-medium text-zinc-400 mb-1">Limites de risco (msgs/24h — total)</p>
                  <p>🟢 Seguro: &lt;{stats.thresholds.safe} &nbsp; 🟡 Atenção: {stats.thresholds.safe}–{stats.thresholds.caution} &nbsp; 🟠 Risco: {stats.thresholds.caution}–{stats.thresholds.warning} &nbsp; 🔴 Perigo: &gt;{stats.thresholds.warning}</p>
                </div>
              </>
            ) : (
              <p className="text-sm text-zinc-500 text-center py-4">Erro ao carregar estatísticas</p>
            )}
          </Card>
        </div>

        {/* ── Daily chart ── */}
        {stats && stats.daily.length > 0 && (
          <Card className="p-6 space-y-4">
            <h2 className="font-semibold text-zinc-100 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-violet-400" />
              Envios por Dia — Últimos 14 dias
            </h2>
            <MiniBarChart data={stats.daily} />
            <div className="flex justify-between text-xs text-zinc-500 mt-1">
              <span>{fmtDate(stats.daily[0]?.date || "")}</span>
              <span>{fmtDate(stats.daily[stats.daily.length - 1]?.date || "")}</span>
            </div>
          </Card>
        )}

        {/* ── Per-user table ── */}
        {stats && stats.users.length > 0 && (
          <Card className="p-6 space-y-4">
            <h2 className="font-semibold text-zinc-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-violet-400" />
              Envios por Usuário
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-zinc-500 border-b border-slate-700/50">
                    <th className="pb-2 font-medium">Usuário</th>
                    <th className="pb-2 font-medium text-right">24h</th>
                    <th className="pb-2 font-medium text-right">7 dias</th>
                    <th className="pb-2 font-medium text-right">Total</th>
                    <th className="pb-2 font-medium text-right">Média/dia</th>
                    <th className="pb-2 font-medium text-center">Risco</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {stats.users.map((u) => (
                    <tr key={u.userId} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-4">
                        <p className="font-medium text-zinc-200">{u.name}</p>
                        <p className="text-xs text-zinc-500">{u.phone || u.email}</p>
                        {!u.optIn && <span className="text-xs text-zinc-600">sem opt-in</span>}
                      </td>
                      <td className="py-2.5 text-right font-mono text-zinc-300">{u.total24h}</td>
                      <td className="py-2.5 text-right font-mono text-zinc-300">{u.total7d}</td>
                      <td className="py-2.5 text-right font-mono text-zinc-400">{u.totalAll}</td>
                      <td className="py-2.5 text-right font-mono text-zinc-400">{u.avg7d}</td>
                      <td className="py-2.5 text-center"><RiskBadge level={u.risk} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-zinc-500">Risco por usuário: ⚠️ Atenção ≥5/dia · 🟠 Risco &gt;10/dia</p>
          </Card>
        )}

        {/* ── Category breakdown ── */}
        {stats && stats.categories.length > 0 && (
          <Card className="p-6 space-y-4">
            <h2 className="font-semibold text-zinc-100 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-violet-400" />
              Categorias — Últimos 7 dias
            </h2>
            <div className="space-y-2">
              {stats.categories.map((c) => {
                const total7d = stats.summary.total7d || 1;
                const pct = Math.round((c.count / total7d) * 100);
                return (
                  <div key={c.category} className="flex items-center gap-3">
                    <span className="text-sm text-zinc-400 w-44 shrink-0">
                      {CATEGORY_LABEL[c.category] || c.category}
                    </span>
                    <div className="flex-1 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="h-full bg-violet-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-sm font-mono text-zinc-300 w-12 text-right">{c.count}</span>
                    <span className="text-xs text-zinc-500 w-8 text-right">{pct}%</span>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* ── Risk warnings ── */}
        {stats && (stats.summary.globalRisk === "warning" || stats.summary.globalRisk === "danger") && (
          <div className={`flex items-start gap-3 p-4 rounded-xl border ${RISK_BG[stats.summary.globalRisk]}`}>
            <ShieldAlert className={`w-5 h-5 mt-0.5 shrink-0 ${RISK_COLOR[stats.summary.globalRisk]}`} />
            <div>
              <p className={`font-semibold ${RISK_COLOR[stats.summary.globalRisk]}`}>
                {stats.summary.globalRisk === "danger" ? "Volume de envio muito alto!" : "Volume de envio elevado"}
              </p>
              <p className="text-sm text-zinc-400 mt-0.5">
                {stats.summary.total24h} mensagens nas últimas 24h. Números com alto volume de envio correm risco de bloqueio pelo WhatsApp.
                Considere reduzir a frequência das notificações ou revisar os filtros de envio.
              </p>
            </div>
          </div>
        )}

        {stats && stats.users.some((u) => u.risk === "warning" || u.risk === "danger") && (
          <div className="bg-orange-500/10 border border-orange-500/20 p-4 rounded-xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-orange-400">Usuários com alto volume individual</p>
              <ul className="text-sm text-zinc-400 mt-1 space-y-0.5">
                {stats.users
                  .filter((u) => u.risk === "warning" || u.risk === "danger")
                  .map((u) => (
                    <li key={u.userId}>
                      <span className="text-zinc-200">{u.name}</span> — {u.total24h} msgs nas últimas 24h
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <Button variant="secondary" onClick={fetchStats} disabled={statsLoading} className="gap-2 text-sm">
            {statsLoading ? <DotSpinner size="sm" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Atualizar estatísticas
          </Button>
        </div>
      </div>
    </div>
  );
}
