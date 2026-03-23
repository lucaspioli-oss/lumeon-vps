"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Card } from "@/components/ui/card";
import {
  DollarSign,
  Sparkles,
  Monitor,
  RefreshCw,
  ArrowLeft,
  TrendingUp,
  User,
  PieChart,
  BarChart3,
  Wallet,
  Plus,
  Trash2,
  X,
  Receipt,
  RotateCw,
  Cpu,
  AlertTriangle,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";

// ─── Types ───────────────────────────────────────────────────

interface Totals {
  allTime: { ai: number; render: number; manual: number; total: number };
  month: { ai: number; render: number; manual: number; total: number };
  aiCalls: number;
  aiCallsMonth: number;
  renders: number;
  rendersMonth: number;
}

interface DailyCost {
  date: string;
  aiCents: number;
  renderCents: number;
  manualCents: number;
  totalCents: number;
}

interface UserCost {
  userId: string;
  name: string | null;
  email: string;
  aiCalls: number;
  aiCostCents: number;
  renders: number;
  renderCostCents: number;
  totalCostCents: number;
}

interface AiByType {
  type: string;
  calls: number;
  costCents: number;
}

interface ManualCostEntry {
  id: string;
  description: string;
  category: string;
  costCents: number;
  date: string;
  recurring: boolean;
  notes: string | null;
}

interface OpenAIBalance {
  total: number;
  used: number;
  available: number;
}

interface CostData {
  totals: Totals;
  combinedDaily: DailyCost[];
  perUser: UserCost[];
  aiByType: AiByType[];
  manualCosts: ManualCostEntry[];
  totalUsers: number;
  openaiBalance: OpenAIBalance | null;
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

// ─── Helpers ─────────────────────────────────────────────────

function formatCost(cents: number): string {
  if (cents >= 100) return `$${(cents / 100).toFixed(2)}`;
  return `$${(cents / 100).toFixed(4)}`;
}

function formatBRL(cents: number): string {
  return `R$ ${(cents / 100).toFixed(2).replace(".", ",")}`;
}

function formatDateShort(d: string): string {
  const parts = d.split("-");
  return `${parts[2]}/${parts[1]}`;
}

function formatDateFull(d: string): string {
  const parts = d.split("-");
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const TYPE_LABELS: Record<string, string> = {
  meal_plan_generate: "Gerar Plano",
  meal_plan_adjust: "Ajustar Plano",
  meal_estimate_text: "Estimar Texto",
  meal_estimate_photo: "Estimar Foto",
  meal_estimate_label: "Estimar Rótulo",
  meal_analysis: "Análise Refeição",
  meal_plan_swap: "Trocar Refeição",
  transaction_classify: "Classif. Despesas",
  financial_analysis: "Análise Financeira",
  dashboard_analysis: "Análise Dashboard",
  voice_transcribe: "Transcrever Voz",
  voice_process: "Processar Voz",
  voice_tts: "Texto pra Fala",
  statement_parse: "Parse Extrato",
  statement_classify: "Classif. Extrato",
  whatsapp_process: "WhatsApp",
};

const CATEGORY_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  vps: { label: "VPS", color: "text-blue-400", bg: "bg-blue-500/15" },
  domain: { label: "Domínio", color: "text-emerald-400", bg: "bg-emerald-500/15" },
  database: { label: "Banco de Dados", color: "text-amber-400", bg: "bg-amber-500/15" },
  storage: { label: "Armazenamento", color: "text-pink-400", bg: "bg-pink-500/15" },
  service: { label: "Serviço", color: "text-purple-400", bg: "bg-purple-500/15" },
  other: { label: "Outro", color: "text-zinc-400", bg: "bg-zinc-500/15" },
};

// ─── Stacked Bar Chart ──────────────────────────────────────

function StackedBarChart({ data }: { data: DailyCost[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (data.length === 0) return <p className="text-xs text-zinc-600 text-center py-6">Sem dados</p>;

  const W = 700, H = 180, PL = 55, PR = 16, PT = 16, PB = 28;
  const cW = W - PL - PR;
  const cH = H - PT - PB;

  const maxVal = Math.max(...data.map((d) => d.totalCents), 1);
  const barW = Math.max(4, Math.min(20, Math.floor(cW / data.length) - 2));

  const toX = (i: number) => PL + (i / Math.max(data.length - 1, 1)) * cW;
  const toH = (v: number) => (v / maxVal) * cH;

  const yTicks = [0, maxVal * 0.5, maxVal];
  const xStep = Math.max(1, Math.ceil(data.length / 6));
  const xLabels = data.map((_, i) => i).filter((i) => i % xStep === 0 || i === data.length - 1);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || data.length < 2) return;
    const rect = svg.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * W;
    let closest = 0, closestDist = Infinity;
    for (let i = 0; i < data.length; i++) {
      const dist = Math.abs(toX(i) - mouseX);
      if (dist < closestDist) { closestDist = dist; closest = i; }
    }
    setHoverIdx(closest);
  };

  const hoverData = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto cursor-crosshair"
      preserveAspectRatio="xMidYMid meet"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHoverIdx(null)}
    >
      {/* Y grid + labels */}
      {yTicks.map((v, i) => {
        const y = PT + cH - toH(v);
        return (
          <g key={`yg-${i}`}>
            <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#1A1B20" strokeWidth="0.8" />
            <text x={PL - 8} y={y + 4} fill="#3A3D45" fontSize="10" fontFamily="system-ui" textAnchor="end">
              ${(v / 100).toFixed(2)}
            </text>
          </g>
        );
      })}

      {/* X labels */}
      {xLabels.map((idx) => (
        <text key={`xl-${idx}`} x={toX(idx)} y={H - 4} fill="#3A3D45" fontSize="9" fontFamily="system-ui" textAnchor="middle">
          {formatDateShort(data[idx].date)}
        </text>
      ))}

      {/* Stacked bars */}
      {data.map((d, i) => {
        const x = toX(i) - barW / 2;
        const manualH = toH(d.manualCents);
        const renderH = toH(d.renderCents);
        const aiH = toH(d.aiCents);
        const baseY = PT + cH;
        return (
          <g key={i} opacity={hoverIdx === null || hoverIdx === i ? 1 : 0.4}>
            {/* Manual (bottom) */}
            {manualH > 0 && (
              <rect x={x} y={baseY - manualH} width={barW} height={manualH} rx={2} fill="#F59E0B" />
            )}
            {/* Render (middle) */}
            {renderH > 0 && (
              <rect x={x} y={baseY - manualH - renderH} width={barW} height={renderH} rx={2} fill="#06B6D4" />
            )}
            {/* AI (top) */}
            {aiH > 0 && (
              <rect x={x} y={baseY - manualH - renderH - aiH} width={barW} height={aiH} rx={2} fill="#8B5CF6" />
            )}
          </g>
        );
      })}

      {/* Hover tooltip */}
      {hoverIdx !== null && hoverData && (() => {
        const hasManual = hoverData.manualCents > 0;
        const tooltipH = hasManual ? 62 : 48;
        const tooltipW = hasManual ? 160 : 130;
        const tx = Math.min(toX(hoverIdx) - tooltipW / 2, W - PR - tooltipW);
        const ty = Math.max(PT, 10);
        return (
          <>
            <line x1={toX(hoverIdx)} y1={PT} x2={toX(hoverIdx)} y2={PT + cH} stroke="#555" strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
            <rect x={tx} y={ty} width={tooltipW} height={tooltipH} rx={6} fill="#18191E" stroke="#2A2B32" strokeWidth="1" opacity="0.95" />
            <text x={tx + tooltipW / 2} y={ty + 14} fill="#8A8F98" fontSize="9" fontFamily="system-ui" textAnchor="middle">
              {formatDateShort(hoverData.date)}
            </text>
            <text x={tx + tooltipW * 0.25} y={ty + 28} fill="#8B5CF6" fontSize="10" fontFamily="system-ui" textAnchor="middle">
              IA {formatCost(hoverData.aiCents)}
            </text>
            <text x={tx + tooltipW * 0.75} y={ty + 28} fill="#06B6D4" fontSize="10" fontFamily="system-ui" textAnchor="middle">
              GPU {formatCost(hoverData.renderCents)}
            </text>
            {hasManual && (
              <text x={tx + tooltipW / 2} y={ty + 42} fill="#F59E0B" fontSize="10" fontFamily="system-ui" textAnchor="middle">
                Manual {formatBRL(hoverData.manualCents)}
              </text>
            )}
            <text x={tx + tooltipW / 2} y={ty + tooltipH - 6} fill="#EDEDED" fontSize="11" fontWeight="bold" fontFamily="system-ui" textAnchor="middle">
              Total {formatCost(hoverData.aiCents + hoverData.renderCents)}{hasManual ? ` + ${formatBRL(hoverData.manualCents)}` : ""}
            </text>
          </>
        );
      })()}
    </svg>
  );
}

// ─── Donut Chart ─────────────────────────────────────────────

function DonutChart({ ai, render, manual }: { ai: number; render: number; manual: number }) {
  // Donut shows proportions — manual is in BRL so we show it as a separate visual slice
  // For proportional display we use the raw cent values (different currencies but gives visual sense)
  const total = ai + render + manual;
  if (total === 0) return <p className="text-xs text-zinc-600 text-center py-4">Sem custos</p>;

  const aiPct = ai / total;
  const renderPct = render / total;
  const manualPct = manual / total;
  const r = 40, cx = 60, cy = 60;
  const circumference = 2 * Math.PI * r;
  const manualArc = circumference * manualPct;
  const renderArc = circumference * renderPct;
  const aiArc = circumference * aiPct;

  return (
    <div className="flex items-center gap-6 justify-center">
      <svg viewBox="0 0 120 120" className="w-28 h-28">
        {/* Manual arc (first) */}
        {manualArc > 0 && (
          <circle
            cx={cx} cy={cy} r={r} fill="none" strokeWidth="12"
            stroke="#F59E0B"
            strokeDasharray={`${manualArc} ${circumference}`}
            strokeDashoffset={0}
            transform={`rotate(-90 ${cx} ${cy})`}
          />
        )}
        {/* Render arc */}
        {renderArc > 0 && (
          <circle
            cx={cx} cy={cy} r={r} fill="none" strokeWidth="12"
            stroke="#06B6D4"
            strokeDasharray={`${renderArc} ${circumference}`}
            strokeDashoffset={-manualArc}
            transform={`rotate(-90 ${cx} ${cy})`}
          />
        )}
        {/* AI arc */}
        {aiArc > 0 && (
          <circle
            cx={cx} cy={cy} r={r} fill="none" strokeWidth="12"
            stroke="#8B5CF6"
            strokeDasharray={`${aiArc} ${circumference}`}
            strokeDashoffset={-(manualArc + renderArc)}
            transform={`rotate(-90 ${cx} ${cy})`}
          />
        )}
        <text x={cx} y={cy + 4} fill="#EDEDED" fontSize="11" fontWeight="bold" fontFamily="system-ui" textAnchor="middle">
          3 tipos
        </text>
      </svg>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-sm bg-primary-500" />
          <span className="text-xs text-zinc-400">IA: {formatCost(ai)} ({Math.round(aiPct * 100)}%)</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-sm bg-cyan-500" />
          <span className="text-xs text-zinc-400">GPU: {formatCost(render)} ({Math.round(renderPct * 100)}%)</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-sm bg-amber-500" />
          <span className="text-xs text-zinc-400">Manual: {formatBRL(manual)} ({Math.round(manualPct * 100)}%)</span>
        </div>
      </div>
    </div>
  );
}

// ─── HBar ────────────────────────────────────────────────────

function HBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
      <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ─── Stacked HBar ────────────────────────────────────────────

function StackedHBar({ ai, render, max }: { ai: number; render: number; max: number }) {
  const aiPct = max > 0 ? Math.min((ai / max) * 100, 100) : 0;
  const renderPct = max > 0 ? Math.min((render / max) * 100, 100) : 0;
  return (
    <div className="h-2 rounded-full bg-zinc-800 overflow-hidden flex">
      {aiPct > 0 && <div className="h-full bg-primary-500 transition-all" style={{ width: `${aiPct}%` }} />}
      {renderPct > 0 && <div className="h-full bg-cyan-500 transition-all" style={{ width: `${renderPct}%` }} />}
    </div>
  );
}

// ─── Manual Cost Form ────────────────────────────────────────

function ManualCostForm({ onSave, onCancel }: { onSave: () => void; onCancel: () => void }) {
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("vps");
  const [value, setValue] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [recurring, setRecurring] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !value || !date) return;

    const parsed = parseFloat(value.replace(",", "."));
    if (isNaN(parsed) || parsed <= 0) return;

    setSaving(true);
    try {
      const res = await fetch("/api/admin/costs/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          category,
          costCents: Math.round(parsed * 100),
          date,
          recurring,
          notes: notes.trim() || null,
        }),
      });
      if (res.ok) onSave();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="border border-zinc-800 rounded-xl p-4 space-y-3 bg-surface-elevated/50">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div>
          <label className="text-[10px] text-zinc-500 mb-1 block">Descrição *</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex: VPS Hetzner fevereiro"
            className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-primary-500"
            required
          />
        </div>
        <div>
          <label className="text-[10px] text-zinc-500 mb-1 block">Categoria *</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-primary-500"
          >
            <option value="vps">VPS</option>
            <option value="domain">Domínio</option>
            <option value="database">Banco de Dados</option>
            <option value="storage">Armazenamento</option>
            <option value="service">Serviço</option>
            <option value="other">Outro</option>
          </select>
        </div>
        <div>
          <label className="text-[10px] text-zinc-500 mb-1 block">Valor em R$ *</label>
          <input
            type="text"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^0-9.,]/g, ""))}
            placeholder="49,90"
            className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-primary-500"
            required
          />
        </div>
        <div>
          <label className="text-[10px] text-zinc-500 mb-1 block">Data *</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-primary-500"
            required
          />
        </div>
      </div>
      <div>
        <label className="text-[10px] text-zinc-500 mb-1 block">Notas</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Observações opcionais..."
          rows={2}
          className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-primary-500 resize-none"
        />
      </div>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={recurring}
            onChange={(e) => setRecurring(e.target.checked)}
            className="rounded border-zinc-700 bg-zinc-900 text-primary-500 focus:ring-primary-500"
          />
          <span className="text-xs text-zinc-400">Custo recorrente</span>
        </label>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onCancel} className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:bg-zinc-800 transition-colors">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || !description.trim() || !value}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-primary-600 text-white hover:bg-primary-500 transition-colors disabled:opacity-50"
          >
            {saving ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </div>
    </form>
  );
}

// ─── Main Page ───────────────────────────────────────────────

export default function AdminCostsPage() {
  const [data, setData] = useState<CostData | null>(null);
  const [billing, setBilling] = useState<RunpodBilling | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [costsRes, billingRes] = await Promise.all([
        fetch("/api/admin/costs"),
        fetch("/api/admin/runpod").catch(() => null),
      ]);
      if (costsRes.status === 403) { setError("Acesso negado"); return; }
      if (!costsRes.ok) throw new Error("Erro");
      setData(await costsRes.json());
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
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleDelete = async (id: string) => {
    setDeleting(id);
    try {
      const res = await fetch(`/api/admin/costs/manual?id=${id}`, { method: "DELETE" });
      if (res.ok) fetchData(true);
    } finally {
      setDeleting(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-base p-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="h-8 w-48 bg-zinc-800 rounded animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 bg-surface-card rounded-xl animate-pulse" />)}
          </div>
          <div className="h-64 bg-surface-card rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-surface-base flex items-center justify-center">
        <Card className="p-8 text-center max-w-sm">
          <DollarSign className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-zinc-100 mb-2">{error}</h1>
          <button onClick={() => window.location.reload()} className="mt-4 px-4 py-2 text-xs bg-primary-600 text-white rounded-lg hover:bg-primary-500 transition-colors">
            Recarregar
          </button>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const { totals, combinedDaily, perUser, aiByType, manualCosts, openaiBalance } = data;
  const maxUserCost = perUser[0]?.totalCostCents || 1;

  return (
    <div className="min-h-screen bg-surface-base p-4 lg:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Link href="/admin" className="p-2 rounded-lg hover:bg-zinc-800 transition-colors">
            <ArrowLeft className="w-4 h-4 text-zinc-400" />
          </Link>
          <div className="w-10 h-10 rounded-xl bg-green-900/30 flex items-center justify-center">
            <Wallet className="w-5 h-5 text-green-400" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-zinc-100">Centro de Custos</h1>
            <p className="text-xs text-zinc-500">Visão consolidada de todos os gastos</p>
          </div>
          <Link href="/admin/renders" className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 transition-colors text-xs font-medium">
            <Monitor className="w-3.5 h-3.5" />
            Renders
          </Link>
          <button onClick={() => fetchData(true)} disabled={refreshing} className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-50">
            <RefreshCw className={cn("w-4 h-4 text-zinc-400", refreshing && "animate-spin")} />
          </button>
        </div>

        {/* ═══ 1. OVERVIEW CARDS ═══ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="w-4 h-4 text-green-400" />
              <span className="text-xs text-zinc-500">Custo Total</span>
            </div>
            <p className="text-2xl font-bold text-green-400">{formatCost(totals.allTime.total)}</p>
            <div className="space-y-0.5 mt-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-primary-400">{formatCost(totals.allTime.ai)} IA</span>
                <span className="text-[10px] text-cyan-400">{formatCost(totals.allTime.render)} GPU</span>
              </div>
              {totals.allTime.manual > 0 && (
                <span className="text-[10px] text-amber-400">{formatBRL(totals.allTime.manual)} Manual</span>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="w-4 h-4 text-amber-400" />
              <span className="text-xs text-zinc-500">Este Mês</span>
            </div>
            <p className="text-2xl font-bold text-amber-400">{formatCost(totals.month.total)}</p>
            <div className="space-y-0.5 mt-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-primary-400">{formatCost(totals.month.ai)} IA</span>
                <span className="text-[10px] text-cyan-400">{formatCost(totals.month.render)} GPU</span>
              </div>
              {totals.month.manual > 0 && (
                <span className="text-[10px] text-amber-400">{formatBRL(totals.month.manual)} Manual</span>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-4 h-4 text-primary-400" />
              <span className="text-xs text-zinc-500">Chamadas IA</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{totals.aiCalls}</p>
            <p className="text-[10px] text-zinc-600 mt-1">{totals.aiCallsMonth} este mês · {formatCost(totals.allTime.ai)}</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Monitor className="w-4 h-4 text-cyan-400" />
              <span className="text-xs text-zinc-500">Renders GPU</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{totals.renders}</p>
            <p className="text-[10px] text-zinc-600 mt-1">{totals.rendersMonth} este mês · {formatCost(totals.allTime.render)}</p>
          </Card>
        </div>

        {/* ═══ 2. DONUT + DAILY CHART ═══ */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <PieChart className="w-4 h-4 text-primary-400" />
              <h2 className="text-sm font-semibold text-zinc-100">Distribuição</h2>
            </div>
            <DonutChart ai={totals.allTime.ai} render={totals.allTime.render} manual={totals.allTime.manual} />
          </Card>

          <Card className="p-4 lg:col-span-2">
            <div className="flex items-center gap-2 mb-3">
              <BarChart3 className="w-4 h-4 text-green-400" />
              <h2 className="text-sm font-semibold text-zinc-100">Custo Diário — 30 dias</h2>
              <div className="flex items-center gap-3 ml-auto">
                <div className="flex items-center gap-1">
                  <div className="w-2 h-2 rounded-sm bg-primary-500" />
                  <span className="text-[10px] text-zinc-600">IA</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-2 h-2 rounded-sm bg-cyan-500" />
                  <span className="text-[10px] text-zinc-600">GPU</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-2 h-2 rounded-sm bg-amber-500" />
                  <span className="text-[10px] text-zinc-600">Manual</span>
                </div>
              </div>
            </div>
            <StackedBarChart data={combinedDaily} />
          </Card>
        </div>

        {/* ═══ 3. CUSTOS MANUAIS ═══ */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Receipt className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Custos Manuais</h2>
            <span className="text-[10px] text-zinc-600 ml-1">
              {manualCosts.length} registro{manualCosts.length !== 1 ? "s" : ""} · {formatBRL(totals.allTime.manual)}
            </span>
            <button
              onClick={() => setShowForm(!showForm)}
              className={cn(
                "ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                showForm
                  ? "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
                  : "bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
              )}
            >
              {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showForm ? "Fechar" : "Adicionar"}
            </button>
          </div>

          {showForm && (
            <div className="mb-4">
              <ManualCostForm
                onSave={() => { setShowForm(false); fetchData(true); }}
                onCancel={() => setShowForm(false)}
              />
            </div>
          )}

          {manualCosts.length === 0 ? (
            <p className="text-xs text-zinc-600 text-center py-6">Nenhum custo manual registrado</p>
          ) : (
            <div className="overflow-x-auto -mx-4 px-4">
              <table className="w-full text-sm min-w-[600px]">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
                    <th className="text-left py-2.5 px-3">Data</th>
                    <th className="text-left py-2.5 px-3">Descrição</th>
                    <th className="text-left py-2.5 px-3">Categoria</th>
                    <th className="text-right py-2.5 px-3">Valor</th>
                    <th className="text-center py-2.5 px-3">Recorrente</th>
                    <th className="text-right py-2.5 px-3">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {manualCosts.map((c) => {
                    const cat = CATEGORY_CONFIG[c.category] || CATEGORY_CONFIG.other;
                    return (
                      <tr key={c.id} className="hover:bg-zinc-800/30 transition-colors border-b border-zinc-800/50 last:border-0">
                        <td className="py-2.5 px-3 text-xs text-zinc-400">{formatDateFull(c.date)}</td>
                        <td className="py-2.5 px-3">
                          <p className="text-xs text-zinc-200">{c.description}</p>
                          {c.notes && <p className="text-[10px] text-zinc-600 truncate max-w-[200px]">{c.notes}</p>}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-medium", cat.bg, cat.color)}>
                            {cat.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-amber-400 text-right font-medium">{formatBRL(c.costCents)}</td>
                        <td className="py-2.5 px-3 text-center">
                          {c.recurring && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                              <RotateCw className="w-3 h-3" />
                              Sim
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            onClick={() => handleDelete(c.id)}
                            disabled={deleting === c.id}
                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-zinc-600 hover:text-red-400 transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* ═══ 4. AI BREAKDOWN BY TYPE ═══ */}
        {aiByType.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="w-4 h-4 text-primary-400" />
              <h2 className="text-sm font-semibold text-zinc-100">Custo IA por Funcionalidade</h2>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {aiByType.map((t) => {
                const maxCost = aiByType[0]?.costCents || 1;
                return (
                  <div key={t.type}>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-zinc-300">{TYPE_LABELS[t.type] || t.type}</span>
                        <span className="text-[10px] text-zinc-600">{t.calls}x</span>
                      </div>
                      <span className="text-xs font-medium text-primary-400">{formatCost(t.costCents)}</span>
                    </div>
                    <HBar value={t.costCents} max={maxCost} color="bg-primary-500" />
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* ═══ 5. RUNPOD BILLING ═══ */}
        {billing?.account && (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <Cpu className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-zinc-100">RunPod — Conta</h2>
              {billing.account.underBalance && (
                <span className="flex items-center gap-1 ml-2 px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 animate-pulse">
                  <AlertTriangle className="w-3 h-3" />
                  Saldo baixo
                </span>
              )}
            </div>

            {/* Mini-cards */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="p-3 rounded-lg bg-zinc-800/40 border border-zinc-700/30">
                <p className="text-[10px] text-zinc-500 mb-1">Saldo</p>
                <p className={cn("text-lg font-bold", billing.account.underBalance ? "text-red-400" : "text-emerald-400")}>
                  ${(billing.account.balance ?? 0).toFixed(2)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-zinc-800/40 border border-zinc-700/30">
                <p className="text-[10px] text-zinc-500 mb-1">Gasto/hora</p>
                <p className="text-lg font-bold text-amber-400">
                  ${(billing.account.currentSpendPerHr ?? 0).toFixed(4)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-zinc-800/40 border border-zinc-700/30">
                <p className="text-[10px] text-zinc-500 mb-1">Lifetime</p>
                <p className="text-lg font-bold text-primary-400">
                  ${(billing.account.lifetimeSpend ?? 0).toFixed(2)}
                </p>
              </div>
            </div>

            {/* Daily charges bar chart */}
            {billing.dailyCharges.length > 0 && (() => {
              const charges = billing.dailyCharges
                .map((c) => ({ ...c, dateStr: c.date?.split("T")[0] || c.date }))
                .sort((a, b) => a.dateStr.localeCompare(b.dateStr));
              const maxAmount = Math.max(...charges.map((c) => c.amount), 0.01);
              const barWidth = Math.max(4, Math.min(16, Math.floor(280 / charges.length)));

              return (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="text-xs text-zinc-400">Gastos Diários RunPod — {charges.length} dias</span>
                    <div className="flex items-center gap-3 ml-auto">
                      <div className="flex items-center gap-1">
                        <div className="w-2 h-2 rounded-sm bg-cyan-500" />
                        <span className="text-[10px] text-zinc-600">Pod</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="w-2 h-2 rounded-sm bg-zinc-500" />
                        <span className="text-[10px] text-zinc-600">Disco</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-end gap-0.5 h-24 justify-center">
                    {charges.map((c, i) => {
                      const podH = Math.max(1, (c.podCharges / maxAmount) * 80);
                      const diskH = Math.max(0, (c.diskCharges / maxAmount) * 80);
                      return (
                        <div key={i} className="flex flex-col items-center group relative">
                          <div className="flex flex-col-reverse">
                            <div
                              className="rounded-b transition-all hover:opacity-80"
                              style={{ width: barWidth, height: podH, backgroundColor: "#06B6D4", opacity: 0.7 + (c.podCharges / maxAmount) * 0.3 }}
                            />
                            {diskH > 0 && (
                              <div
                                className="rounded-t transition-all hover:opacity-80"
                                style={{ width: barWidth, height: diskH, backgroundColor: "#71717A" }}
                              />
                            )}
                          </div>
                          <div className="absolute bottom-full mb-1 hidden group-hover:block z-10">
                            <div className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[10px] text-zinc-300 whitespace-nowrap">
                              {formatDateShort(c.dateStr)}: ${(c.amount ?? 0).toFixed(4)} (pod: ${(c.podCharges ?? 0).toFixed(4)}, disco: ${(c.diskCharges ?? 0).toFixed(4)})
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </Card>
        )}

        {/* ═══ 6. OPENAI BALANCE ═══ */}
        {openaiBalance !== null ? (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <Zap className="w-4 h-4 text-green-400" />
              <h2 className="text-sm font-semibold text-zinc-100">OpenAI — Saldo de Créditos</h2>
              {openaiBalance.available < 5 && (
                <span className="flex items-center gap-1 ml-2 px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 animate-pulse">
                  <AlertTriangle className="w-3 h-3" />
                  Saldo baixo
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-zinc-800/40 border border-zinc-700/30">
                <p className="text-[10px] text-zinc-500 mb-1">Disponível</p>
                <p className={cn("text-lg font-bold", openaiBalance.available < 5 ? "text-red-400" : "text-emerald-400")}>
                  ${openaiBalance.available.toFixed(2)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-zinc-800/40 border border-zinc-700/30">
                <p className="text-[10px] text-zinc-500 mb-1">Utilizado</p>
                <p className="text-lg font-bold text-amber-400">${openaiBalance.used.toFixed(2)}</p>
              </div>
              <div className="p-3 rounded-lg bg-zinc-800/40 border border-zinc-700/30">
                <p className="text-[10px] text-zinc-500 mb-1">Total Concedido</p>
                <p className="text-lg font-bold text-primary-400">${openaiBalance.total.toFixed(2)}</p>
              </div>
            </div>
            {openaiBalance.total > 0 && (
              <div className="mt-3">
                <div className="flex justify-between text-[10px] text-zinc-600 mb-1">
                  <span>Consumo</span>
                  <span>{Math.round((openaiBalance.used / openaiBalance.total) * 100)}%</span>
                </div>
                <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className={cn("h-full rounded-full transition-all", openaiBalance.available < 5 ? "bg-red-500" : "bg-emerald-500")}
                    style={{ width: `${Math.min((openaiBalance.used / openaiBalance.total) * 100, 100)}%` }}
                  />
                </div>
              </div>
            )}
          </Card>
        ) : (
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-zinc-600" />
              <h2 className="text-sm font-semibold text-zinc-600">OpenAI — Saldo não disponível</h2>
              <span className="text-[10px] text-zinc-700 ml-1">Endpoint de billing pode não estar acessível para esta conta</span>
            </div>
          </Card>
        )}

        {/* ═══ 7. PER-USER COSTS ═══ */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <User className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Custo por Usuário</h2>
            <span className="text-[10px] text-zinc-600 ml-auto">{perUser.length} usuários com custo</span>
          </div>

          {perUser.length === 0 ? (
            <p className="text-xs text-zinc-600 text-center py-6">Nenhum custo registrado por usuário</p>
          ) : (
            <div className="overflow-x-auto -mx-4 px-4">
              <table className="w-full text-sm min-w-[600px]">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
                    <th className="text-left py-2.5 px-3">Usuário</th>
                    <th className="text-right py-2.5 px-3">IA Calls</th>
                    <th className="text-right py-2.5 px-3">Custo IA</th>
                    <th className="text-right py-2.5 px-3">Renders</th>
                    <th className="text-right py-2.5 px-3">Custo GPU</th>
                    <th className="text-right py-2.5 px-3">Total</th>
                    <th className="py-2.5 px-3 w-32"></th>
                  </tr>
                </thead>
                <tbody>
                  {perUser.map((u) => (
                    <tr key={u.userId} className="hover:bg-zinc-800/30 transition-colors">
                      <td className="py-2.5 px-3">
                        <p className="text-xs text-zinc-200 truncate max-w-[150px]">{u.name || u.email}</p>
                        {u.name && <p className="text-[10px] text-zinc-600 truncate max-w-[150px]">{u.email}</p>}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-zinc-400 text-right">{u.aiCalls}</td>
                      <td className="py-2.5 px-3 text-xs text-primary-400 text-right font-medium">{formatCost(u.aiCostCents)}</td>
                      <td className="py-2.5 px-3 text-xs text-zinc-400 text-right">{u.renders}</td>
                      <td className="py-2.5 px-3 text-xs text-cyan-400 text-right font-medium">{formatCost(u.renderCostCents)}</td>
                      <td className="py-2.5 px-3 text-xs text-green-400 text-right font-bold">{formatCost(u.totalCostCents)}</td>
                      <td className="py-2.5 px-3">
                        <StackedHBar ai={u.aiCostCents} render={u.renderCostCents} max={maxUserCost} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
