"use client";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import {
  Monitor,
  DollarSign,
  Clock,
  Image,
  AlertTriangle,
  RefreshCw,
  Power,
  PowerOff,
  Cpu,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Timer,
  User,
  ChevronRight,
  Wallet,
  TrendingUp,
  Loader2,
} from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { cn } from "@/lib/utils";
import Link from "next/link";

// ─── Types ───────────────────────────────────────────────────

interface RenderJob {
  id: string;
  userId: string | null;
  status: string;
  templateFile: string;
  assets: { slot: string; file: string }[] | null;
  gpuType: string | null;
  podId: string | null;
  durationSec: number | null;
  frames: number;
  outputUrl: string | null;
  costCents: number;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  user: { name: string | null; email: string } | null;
}

interface PodInfo {
  id: string;
  name: string;
  status: string;
  uptimeSeconds: number;
  costPerHr: number;
  adjustedCostPerHr: number;
  gpus: { id: string; gpuUtilPercent: number; memoryUtilPercent: number }[];
}

interface RunpodBilling {
  account: {
    balance: number;
    currentSpendPerHr: number;
    lifetimeSpend: number;
    underBalance: boolean;
    creditAlertThreshold: number;
    spendDetails: {
      gpuComputePerHour: number;
      localStoragePerHour: number;
      networkStoragePerHour: number;
    };
  } | null;
  dailyCharges: { date: string; amount: number; podCharges: number; diskCharges: number; type: string }[];
  podBilling: { date: string; amount: number; timeBilledMs: number }[];
}

interface UserCost {
  userId: string;
  name: string | null;
  email: string;
  renders: number;
  totalCostCents: number;
  avgDurationSec: number | null;
}

interface DailyCost {
  date: string;
  costCents: number;
  count: number;
}

interface Summary {
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  totalCostAllTimeCents: number;
  totalCostMonthCents: number;
  avgDurationSec: number | null;
}

interface RenderData {
  recentJobs: RenderJob[];
  summary: Summary;
  dailyCosts: DailyCost[];
  userCosts: UserCost[];
  pods: PodInfo[];
}

// ─── Helpers ─────────────────────────────────────────────────

function formatCost(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function formatUptime(sec: number): string {
  if (sec < 3600) return `${Math.floor(sec / 60)}min`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
}

function formatDate(d: string): string {
  return new Date(d).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}

function formatDateTime(d: string): string {
  return new Date(d).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateShort(d: string): string {
  const parts = d.split("-");
  return `${parts[2]}/${parts[1]}`;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof CheckCircle2 }> = {
  completed: { label: "Concluido", color: "text-green-400", icon: CheckCircle2 },
  running: { label: "Renderizando", color: "text-blue-400", icon: Loader2 },
  pending: { label: "Na fila", color: "text-amber-400", icon: Clock },
  failed: { label: "Erro", color: "text-red-400", icon: XCircle },
};

const POD_STATUS_COLORS: Record<string, string> = {
  RUNNING: "text-green-400",
  EXITED: "text-zinc-500",
  STARTING: "text-blue-400",
  STOPPING: "text-amber-400",
};

// ─── Bar Chart ───────────────────────────────────────────────

function MiniBarChart({ data, valueKey, color }: { data: DailyCost[]; valueKey: "costCents" | "count"; color: string }) {
  if (data.length === 0) return <p className="text-xs text-zinc-600 text-center py-4">Sem dados</p>;

  const values = data.map((d) => Number(d[valueKey]) || 0);
  const maxVal = Math.max(...values, 1);
  const barWidth = Math.max(4, Math.min(16, Math.floor(280 / data.length)));

  return (
    <div className="flex items-end gap-0.5 h-24 justify-center">
      {data.map((d, i) => {
        const val = Number(d[valueKey]) || 0;
        const height = Math.max(2, (val / maxVal) * 80);
        return (
          <div key={i} className="flex flex-col items-center group relative">
            <div
              className="rounded-t transition-all hover:opacity-80"
              style={{
                width: barWidth,
                height,
                backgroundColor: color,
                opacity: 0.7 + (val / maxVal) * 0.3,
              }}
            />
            <div className="absolute bottom-full mb-1 hidden group-hover:block z-10">
              <div className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[10px] text-zinc-300 whitespace-nowrap">
                {formatDateShort(d.date)}: {valueKey === "costCents" ? formatCost(val) : `${val} renders`}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Progress bar ────────────────────────────────────────────

function HBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
      <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────

export default function AdminRendersPage() {
  const [data, setData] = useState<RenderData | null>(null);
  const [billing, setBilling] = useState<RunpodBilling | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [podAction, setPodAction] = useState<string | null>(null);

  const fetchData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const [rendersRes, billingRes] = await Promise.all([
          fetch("/api/admin/renders"),
          fetch("/api/admin/runpod").catch(() => null),
        ]);
        if (rendersRes.status === 403) {
          setError("Acesso negado");
          return;
        }
        if (!rendersRes.ok) throw new Error("Erro ao carregar");
        setData(await rendersRes.json());
        if (billingRes?.ok) {
          setBilling(await billingRes.json());
        }
        setError(null);
      } catch {
        setError("Erro ao carregar dados");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handlePodAction(podId: string, action: "start-pod" | "stop-pod") {
    setPodAction(podId);
    try {
      const res = await fetch("/api/admin/renders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, podId }),
      });
      if (res.ok) {
        // Wait a bit then refresh
        setTimeout(() => fetchData(true), 2000);
      }
    } catch {
      // ignore
    } finally {
      setPodAction(null);
    }
  }

  // Loading
  if (loading) {
    return (
      <div className="min-h-screen bg-surface-base p-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="h-8 w-48 bg-zinc-800 rounded animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-surface-card rounded-xl animate-pulse" />
            ))}
          </div>
          <div className="h-64 bg-surface-card rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  // Error
  if (error && !data) {
    return (
      <div className="min-h-screen bg-surface-base flex items-center justify-center">
        <Card className="p-8 text-center max-w-sm">
          <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-zinc-100 mb-2">{error}</h1>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 text-xs bg-primary-600 text-white rounded-lg hover:bg-primary-500 transition-colors"
          >
            Recarregar
          </button>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const { summary, recentJobs, dailyCosts, userCosts, pods } = data;

  return (
    <div className="min-h-screen bg-surface-base p-4 lg:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-zinc-400" />
          </Link>
          <div className="w-10 h-10 rounded-xl bg-cyan-900/30 flex items-center justify-center">
            <Monitor className="w-5 h-5 text-cyan-400" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-zinc-100">Render Pipeline</h1>
            <p className="text-xs text-zinc-500">{summary.totalJobs} renders registrados</p>
          </div>
          <button
            onClick={() => fetchData(true)}
            disabled={refreshing}
            className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4 text-zinc-400", refreshing && "animate-spin")} />
          </button>
        </div>

        {/* ═══ 1. OVERVIEW CARDS ═══ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Image className="w-4 h-4 text-cyan-400" />
              <span className="text-xs text-zinc-500">Total Renders</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{summary.totalJobs}</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[10px] text-green-400">{summary.completedJobs} ok</span>
              {summary.failedJobs > 0 && (
                <span className="text-[10px] text-red-400">{summary.failedJobs} erro</span>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="w-4 h-4 text-green-400" />
              <span className="text-xs text-zinc-500">Custo Total</span>
            </div>
            <p className="text-2xl font-bold text-green-400">{formatCost(summary.totalCostAllTimeCents)}</p>
            <p className="text-[10px] text-zinc-600 mt-1">
              {formatCost(summary.totalCostMonthCents)} este mes
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Timer className="w-4 h-4 text-amber-400" />
              <span className="text-xs text-zinc-500">Tempo Medio</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">
              {summary.avgDurationSec ? formatDuration(summary.avgDurationSec) : "--"}
            </p>
            <p className="text-[10px] text-zinc-600 mt-1">por render</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="w-4 h-4 text-primary-400" />
              <span className="text-xs text-zinc-500">Custo Medio</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">
              {summary.completedJobs > 0
                ? formatCost(Math.round(summary.totalCostAllTimeCents / summary.completedJobs))
                : "--"}
            </p>
            <p className="text-[10px] text-zinc-600 mt-1">por render</p>
          </Card>
        </div>

        {/* ═══ 1.5. RUNPOD ACCOUNT ═══ */}
        {billing?.account && (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            <Card className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <Wallet className="w-4 h-4 text-emerald-400" />
                <span className="text-xs text-zinc-500">Saldo RunPod</span>
                {billing.account.underBalance && (
                  <span className="ml-auto px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500/20 text-red-400 animate-pulse">
                    BAIXO
                  </span>
                )}
              </div>
              <p className={cn("text-2xl font-bold", billing.account.underBalance ? "text-red-400" : "text-emerald-400")}>
                ${(billing.account.balance ?? 0).toFixed(2)}
              </p>
              <p className="text-[10px] text-zinc-600 mt-1">
                Alerta: ${(billing.account.creditAlertThreshold ?? 0).toFixed(2)}
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="w-4 h-4 text-amber-400" />
                <span className="text-xs text-zinc-500">Gasto/hora Atual</span>
              </div>
              <p className="text-2xl font-bold text-amber-400">
                ${(billing.account.currentSpendPerHr ?? 0).toFixed(4)}
              </p>
              <div className="text-[10px] text-zinc-600 mt-1 space-y-0.5">
                <p>GPU: ${(billing.account.spendDetails?.gpuComputePerHour ?? 0).toFixed(4)}/hr</p>
                <p>Storage: ${((billing.account.spendDetails?.localStoragePerHour ?? 0) + (billing.account.spendDetails?.networkStoragePerHour ?? 0)).toFixed(4)}/hr</p>
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <DollarSign className="w-4 h-4 text-primary-400" />
                <span className="text-xs text-zinc-500">Gasto Lifetime</span>
              </div>
              <p className="text-2xl font-bold text-primary-400">
                ${(billing.account.lifetimeSpend ?? 0).toFixed(2)}
              </p>
              <p className="text-[10px] text-zinc-600 mt-1">total na RunPod</p>
            </Card>
          </div>
        )}

        {/* ═══ 2. POD STATUS ═══ */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-zinc-100">RunPod — Status</h2>
          </div>
          {pods.length === 0 ? (
            <p className="text-xs text-zinc-600 text-center py-4">Nenhum pod configurado</p>
          ) : (
            <div className="space-y-3">
              {pods.map((pod) => {
                const isRunning = pod.status === "RUNNING";
                return (
                  <div
                    key={pod.id}
                    className="flex items-center gap-4 p-3 rounded-lg bg-zinc-800/40 border border-zinc-700/30"
                  >
                    {/* Status dot */}
                    <div className={cn("w-2.5 h-2.5 rounded-full", isRunning ? "bg-green-400 animate-pulse" : "bg-zinc-600")} />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-zinc-200">{pod.name}</p>
                        <span className={cn("text-[10px] font-medium", POD_STATUS_COLORS[pod.status] || "text-zinc-500")}>
                          {pod.status}
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-600">
                        ID: {pod.id}
                        {pod.adjustedCostPerHr > 0 && (
                          <> · ${pod.adjustedCostPerHr.toFixed(2)}/hr</>
                        )}
                        {isRunning && pod.uptimeSeconds > 0 && (
                          <> · Uptime: {formatUptime(pod.uptimeSeconds)}</>
                        )}
                        {isRunning && pod.uptimeSeconds > 0 && pod.adjustedCostPerHr > 0 && (
                          <> · Custo sessão: ${((pod.uptimeSeconds / 3600) * pod.adjustedCostPerHr).toFixed(4)}</>
                        )}
                      </p>
                    </div>

                    {/* GPU util */}
                    {isRunning && pod.gpus.length > 0 && (
                      <div className="text-right">
                        <p className="text-[10px] text-zinc-500">GPU</p>
                        <p className="text-xs font-medium text-cyan-400">
                          {pod.gpus[0].gpuUtilPercent}%
                        </p>
                      </div>
                    )}

                    {/* Action button */}
                    <button
                      onClick={() => handlePodAction(pod.id, isRunning ? "stop-pod" : "start-pod")}
                      disabled={podAction === pod.id}
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                        isRunning
                          ? "bg-red-500/10 text-red-400 hover:bg-red-500/20"
                          : "bg-green-500/10 text-green-400 hover:bg-green-500/20",
                        podAction === pod.id && "opacity-50"
                      )}
                    >
                      {podAction === pod.id ? (
                        <DotSpinner size="xs" />
                      ) : isRunning ? (
                        <PowerOff className="w-3.5 h-3.5" />
                      ) : (
                        <Power className="w-3.5 h-3.5" />
                      )}
                      {isRunning ? "Parar" : "Iniciar"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* ═══ 3. DAILY COSTS CHART ═══ */}
        {dailyCosts.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <DollarSign className="w-4 h-4 text-green-400" />
                <h2 className="text-sm font-semibold text-zinc-100">Custo Diario — 30 dias</h2>
              </div>
              <MiniBarChart data={dailyCosts} valueKey="costCents" color="#10B981" />
            </Card>

            <Card className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <Image className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-zinc-100">Renders por Dia — 30 dias</h2>
              </div>
              <MiniBarChart data={dailyCosts} valueKey="count" color="#06B6D4" />
            </Card>
          </div>
        )}

        {/* ═══ 4. PER-USER COSTS ═══ */}
        {userCosts.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <User className="w-4 h-4 text-primary-400" />
              <h2 className="text-sm font-semibold text-zinc-100">Custo por Usuario</h2>
            </div>
            <div className="space-y-3">
              {userCosts.map((uc) => {
                const maxCost = userCosts[0]?.totalCostCents || 1;
                return (
                  <div key={uc.userId}>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-zinc-300">{uc.name || uc.email}</span>
                        <span className="text-[10px] text-zinc-600">{uc.renders} renders</span>
                      </div>
                      <div className="flex items-center gap-3">
                        {uc.avgDurationSec && (
                          <span className="text-[10px] text-zinc-600">
                            avg {formatDuration(uc.avgDurationSec)}
                          </span>
                        )}
                        <span className="text-xs font-medium text-green-400">
                          {formatCost(uc.totalCostCents)}
                        </span>
                      </div>
                    </div>
                    <HBar value={uc.totalCostCents} max={maxCost} color="bg-green-500" />
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* ═══ 5. RECENT JOBS TABLE ═══ */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Image className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Renders Recentes</h2>
            <span className="text-[10px] text-zinc-600 ml-auto">{recentJobs.length} ultimos</span>
          </div>

          {recentJobs.length === 0 ? (
            <div className="text-center py-12">
              <Image className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
              <p className="text-sm text-zinc-500">Nenhum render registrado</p>
              <p className="text-xs text-zinc-600 mt-1">
                Os renders serao rastreados aqui automaticamente
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-4 px-4">
              <table className="w-full text-sm min-w-[700px]">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
                    <th className="text-left py-2.5 px-3">Status</th>
                    <th className="text-left py-2.5 px-3">Template</th>
                    <th className="text-left py-2.5 px-3">Usuario</th>
                    <th className="text-right py-2.5 px-3">GPU</th>
                    <th className="text-right py-2.5 px-3">Duracao</th>
                    <th className="text-right py-2.5 px-3">Custo</th>
                    <th className="text-left py-2.5 px-3">Data</th>
                    <th className="text-left py-2.5 px-3">Output</th>
                  </tr>
                </thead>
                <tbody>
                  {recentJobs.map((job) => {
                    const statusConf = STATUS_CONFIG[job.status] || STATUS_CONFIG.pending;
                    const StatusIcon = statusConf.icon;
                    return (
                      <tr key={job.id} className="hover:bg-zinc-800/30 transition-colors">
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <StatusIcon className={cn("w-3.5 h-3.5", statusConf.color, job.status === "running" && "animate-spin")} />
                            <span className={cn("text-xs font-medium", statusConf.color)}>
                              {statusConf.label}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-zinc-300 max-w-[150px] truncate">
                          {job.templateFile}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-zinc-400 max-w-[120px] truncate">
                          {job.user?.name || job.user?.email || "--"}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-zinc-500 text-right whitespace-nowrap">
                          {job.gpuType || "CPU"}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-zinc-400 text-right whitespace-nowrap">
                          {job.durationSec ? formatDuration(job.durationSec) : "--"}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-green-400 text-right whitespace-nowrap font-medium">
                          {formatCost(job.costCents)}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-zinc-500 whitespace-nowrap">
                          {formatDateTime(job.createdAt)}
                        </td>
                        <td className="py-2.5 px-3">
                          {job.outputUrl ? (
                            <a
                              href={job.outputUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] text-cyan-400 hover:text-cyan-300 flex items-center gap-0.5"
                            >
                              Ver <ChevronRight className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-[10px] text-zinc-700">--</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
