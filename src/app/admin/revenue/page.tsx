"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  TrendingUp, DollarSign, Users, ChevronDown, RefreshCw,
  Trash2, Plus, Settings, BarChart3, ArrowUpRight, ArrowDownRight,
  CreditCard, Percent, ShoppingBag, Target, Clock, TrendingDown, AlertCircle,
  Info, FlaskConical, ArrowRight, Zap, Link2,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
interface DailyRow { date: string; gross: number; net: number; fees: number; count: number; adSpend: number; newSubs: number; newTrials: number; converted: number; }
interface AdSpendRow { id: string; date: string; platform: string; amountBrl: number; notes?: string; }
interface RecurringCostRow { id: string; description: string; category: string; costCents: number; notes?: string | null; }
interface LtvScenario {
  key: string; label: string; churnPct: number;
  ltv: number | null; avgMonths: number; ltvCac: number | null;
  cacIdeal: number | null; paybackIdeal: number | null;
}
interface CacData {
  newSubsInPeriod: number;
  allTimePaid: number;
  allTimeAdSpendBrl: number;
  cacPeriod: number | null;
  cacAllTime: number | null;
  paybackPeriod: number | null;
  paybackAllTime: number | null;
  churnRate: number;
  ltv: number | null;
  ltvCacRatio: number | null;
  cacIdeal: number | null;
  paybackIdeal: number | null;
  ltvScenarios: LtvScenario[];
}

interface TrialByLpOrigin {
  origin: string; started: number; inTrial: number; converted: number; canceled: number; conversionRate: number | null;
}
interface TrialCohortWeek {
  week: string; started: number; converted: number; inTrial: number; canceled: number; conversionRate: number | null;
}

interface TrialFunnelData {
  totalStarted: number;
  inTrialNow: number;
  canceledRenewal: number;
  converted: number;
  notConverted: number;
  pastDue: number;
  canceledWithoutPaying: number;
  conversionRate: number | null;
  churnRate: number | null;
  potentialRevenue: number;
  byDay: { day: number; count: number }[];
  byLpOrigin: TrialByLpOrigin[];
  cohortByWeek: TrialCohortWeek[];
}

interface SubscriptionBreakdownRow {
  plan: string; monthlyEquiv: number; unitAmount: number; count: number; isLegacy: boolean;
}

interface Data {
  mrr: number; arr: number; arpu: number;
  totalActive: number; totalTrialing: number; totalCanceled: number; totalRefunded: number;
  planCounts: Record<string, number>;
  subscriptionBreakdown: SubscriptionBreakdownRow[];
  grossRevenue: number; refundAmount: number; refunds: Array<{ date: string; amountBrl: number; reason: string; isTest?: boolean }>; stripeFees: number; netRevenue: number;
  adSpendPeriod: number; metaTaxAmount: number; adSpendWithTax: number; aiCostBrl: number; taxAmount: number;
  taxRate: number; otherCostsMonthly: number; otherCostsPeriod: number;
  netProfit: number; margin: number;
  daily: DailyRow[];
  planRevenue: Record<string, { gross: number; count: number }>;
  adSpends: AdSpendRow[];
  recurringCosts: RecurringCostRow[];
  configs: Record<string, string>;
  period: { days: number; isMax?: boolean };
  cac: CacData;
  trialFunnel: TrialFunnelData;
}

// ─────────────────────────────────────────────────────────────────────────────
const R = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

const PLAN_LABEL: Record<string, string> = {
  monthly: "Mensal", quarterly: "Trimestral", annual: "Anual",
};
const PLAN_COLOR: Record<string, string> = {
  monthly: "bg-cyan-500", quarterly: "bg-violet-500", annual: "bg-green-500",
};
const PLATFORM_COLOR: Record<string, string> = {
  facebook: "bg-blue-500", google: "bg-yellow-500", tiktok: "bg-pink-500",
  instagram: "bg-orange-500", youtube: "bg-red-500", outro: "bg-slate-500",
};

function Bar({ pct, color = "bg-primary-500" }: { pct: number; color?: string }) {
  return (
    <div className="w-full h-1.5 bg-slate-700/40 rounded-full overflow-hidden">
      <div className={cn("h-full rounded-full transition-all duration-500", color)} style={{ width: `${Math.min(pct, 100)}%` }} />
    </div>
  );
}

function Tooltip({ text }: { text: string }) {
  return (
    <div className="relative group inline-flex items-center">
      <Info size={11} className="text-[#8A8F98]/60 hover:text-[#8A8F98] cursor-help transition-colors" />
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-52 bg-[#111827] border border-slate-700/60 rounded-lg px-3 py-2 text-[10px] text-[#8A8F98] leading-relaxed opacity-0 group-hover:opacity-100 transition-opacity z-20 pointer-events-none shadow-xl whitespace-normal text-left">
        {text}
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#111827]" />
      </div>
    </div>
  );
}

function KpiCard({ label, value, sub, icon, color = "text-primary-400", positive, tooltip }: {
  label: string; value: string; sub?: string; icon: React.ReactNode; color?: string; positive?: boolean; tooltip?: string;
}) {
  return (
    <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-1.5">
          <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide">{label}</p>
          {tooltip && <Tooltip text={tooltip} />}
        </div>
        <div className={cn("opacity-70", color)}>{icon}</div>
      </div>
      <p className={cn("text-2xl font-bold", color)}>{value}</p>
      {sub && (
        <p className="text-[11px] text-[#8A8F98] mt-1 flex items-center gap-1">
          {positive !== undefined && (positive
            ? <ArrowUpRight size={11} className="text-green-400" />
            : <ArrowDownRight size={11} className="text-red-400" />)}
          {sub}
        </p>
      )}
    </div>
  );
}

function SectionCard({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

// Gráfico de barras CSS
function RevenueChart({ data }: { data: DailyRow[] }) {
  if (!data || data.length === 0) return <p className="text-xs text-[#8A8F98] text-center py-6">Sem dados de receita no período</p>;
  const maxGross = Math.max(...data.map(d => d.gross), 1);
  const last = data.slice(-30);

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-0.5 h-28">
        {last.map((d) => (
          <div key={d.date} className="flex-1 flex flex-col items-center gap-0 group relative min-w-0">
            <div className="w-full flex flex-col justify-end h-full">
              {d.gross > 0 && (
                <div
                  className="w-full rounded-t-sm bg-primary-500/50 group-hover:bg-primary-500/80 transition-colors relative"
                  style={{ height: `${(d.gross / maxGross) * 100}%` }}
                >
                  <div
                    className="absolute bottom-0 left-0 right-0 bg-green-500/60 rounded-t-sm"
                    style={{ height: `${(d.net / d.gross) * 100}%` }}
                  />
                </div>
              )}
            </div>
            {/* Tooltip */}
            <div className="absolute -top-16 left-1/2 -translate-x-1/2 bg-[#111827] border border-slate-700/60 rounded-lg px-2 py-1.5 text-[9px] text-white opacity-0 group-hover:opacity-100 transition-opacity z-10 whitespace-nowrap pointer-events-none shadow-lg">
              <p className="font-semibold">{new Date(d.date + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</p>
              <p className="text-green-400">{R(d.gross)} bruto</p>
              <p className="text-[#8A8F98]">−{R(d.fees)} taxa</p>
              {d.count > 0 && <p className="text-primary-400">{d.count} pag.</p>}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-4 text-[10px] text-[#8A8F98]">
        <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded-sm bg-primary-500/50 inline-block" />Bruto</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded-sm bg-green-500/60 inline-block" />Líquido</span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
type Preset = "today" | "yesterday" | "7d" | "30d" | "60d" | "90d" | "max";

const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: "Hoje" },
  { key: "yesterday", label: "Ontem" },
  { key: "7d", label: "7 dias" },
  { key: "30d", label: "30 dias" },
  { key: "60d", label: "60 dias" },
  { key: "90d", label: "90 dias" },
  { key: "max", label: "Máx" },
];

function presetToParams(preset: Preset): string {
  if (preset === "max") return "max=true";
  const today = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  if (preset === "today") {
    return `since=${fmt(today)}`;
  }
  if (preset === "yesterday") {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    return `since=${fmt(y)}&until=${fmt(y)}`;
  }
  const daysMap: Record<string, number> = { "7d": 7, "30d": 30, "60d": 60, "90d": 90 };
  const d = new Date(today);
  d.setDate(d.getDate() - (daysMap[preset] - 1));
  return `since=${fmt(d)}`;
}

function presetLabel(preset: Preset): string {
  return PRESETS.find(p => p.key === preset)?.label ?? preset;
}

export default function RevenuePage() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [preset, setPreset] = useState<Preset>("30d");
  const [saving, setSaving] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [customSince, setCustomSince] = useState("");
  const [customUntil, setCustomUntil] = useState("");

  const days = data?.period?.days ?? 1;

  // Settings form (só imposto agora)
  const [taxRate, setTaxRate] = useState("");

  // Custos fixos mensais
  const [rcDesc, setRcDesc] = useState("");
  const [rcCategory, setRcCategory] = useState("other");
  const [rcAmount, setRcAmount] = useState("");
  const [rcNotes, setRcNotes] = useState("");
  const [rcLoading, setRcLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editAmount, setEditAmount] = useState("");

  // Ad spend form
  const [adDate, setAdDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [adPlatform, setAdPlatform] = useState("facebook");
  const [adAmount, setAdAmount] = useState("");
  const [adNotes, setAdNotes] = useState("");
  const [adLoading, setAdLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let params: string;
      if (showCustom && customSince) {
        params = `since=${customSince}`;
        if (customUntil) params += `&until=${customUntil}`;
      } else {
        params = presetToParams(preset);
      }
      const res = await fetch(`/api/admin/revenue?${params}`);
      if (res.status === 401) { router.push("/admin"); return; }
      const json = await res.json();
      setData(json);
      setTaxRate(String(json.taxRate || ""));
    } catch {
    } finally {
      setLoading(false);
    }
  }, [preset, showCustom, customSince, customUntil, router]);

  useEffect(() => { load(); }, [load]);

  const saveSettings = async () => {
    setSaving(true);
    await fetch("/api/admin/revenue/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tax_rate: taxRate }),
    });
    setSaving(false);
    load();
  };

  const addAdSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adAmount || !adDate) return;
    setAdLoading(true);
    await fetch("/api/admin/revenue/ad-spend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: adDate, platform: adPlatform, amountBrl: parseFloat(adAmount), notes: adNotes }),
    });
    setAdAmount(""); setAdNotes("");
    setAdLoading(false);
    load();
  };

  const deleteAdSpend = async (id: string) => {
    await fetch("/api/admin/revenue/ad-spend", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    load();
  };

  const addRecurringCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rcDesc || !rcAmount) return;
    setRcLoading(true);
    await fetch("/api/admin/costs/manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: rcDesc, category: rcCategory,
        costCents: Math.round(parseFloat(rcAmount) * 100),
        date: new Date().toISOString().slice(0, 10),
        recurring: true, notes: rcNotes || null,
      }),
    });
    setRcDesc(""); setRcAmount(""); setRcNotes("");
    setRcLoading(false);
    load();
  };

  const deleteRecurringCost = async (id: string) => {
    await fetch(`/api/admin/costs/manual?id=${id}`, { method: "DELETE" });
    load();
  };

  const startEdit = (c: RecurringCostRow) => {
    setEditingId(c.id);
    setEditDesc(c.description);
    setEditCategory(c.category);
    setEditAmount(String(c.costCents / 100));
  };

  const saveEdit = async (id: string) => {
    await fetch("/api/admin/costs/manual", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, description: editDesc, category: editCategory, costCents: Math.round(parseFloat(editAmount) * 100) }),
    });
    setEditingId(null);
    load();
  };

  const CATEGORY_LABEL: Record<string, string> = {
    vps: "VPS", domain: "Domínio", database: "Banco de dados",
    storage: "Storage", service: "Serviço", other: "Outro",
  };

  const planLabel = (p: string) => PLAN_LABEL[p] || p;

  const periodLabel = showCustom && customSince
    ? (customUntil ? `${customSince} → ${customUntil}` : `desde ${customSince}`)
    : presetLabel(preset);

  const totalPlanActive = data ? Object.values(data.planCounts).reduce((a, b) => a + b, 0) : 0;

  return (
    <div className="min-h-screen bg-[#0B0F1A] text-white">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-[#0B0F1A]/95 backdrop-blur border-b border-slate-700/60 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <button onClick={() => router.push("/admin")} className="text-[#8A8F98] hover:text-white transition-colors text-sm">← Admin</button>
            <span className="text-slate-700">/</span>
            <h1 className="text-base font-bold flex items-center gap-2">
              <DollarSign size={18} className="text-green-400" />
              Receita & Lucro
            </h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Preset pills */}
            <div className="flex items-center gap-1 bg-[#0F172A] border border-slate-700/60 rounded-lg p-0.5">
              {PRESETS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => { setPreset(p.key); setShowCustom(false); }}
                  className={cn(
                    "text-xs font-medium px-2.5 py-1 rounded-md transition-colors",
                    !showCustom && preset === p.key
                      ? "bg-primary-600 text-white"
                      : "text-[#8A8F98] hover:text-white"
                  )}
                >
                  {p.label}
                </button>
              ))}
              <button
                onClick={() => setShowCustom(!showCustom)}
                className={cn(
                  "text-xs font-medium px-2.5 py-1 rounded-md transition-colors",
                  showCustom ? "bg-primary-600 text-white" : "text-[#8A8F98] hover:text-white"
                )}
              >
                Custom
              </button>
            </div>
            {/* Custom date range */}
            {showCustom && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customSince}
                  onChange={e => setCustomSince(e.target.value)}
                  className="bg-[#0F172A] border border-slate-700/60 text-xs text-white rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-primary-500/60"
                />
                <span className="text-[#8A8F98] text-xs">até</span>
                <input
                  type="date"
                  value={customUntil}
                  onChange={e => setCustomUntil(e.target.value)}
                  className="bg-[#0F172A] border border-slate-700/60 text-xs text-white rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-primary-500/60"
                />
                <button
                  onClick={load}
                  disabled={!customSince || loading}
                  className="flex items-center gap-1 bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                >
                  Buscar
                </button>
              </div>
            )}
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center gap-1.5 bg-[#0F172A] border border-slate-700/60 hover:border-primary-500/60 text-[#8A8F98] hover:text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
              {loading ? "..." : "Atualizar"}
            </button>
          </div>
        </div>
      </div>

      {loading && !data && (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {data && (
        <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">

          {/* ── KPIs principais ── */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <KpiCard
              label="MRR"
              value={R(data.mrr)}
              sub="receita mensal recorrente"
              icon={<TrendingUp size={18} />}
              color="text-green-400"
              tooltip="Receita Mensal Recorrente — soma de tudo que entra todo mês das assinaturas ativas (não inclui trials gratuitos)"
            />
            <KpiCard label="ARR" value={R(data.arr)} sub="projeção anual" icon={<BarChart3 size={18} />} color="text-emerald-400" tooltip="ARR = MRR × 12. Projeção da receita anual se o número de assinantes permanecer estável." />
            <KpiCard
              label="Pagantes"
              value={String(data.totalActive)}
              sub={`${data.totalTrialing ?? 0} em trial · ${data.totalCanceled} cancelaram`}
              icon={<Users size={18} />}
              color="text-primary-400"
              tooltip="Assinantes que efetivamente pagaram — trials gratuitos são contados separadamente e não entram aqui."
            />
            <KpiCard label="ARPU" value={R(data.arpu)} sub="receita por usuário/mês" icon={<DollarSign size={18} />} color="text-cyan-400" tooltip="Average Revenue Per User — MRR dividido pelo número de pagantes reais. Mede o valor médio de cada cliente por mês." />
            <KpiCard label={`Receita (${periodLabel})`} value={R(data.grossRevenue)} sub={`líq. ${R(data.netRevenue)}`} icon={<CreditCard size={18} />} color="text-white" />
            <KpiCard
              label="Lucro Líquido"
              value={R(data.netProfit)}
              sub={`margem ${data.margin}%`}
              icon={<Percent size={18} />}
              color={data.netProfit >= 0 ? "text-green-400" : "text-red-400"}
              positive={data.netProfit >= 0}
            />
          </div>

          {/* ── Desempenho diário de marketing ── */}
          {data.daily.some(d => d.adSpend > 0 || d.newSubs > 0 || d.newTrials > 0 || d.converted > 0) && (
            <SectionCard title="Desempenho Diário de Marketing">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[#8A8F98] border-b border-slate-700/40">
                      <th className="text-left pb-2 pr-3 font-medium">Data</th>
                      <th className="text-right pb-2 pr-3 font-medium">Tráfego</th>
                      <th className="text-right pb-2 pr-3 font-medium">Pagantes</th>
                      <th className="text-right pb-2 pr-3 font-medium">Trials</th>
                      <th className="text-right pb-2 pr-3 font-medium">Convertidos</th>
                      <th className="text-right pb-2 font-medium">CAC (dia)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/20">
                    {[...data.daily]
                      .reverse()
                      .filter(d => d.adSpend > 0 || d.newSubs > 0 || d.newTrials > 0 || d.converted > 0)
                      .map((d) => {
                        const cac = d.adSpend > 0 && d.newSubs > 0 ? d.adSpend / d.newSubs : null;
                        return (
                          <tr key={d.date} className="hover:bg-slate-700/10">
                            <td className="py-2 pr-3 text-[#8A8F98]">
                              {new Date(d.date + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
                            </td>
                            <td className="py-2 pr-3 text-right">
                              {d.adSpend > 0 ? (
                                <span className="text-red-400 font-semibold">{R(d.adSpend)}</span>
                              ) : (
                                <span className="text-slate-700">—</span>
                              )}
                            </td>
                            <td className="py-2 pr-3 text-right">
                              {d.newSubs > 0 ? (
                                <span className="text-green-400 font-semibold">{d.newSubs}</span>
                              ) : (
                                <span className="text-slate-700">—</span>
                              )}
                            </td>
                            <td className="py-2 pr-3 text-right">
                              {d.newTrials > 0 ? (
                                <span className="text-amber-400 font-semibold">{d.newTrials}</span>
                              ) : (
                                <span className="text-slate-700">—</span>
                              )}
                            </td>
                            <td className="py-2 pr-3 text-right">
                              {d.converted > 0 ? (
                                <span className="text-cyan-400 font-semibold">{d.converted}</span>
                              ) : (
                                <span className="text-slate-700">—</span>
                              )}
                            </td>
                            <td className="py-2 text-right">
                              {cac != null ? (
                                <span className={cn("font-semibold",
                                  cac <= 50 ? "text-green-400" : cac <= 100 ? "text-yellow-400" : "text-red-400"
                                )}>{R(cac)}</span>
                              ) : (
                                <span className="text-slate-700">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                  <tfoot className="border-t border-slate-700/60">
                    <tr>
                      <td className="pt-2 pr-3 font-semibold text-white text-xs">Total</td>
                      <td className="pt-2 pr-3 text-right text-red-400 font-bold">{R(data.adSpendPeriod)}</td>
                      <td className="pt-2 pr-3 text-right text-green-400 font-bold">{data.cac.newSubsInPeriod}</td>
                      <td className="pt-2 pr-3 text-right text-amber-400 font-bold">
                        {data.daily.reduce((s, d) => s + d.newTrials, 0)}
                      </td>
                      <td className="pt-2 pr-3 text-right text-cyan-400 font-bold">
                        {data.daily.reduce((s, d) => s + d.converted, 0)}
                      </td>
                      <td className="pt-2 text-right">
                        {data.cac.cacPeriod != null ? (
                          <span className="font-bold text-primary-400">{R(data.cac.cacPeriod)}</span>
                        ) : <span className="text-slate-700">—</span>}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </SectionCard>
          )}

          {/* ── Gráfico de receita + planos ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <SectionCard title={`Receita diária — ${periodLabel}`}>
                <RevenueChart data={data.daily} />
              </SectionCard>
            </div>

            {/* Planos ativos */}
            <SectionCard title="Assinantes por Plano">
              <div className="space-y-3">
                {/* Breakdown real do Stripe (com legado) */}
                {(data.subscriptionBreakdown?.length > 0
                  ? [...data.subscriptionBreakdown].sort((a, b) => b.monthlyEquiv - a.monthlyEquiv)
                  : (["annual", "quarterly", "monthly"] as const).map(p => ({
                      plan: p, monthlyEquiv: { annual: 19.9, quarterly: 24.9, monthly: 29.9 }[p],
                      unitAmount: 0, count: data.planCounts[p] || 0, isLegacy: false,
                    }))
                ).map((row, i) => (
                  <div key={i}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={cn("w-2 h-2 rounded-full shrink-0", PLAN_COLOR[row.plan] || "bg-slate-500")} />
                        <span className="text-xs text-[#8A8F98]">{PLAN_LABEL[row.plan] || row.plan}</span>
                        {row.isLegacy && (
                          <span className="text-[9px] bg-orange-500/20 text-orange-400 border border-orange-500/30 px-1.5 py-0.5 rounded-full">
                            legado · renova no novo preço
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-[#8A8F98]">{R(row.monthlyEquiv)}/mês</span>
                        <span className="text-xs font-bold">{row.count}</span>
                      </div>
                    </div>
                    <Bar pct={totalPlanActive > 0 ? (row.count / totalPlanActive) * 100 : 0} color={PLAN_COLOR[row.plan] || "bg-slate-500"} />
                  </div>
                ))}
                <div className="pt-3 border-t border-slate-700/30 space-y-1">
                  {(data.totalTrialing ?? 0) > 0 && (
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#8A8F98] flex items-center gap-1">
                        Em trial (7 dias)
                        <Tooltip text="Usuários em período de teste gratuito. Não são contados como pagantes nem entram no MRR." />
                      </span>
                      <span className="text-amber-400">{data.totalTrialing}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#8A8F98]">Cancelamentos</span>
                    <span className="text-orange-400">{data.totalCanceled}</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#8A8F98]">Reembolsados</span>
                    <span className="text-red-400">{data.totalRefunded}</span>
                  </div>
                </div>
              </div>
            </SectionCard>
          </div>

          {/* ── Breakdown de custos ── */}
          <SectionCard title="Breakdown de Receita e Custos">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: "Receita Bruta", value: data.grossRevenue, color: "text-white", desc: "Stripe pagamentos" },
                { label: "Reembolsos", value: -data.refundAmount, color: "text-red-400", desc: `${data.refunds?.length ?? 0} transação(ões)` },
                { label: "Taxas Stripe", value: -data.stripeFees, color: "text-orange-400", desc: "~3,4% + R$0,60/tx" },
                { label: "Receita Líquida", value: data.netRevenue, color: "text-green-400", desc: "após reembolsos e taxas" },
                { label: "Gastos com Ads", value: -data.adSpendPeriod, color: "text-red-400", desc: "lançamentos manuais" },
                { label: "Imposto Meta (13%)", value: -data.metaTaxAmount, color: "text-red-300", desc: `13% sobre ${R(data.adSpendPeriod)} em ads` },
                { label: "Ads + Imposto Meta", value: -data.adSpendWithTax, color: "text-red-500", desc: "custo real com anúncios" },
                { label: "Custos com IA", value: -data.aiCostBrl, color: "text-yellow-400", desc: "OpenAI período" },
                { label: "Impostos", value: -data.taxAmount, color: "text-pink-400", desc: `${data.taxRate}% sobre líquida` },
                { label: "Outros Custos", value: -data.otherCostsPeriod, color: "text-slate-400", desc: `custos fixos (${data.period.days}d / 30)` },
                { label: "Lucro Líquido", value: data.netProfit, color: data.netProfit >= 0 ? "text-emerald-400" : "text-red-400", desc: `margem ${data.margin}%` },
              ].map(({ label, value, color, desc }) => (
                <div key={label} className="bg-[#111827] rounded-xl p-4">
                  <p className="text-[10px] text-[#8A8F98] mb-1">{label}</p>
                  <p className={cn("text-lg font-bold", color)}>{R(value)}</p>
                  <p className="text-[9px] text-[#8A8F98] mt-0.5">{desc}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          {/* ── Reembolsos ── */}
          {(data.refunds?.length ?? 0) > 0 && (
            <SectionCard title={`Reembolsos no período (${data.refunds.length})`}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[#8A8F98] border-b border-slate-700/40">
                      <th className="text-left pb-2 pr-4 font-medium">Data</th>
                      <th className="text-left pb-2 pr-4 font-medium">Motivo</th>
                      <th className="text-right pb-2 font-medium">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/20">
                    {data.refunds.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-700/10">
                        <td className="py-2 pr-4 text-[#8A8F98]">{new Date(r.date + "T12:00:00").toLocaleDateString("pt-BR")}</td>
                        <td className="py-2 pr-4 text-[#8A8F98]">{r.reason === "requested_by_customer" ? "Solicitado pelo cliente" : r.reason === "fraudulent" ? "Fraude" : r.reason}</td>
                        <td className="py-2 text-right text-red-400 font-semibold">-{R(r.amountBrl)}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-slate-700/60">
                      <td colSpan={2} className="py-2 pr-4 font-semibold text-white">Total reembolsado</td>
                      <td className="py-2 text-right text-red-400 font-bold">-{R(data.refundAmount)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          {/* ── Lançar gasto com ads + configurações ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Ad spend */}
            <SectionCard title="Gastos com Anúncios">
              <form onSubmit={addAdSpend} className="flex flex-wrap gap-2 mb-4">
                <input
                  type="date"
                  value={adDate}
                  onChange={e => setAdDate(e.target.value)}
                  className="bg-[#111827] border border-slate-700/60 text-xs text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary-500/60"
                  required
                />
                <div className="relative">
                  <select
                    value={adPlatform}
                    onChange={e => setAdPlatform(e.target.value)}
                    className="appearance-none bg-[#111827] border border-slate-700/60 text-xs text-white rounded-lg pl-3 pr-7 py-2 focus:outline-none"
                  >
                    {["facebook", "google", "instagram", "tiktok", "youtube", "outro"].map(p => (
                      <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
                    ))}
                  </select>
                  <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8A8F98] pointer-events-none" />
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={adAmount}
                  onChange={e => setAdAmount(e.target.value)}
                  placeholder="R$ valor"
                  className="bg-[#111827] border border-slate-700/60 text-xs text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary-500/60 w-28"
                  required
                />
                <input
                  type="text"
                  value={adNotes}
                  onChange={e => setAdNotes(e.target.value)}
                  placeholder="Obs. (opcional)"
                  className="bg-[#111827] border border-slate-700/60 text-xs text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary-500/60 flex-1 min-w-24"
                />
                <button
                  type="submit"
                  disabled={adLoading}
                  className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Plus size={14} />
                  Adicionar
                </button>
              </form>

              {/* Lista */}
              {data.adSpends.length === 0 ? (
                <p className="text-xs text-[#8A8F98] text-center py-4">Nenhum gasto registrado no período</p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {data.adSpends.map((a) => (
                    <div key={a.id} className="flex items-center gap-2 bg-[#111827] rounded-lg px-3 py-2 group">
                      <span className={cn("w-2 h-2 rounded-full shrink-0", PLATFORM_COLOR[a.platform] || "bg-slate-500")} />
                      <span className="text-[10px] text-[#8A8F98] w-20 shrink-0">
                        {new Date(a.date + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
                      </span>
                      <span className="text-[10px] text-[#8A8F98] capitalize w-16 shrink-0">{a.platform}</span>
                      <span className="text-xs font-semibold text-red-400 flex-1">{R(a.amountBrl)}</span>
                      {a.notes && <span className="text-[10px] text-[#8A8F98] truncate max-w-24">{a.notes}</span>}
                      <button
                        onClick={() => deleteAdSpend(a.id)}
                        className="text-[#8A8F98] hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2 border-t border-slate-700/30">
                    <span className="text-xs text-[#8A8F98]">Total no período</span>
                    <span className="text-xs font-bold text-red-400">{R(data.adSpendPeriod)}</span>
                  </div>
                </div>
              )}
            </SectionCard>

            {/* Configurações */}
            <SectionCard title="Configurações" action={<Settings size={14} className="text-[#8A8F98]" />}>
              <div className="space-y-4">
                {/* Imposto */}
                <div>
                  <label className="block text-xs text-[#8A8F98] mb-1.5">Alíquota de imposto (%)</label>
                  <div className="flex items-center gap-2">
                    <input type="number" step="0.1" min="0" max="100" value={taxRate}
                      onChange={e => setTaxRate(e.target.value)} placeholder="Ex: 15"
                      className="bg-[#111827] border border-slate-700/60 text-xs text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary-500/60 w-32"
                    />
                    <span className="text-xs text-[#8A8F98]">% sobre receita líquida</span>
                  </div>
                  <p className="text-[10px] text-[#8A8F98] mt-1">MEI: 0%, Simples: ~6%, Lucro Presumido: ~11,33%</p>
                </div>
                <button onClick={saveSettings} disabled={saving}
                  className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
                >
                  <RefreshCw size={12} className={saving ? "animate-spin" : ""} />
                  {saving ? "Salvando..." : "Salvar imposto"}
                </button>

                {/* Resumo lucro */}
                {data && (
                  <div className="mt-2 pt-4 border-t border-slate-700/30 space-y-2">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide font-medium">Resumo — {periodLabel}</p>
                    {[
                      { label: "Receita líquida Stripe", value: data.netRevenue, color: "text-white" },
                      { label: "− Gastos com Ads", value: -data.adSpendPeriod, color: "text-red-400" },
                      { label: "− Imposto Meta (13%)", value: -data.metaTaxAmount, color: "text-red-300" },
                      { label: "− Custos IA", value: -data.aiCostBrl, color: "text-yellow-400" },
                      { label: `− Impostos (${data.taxRate}%)`, value: -data.taxAmount, color: "text-pink-400" },
                      { label: `− Outros fixos (${data.period.days}d)`, value: -data.otherCostsPeriod, color: "text-slate-400" },
                    ].map(({ label, value, color }) => (
                      <div key={label} className="flex justify-between text-xs">
                        <span className="text-[#8A8F98]">{label}</span>
                        <span className={color}>{R(value)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-sm font-bold pt-1 border-t border-slate-700/30">
                      <span>= Lucro líquido</span>
                      <span className={data.netProfit >= 0 ? "text-emerald-400" : "text-red-400"}>{R(data.netProfit)}</span>
                    </div>
                    {data.mrr > 0 && (
                      <div className="mt-2 p-3 rounded-xl bg-green-500/5 border border-green-500/20">
                        <p className="text-[10px] text-[#8A8F98] mb-0.5">MRR atual</p>
                        <p className="text-base font-bold text-green-400">{R(data.mrr)}<span className="text-xs text-[#8A8F98] ml-1">/ mês</span></p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </SectionCard>

            {/* Custos Fixos Mensais */}
            <SectionCard title="Custos Fixos Mensais">
              {/* Form adicionar */}
              <form onSubmit={addRecurringCost} className="flex flex-wrap gap-2 mb-4">
                <input type="text" value={rcDesc} onChange={e => setRcDesc(e.target.value)}
                  placeholder="Descrição (ex: VPS Hostinger)" required
                  className="bg-[#111827] border border-slate-700/60 text-xs text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary-500/60 flex-1 min-w-32"
                />
                <div className="relative">
                  <select value={rcCategory} onChange={e => setRcCategory(e.target.value)}
                    className="appearance-none bg-[#111827] border border-slate-700/60 text-xs text-white rounded-lg pl-3 pr-7 py-2 focus:outline-none"
                  >
                    {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8A8F98] pointer-events-none" />
                </div>
                <input type="number" step="0.01" min="0.01" value={rcAmount} onChange={e => setRcAmount(e.target.value)}
                  placeholder="R$/mês" required
                  className="bg-[#111827] border border-slate-700/60 text-xs text-white rounded-lg px-3 py-2 focus:outline-none focus:border-primary-500/60 w-24"
                />
                <button type="submit" disabled={rcLoading}
                  className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Plus size={14} /> Adicionar
                </button>
              </form>

              {/* Lista */}
              {(!data?.recurringCosts?.length) ? (
                <p className="text-xs text-[#8A8F98] text-center py-4">Nenhum custo fixo cadastrado</p>
              ) : (
                <div className="space-y-1.5">
                  {data.recurringCosts.map(c => (
                    <div key={c.id} className="bg-[#111827] rounded-lg px-3 py-2 group">
                      {editingId === c.id ? (
                        <div className="flex flex-wrap gap-2 items-center">
                          <input value={editDesc} onChange={e => setEditDesc(e.target.value)}
                            className="bg-[#0F172A] border border-primary-500/60 text-xs text-white rounded px-2 py-1 flex-1 min-w-24 focus:outline-none"
                          />
                          <div className="relative">
                            <select value={editCategory} onChange={e => setEditCategory(e.target.value)}
                              className="appearance-none bg-[#0F172A] border border-slate-700/60 text-xs text-white rounded pl-2 pr-6 py-1 focus:outline-none"
                            >
                              {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                            </select>
                            <ChevronDown size={10} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#8A8F98] pointer-events-none" />
                          </div>
                          <input type="number" step="0.01" value={editAmount} onChange={e => setEditAmount(e.target.value)}
                            className="bg-[#0F172A] border border-primary-500/60 text-xs text-white rounded px-2 py-1 w-20 focus:outline-none"
                          />
                          <button onClick={() => saveEdit(c.id)} className="text-xs bg-primary-600 hover:bg-primary-700 text-white px-2 py-1 rounded transition-colors">Salvar</button>
                          <button onClick={() => setEditingId(null)} className="text-xs text-[#8A8F98] hover:text-white px-2 py-1 rounded transition-colors">Cancelar</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-primary-400 bg-primary-500/10 px-1.5 py-0.5 rounded shrink-0">{CATEGORY_LABEL[c.category] || c.category}</span>
                          <span className="text-xs text-white flex-1 truncate">{c.description}</span>
                          <span className="text-xs font-semibold text-red-400 shrink-0">{R(c.costCents / 100)}/mês</span>
                          <button onClick={() => startEdit(c)} className="text-[#8A8F98] hover:text-primary-400 transition-colors opacity-0 group-hover:opacity-100 shrink-0">
                            <Settings size={12} />
                          </button>
                          <button onClick={() => deleteRecurringCost(c.id)} className="text-[#8A8F98] hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100 shrink-0">
                            <Trash2 size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="flex justify-between pt-2 border-t border-slate-700/30">
                    <span className="text-xs text-[#8A8F98]">Total mensal</span>
                    <span className="text-xs font-bold text-red-400">{R(data.otherCostsMonthly)}</span>
                  </div>
                </div>
              )}
            </SectionCard>
          </div>

          {/* ── CAC & Aquisição ── */}
          {data.cac && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Target size={16} className="text-primary-400" />
                Aquisição & Economia de Unidade
              </h2>

              {/* KPIs — situação atual */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {/* CAC */}
                <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide">CAC histórico</p>
                      <Tooltip text={`Gasto total em ads ÷ clientes pagantes históricos = ${data.cac.cacAllTime != null ? R(data.cac.cacAllTime) : "—"}. O CAC do período usa apenas ads e clientes DENTRO do intervalo selecionado — pode diferir se houver ad spend fora do período ou clientes que converteram em datas diferentes.`} />
                    </div>
                    <Target size={16} className="text-primary-400 opacity-70" />
                  </div>
                  <p className="text-2xl font-bold text-primary-400">
                    {data.cac.cacAllTime != null ? R(data.cac.cacAllTime) : "—"}
                  </p>
                  <p className="text-[11px] text-[#8A8F98] mt-1">
                    {data.cac.allTimePaid} pagantes · {R(data.cac.allTimeAdSpendBrl)} em ads
                  </p>
                  {data.cac.cacPeriod != null && (
                    <p className="text-[10px] text-cyan-400 mt-1">Período: {R(data.cac.cacPeriod)}</p>
                  )}
                </div>

                {/* Payback atual */}
                <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide">Payback atual</p>
                      <Tooltip text="CAC ÷ ARPU — em quantos meses o cliente paga o custo de aquisição. Saudável para B2C: menos de 6 meses. Acima de 12 meses é preocupante." />
                    </div>
                    <Clock size={16} className={cn("opacity-70",
                      data.cac.paybackAllTime == null ? "text-slate-400"
                      : data.cac.paybackAllTime <= 6 ? "text-green-400"
                      : data.cac.paybackAllTime <= 12 ? "text-yellow-400"
                      : "text-red-400"
                    )} />
                  </div>
                  <p className={cn("text-2xl font-bold",
                    data.cac.paybackAllTime == null ? "text-slate-400"
                    : data.cac.paybackAllTime <= 6 ? "text-green-400"
                    : data.cac.paybackAllTime <= 12 ? "text-yellow-400"
                    : "text-red-400"
                  )}>
                    {data.cac.paybackAllTime != null ? `${data.cac.paybackAllTime} m` : "—"}
                  </p>
                  <p className="text-[11px] text-[#8A8F98] mt-1">
                    {data.cac.paybackAllTime == null ? "sem dados de ads"
                    : data.cac.paybackAllTime <= 6 ? "ótimo ✓"
                    : data.cac.paybackAllTime <= 12 ? "aceitável"
                    : "muito alto — reduzir CAC"}
                  </p>
                  {data.cac.paybackIdeal != null && (
                    <p className="text-[10px] text-emerald-400 mt-1">Meta: ≤ {data.cac.paybackIdeal} m</p>
                  )}
                </div>

                {/* LTV estimado */}
                <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide">LTV estimado</p>
                      <Tooltip text="ARPU ÷ churn mensal = receita média por cliente durante toda a vida dele. Fixado em 20% de churn/mês (cenário Realista) — não usa dados históricos insuficientes." />
                    </div>
                    <TrendingUp size={16} className="text-green-400 opacity-70" />
                  </div>
                  <p className="text-2xl font-bold text-green-400">
                    {data.cac.ltv != null ? R(data.cac.ltv) : "—"}
                  </p>
                  <p className="text-[11px] text-[#8A8F98] mt-1">
                    ARPU {R(data.arpu)} · churn 20%/mês · ~5 meses
                  </p>
                </div>

                {/* LTV:CAC */}
                <div className={cn(
                  "bg-[#0F172A] border rounded-2xl p-5",
                  data.cac.ltvCacRatio == null ? "border-slate-700/60"
                  : data.cac.ltvCacRatio >= 3 ? "border-green-500/40 bg-green-500/5"
                  : data.cac.ltvCacRatio >= 1 ? "border-yellow-500/40 bg-yellow-500/5"
                  : "border-red-500/40 bg-red-500/5"
                )}>
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide">LTV : CAC</p>
                      <Tooltip text="LTV (20% churn) ÷ CAC histórico. Meta saudável para B2C: ≥ 3x. Abaixo de 1x = você gasta mais pra adquirir do que vai receber." />
                    </div>
                    <TrendingDown size={16} className={cn("opacity-70",
                      data.cac.ltvCacRatio == null ? "text-slate-400"
                      : data.cac.ltvCacRatio >= 3 ? "text-green-400"
                      : data.cac.ltvCacRatio >= 1 ? "text-yellow-400"
                      : "text-red-400"
                    )} />
                  </div>
                  <p className={cn("text-2xl font-bold",
                    data.cac.ltvCacRatio == null ? "text-slate-400"
                    : data.cac.ltvCacRatio >= 3 ? "text-green-400"
                    : data.cac.ltvCacRatio >= 1 ? "text-yellow-400"
                    : "text-red-400"
                  )}>
                    {data.cac.ltvCacRatio != null ? `${data.cac.ltvCacRatio}x` : "—"}
                  </p>
                  <p className="text-[11px] text-[#8A8F98] mt-1">
                    {data.cac.ltvCacRatio == null ? "sem dados de ads ainda"
                    : data.cac.ltvCacRatio >= 3 ? "saudável — meta ≥ 3x ✓"
                    : data.cac.ltvCacRatio >= 1 ? "atenção — meta é ≥ 3x"
                    : "crítico — CAC muito alto"}
                  </p>
                </div>
              </div>

              {/* Metas para LTV:CAC ≥ 3x */}
              {(data.cac.cacIdeal != null || data.cac.paybackIdeal != null) && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-[#0F172A] border border-emerald-500/30 bg-emerald-500/5 rounded-2xl p-5">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-1.5">
                        <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide">CAC ideal (meta)</p>
                        <Tooltip text="O CAC máximo para que LTV:CAC ≥ 3x. Calculado como LTV (20% churn) ÷ 3. Se seu CAC estiver acima disso, a aquisição está cara." />
                      </div>
                      <Target size={16} className="text-emerald-400 opacity-70" />
                    </div>
                    <p className="text-2xl font-bold text-emerald-400">
                      {data.cac.cacIdeal != null ? R(data.cac.cacIdeal) : "—"}
                    </p>
                    <p className="text-[11px] mt-1">
                      {data.cac.cacAllTime != null && data.cac.cacIdeal != null ? (
                        data.cac.cacAllTime <= data.cac.cacIdeal
                          ? <span className="text-emerald-400">CAC atual dentro da meta ✓</span>
                          : <span className="text-red-400">CAC atual {R(data.cac.cacAllTime)} — {R(data.cac.cacAllTime - data.cac.cacIdeal)} acima da meta</span>
                      ) : (
                        <span className="text-[#8A8F98]">LTV(20%) ÷ 3</span>
                      )}
                    </p>
                  </div>

                  <div className="bg-[#0F172A] border border-emerald-500/30 bg-emerald-500/5 rounded-2xl p-5">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-1.5">
                        <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide">Payback ideal (meta)</p>
                        <Tooltip text="Payback com o CAC ideal. Se o CAC estiver na meta, em quantos meses o cliente pagaria o custo de aquisição." />
                      </div>
                      <Clock size={16} className="text-emerald-400 opacity-70" />
                    </div>
                    <p className="text-2xl font-bold text-emerald-400">
                      {data.cac.paybackIdeal != null ? `${data.cac.paybackIdeal} m` : "—"}
                    </p>
                    <p className="text-[11px] text-[#8A8F98] mt-1">
                      meses · meta para LTV:CAC ≥ 3x
                    </p>
                  </div>
                </div>
              )}

              {/* ── Cenários de LTV ── */}
              {data.cac.ltvScenarios && data.cac.ltvScenarios.length > 0 && (
                <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-sm font-semibold text-white">Cenários de LTV</h3>
                    <Tooltip text="LTV projetado por cenário de churn mensal. Conservadores para B2C — se a realidade for melhor, ótimo! Use isso para planejar sem surpresas." />
                  </div>
                  <p className="text-[10px] text-[#8A8F98] mb-4">Baseados em churn mensal fixo — independente de dados históricos (ainda insuficientes)</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-[10px] text-[#8A8F98] uppercase border-b border-slate-700/40">
                          <th className="text-left pb-2 pr-4">Cenário</th>
                          <th className="text-center pb-2 pr-4">Churn/mês</th>
                          <th className="text-center pb-2 pr-4">Cliente fica</th>
                          <th className="text-right pb-2 pr-4">LTV</th>
                          <th className="text-right pb-2 pr-4">CAC ideal</th>
                          <th className="text-right pb-2 pr-4">LTV:CAC atual</th>
                          <th className="text-right pb-2 pr-4">LTV:CAC ideal</th>
                          <th className="text-right pb-2 pr-4">Lucro c/ CAC atual</th>
                          <th className="text-right pb-2">Lucro c/ CAC ideal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/20">
                        {data.cac.ltvScenarios.map(s => {
                          const isGood = s.ltvCac != null && s.ltvCac >= 3;
                          const isMid  = s.ltvCac != null && s.ltvCac >= 1 && s.ltvCac < 3;
                          const cacOk  = data.cac.cacAllTime != null && s.cacIdeal != null && data.cac.cacAllTime <= s.cacIdeal;
                          return (
                            <tr key={s.key}>
                              <td className="py-2 pr-4 font-medium text-white">{s.label}</td>
                              <td className="py-2 pr-4 text-center text-[#8A8F98]">{s.churnPct}%</td>
                              <td className="py-2 pr-4 text-center text-[#8A8F98]">~{s.avgMonths} m</td>
                              <td className="py-2 pr-4 text-right font-semibold text-white">
                                {s.ltv != null ? R(s.ltv) : "—"}
                              </td>
                              <td className="py-2 pr-4 text-right">
                                <span className={cn(cacOk ? "text-emerald-400" : "text-orange-400")}>
                                  {s.cacIdeal != null ? R(s.cacIdeal) : "—"}
                                </span>
                              </td>
                              <td className="py-2 pr-4 text-right font-bold">
                                <span className={cn(
                                  isGood ? "text-green-400" : isMid ? "text-yellow-400" : "text-red-400"
                                )}>
                                  {s.ltvCac != null ? `${s.ltvCac}x` : "—"}
                                </span>
                              </td>
                              <td className="py-2 pr-4 text-right font-bold text-green-400">
                                3.0x
                              </td>
                              <td className="py-2 pr-4 text-right font-bold">
                                {(() => {
                                  if (s.ltv == null || data.cac.cacAllTime == null) return <span className="text-slate-600">—</span>;
                                  const profit = s.ltv - data.cac.cacAllTime;
                                  return (
                                    <span className={cn(profit >= 0 ? "text-green-400" : "text-red-400")}>
                                      {profit >= 0 ? "+" : ""}{R(profit)}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="py-2 text-right font-bold">
                                {(() => {
                                  if (s.ltv == null || s.cacIdeal == null) return <span className="text-slate-600">—</span>;
                                  const profit = s.ltv - s.cacIdeal;
                                  return (
                                    <span className="text-green-400">+{R(profit)}</span>
                                  );
                                })()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {data.cac.cacAllTime == null && (
                    <p className="text-[10px] text-[#8A8F98] mt-3">* LTV:CAC indisponível — cadastre gastos com ads para calcular o CAC</p>
                  )}
                </div>
              )}

              {/* Breakdown por plano */}
              <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                <h3 className="text-sm font-semibold text-white mb-4">Economia por plano</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[#8A8F98] border-b border-slate-700/40">
                        <th className="text-left pb-2 pr-4 font-medium">Plano</th>
                        <th className="text-right pb-2 pr-4 font-medium">Assinantes</th>
                        <th className="text-right pb-2 pr-4 font-medium">Fatura</th>
                        <th className="text-right pb-2 pr-4 font-medium">Equiv. mensal</th>
                        <th className="text-right pb-2 pr-4 font-medium">LTV est.</th>
                        <th className="text-right pb-2 font-medium">Payback com CAC</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/20">
                      {(["monthly", "quarterly", "annual"] as const).map((plan) => {
                        const count = data.planCounts[plan] || 0;
                        const invoice = { monthly: 29.9, quarterly: 74.9, annual: 238.8 }[plan];
                        const monthly = { monthly: 29.9, quarterly: 24.9, annual: 19.9 }[plan];
                        // LTV por plano: 20% churn fixo (realista B2C)
                        const planLtv = Math.round(monthly / 0.20 * 100) / 100;
                        const cac = data.cac.cacAllTime;
                        const paybackMonths = cac != null && cac > 0
                          ? Math.round((cac / monthly) * 10) / 10
                          : null;
                        return (
                          <tr key={plan} className="hover:bg-slate-700/10">
                            <td className="py-2.5 pr-4">
                              <div className="flex items-center gap-2">
                                <span className={cn("w-2 h-2 rounded-full shrink-0", PLAN_COLOR[plan])} />
                                <span className="text-white font-medium">{PLAN_LABEL[plan]}</span>
                              </div>
                            </td>
                            <td className="py-2.5 pr-4 text-right text-white font-semibold">{count}</td>
                            <td className="py-2.5 pr-4 text-right text-[#8A8F98]">{R(invoice)}</td>
                            <td className="py-2.5 pr-4 text-right text-cyan-400">{R(monthly)}/mês</td>
                            <td className="py-2.5 pr-4 text-right text-green-400">
                              {planLtv != null ? R(planLtv) : "—"}
                            </td>
                            <td className="py-2.5 text-right">
                              {paybackMonths != null ? (
                                <span className={cn("font-semibold",
                                  paybackMonths <= 3 ? "text-green-400"
                                  : paybackMonths <= 12 ? "text-yellow-400"
                                  : "text-red-400"
                                )}>
                                  {paybackMonths} meses
                                </span>
                              ) : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Nota metodológica */}
              <div className="rounded-xl border border-slate-700/40 bg-slate-700/10 p-4 flex items-start gap-3">
                <AlertCircle size={15} className="text-[#8A8F98] shrink-0 mt-0.5" />
                <div className="space-y-1 text-[11px] text-[#8A8F98] leading-relaxed">
                  <p><strong className="text-white">Pagante real</strong> = usuário com planStatus=&quot;active&quot; que já realizou pagamento (trial expirado ou inexistente). Usuários em trial gratuito são excluídos de todas as métricas desta seção.</p>
                  <p><strong className="text-white">CAC histórico</strong> = total gasto em ads ÷ total de clientes pagantes (desde sempre). <strong className="text-white">CAC do período</strong> = ads no intervalo selecionado ÷ novos clientes no mesmo intervalo. Diferem quando há ad spend ou conversões fora do período.</p>
                  <p><strong className="text-white">Payback</strong> = CAC ÷ ARPU. Quantos meses de receita cobrem o custo de aquisição. Meta saudável B2C: abaixo de 6 meses.</p>
                  <p><strong className="text-white">LTV estimado</strong> = ARPU ÷ 20% (churn mensal realista). Fixado em 20% — não usa dados históricos insuficientes que geram LTV irreal.</p>
                  <p><strong className="text-white">CAC ideal</strong> = LTV ÷ 3. O CAC máximo para que LTV:CAC ≥ 3x. <strong className="text-white">LTV:CAC ≥ 3x</strong> é o benchmark saudável para B2C. Abaixo de 1x = prejuízo por cliente.</p>
                  {data.cac.newSubsInPeriod > 0 && (
                    <p><strong className="text-white">{data.cac.newSubsInPeriod} novos pagantes reais</strong> foram criados neste período.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── Trial Funnel ── */}
          {data.trialFunnel && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <FlaskConical size={16} className="text-amber-400" />
                Funil de Trial
                <Tooltip text="De cada 100 pessoas que iniciaram o teste grátis, quantas viraram clientes pagantes (Trial → Pago)." />
              </h2>

              {/* Funil visual */}
              <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {/* Iniciaram */}
                  <div className="bg-[#111827] rounded-xl p-4 text-center">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Iniciaram trial</p>
                    <p className="text-2xl font-bold text-white">{data.trialFunnel.totalStarted}</p>
                  </div>

                  {/* Em trial agora */}
                  <div className="bg-[#111827] rounded-xl p-4 text-center border border-amber-500/20">
                    <p className="text-[10px] text-amber-400 uppercase tracking-wide mb-1">Em trial agora</p>
                    <p className="text-2xl font-bold text-amber-400">{data.trialFunnel.inTrialNow}</p>
                    {data.trialFunnel.canceledRenewal > 0 && (
                      <p className="text-[10px] text-red-400 mt-1">{data.trialFunnel.canceledRenewal} cancelou renovação</p>
                    )}
                  </div>

                  {/* Converteram */}
                  <div className="bg-[#111827] rounded-xl p-4 text-center border border-green-500/20">
                    <p className="text-[10px] text-green-400 uppercase tracking-wide mb-1">Converteram</p>
                    <p className="text-2xl font-bold text-green-400">{data.trialFunnel.converted}</p>
                    <p className="text-[10px] text-[#8A8F98] mt-1">
                      {data.trialFunnel.conversionRate != null ? `${data.trialFunnel.conversionRate}%` : "—"}
                    </p>
                  </div>

                  {/* Não converteram */}
                  <div className="bg-[#111827] rounded-xl p-4 text-center border border-red-500/20">
                    <p className="text-[10px] text-red-400 uppercase tracking-wide mb-1">Não converteram</p>
                    <p className="text-2xl font-bold text-red-400">{data.trialFunnel.notConverted}</p>
                    {(data.trialFunnel.pastDue > 0 || data.trialFunnel.canceledWithoutPaying > 0) && (
                      <div className="text-[10px] text-[#8A8F98] mt-1 space-y-0.5">
                        {data.trialFunnel.pastDue > 0 && <p>{data.trialFunnel.pastDue} cobrança falhou</p>}
                        {data.trialFunnel.canceledRenewal > 0 && <p>{data.trialFunnel.canceledRenewal} cancelaram renovação</p>}
                        {data.trialFunnel.canceledWithoutPaying > 0 && <p>{data.trialFunnel.canceledWithoutPaying} canceladas</p>}
                      </div>
                    )}
                  </div>
                </div>

                {/* Taxa de conversão destaque */}
                {data.trialFunnel.conversionRate != null && (
                  <div className="mt-4 pt-4 border-t border-slate-700/30 flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <p className="text-xs text-[#8A8F98]">Taxa de conversão trial → pago</p>
                      <p className="text-[10px] text-[#8A8F98] mt-0.5">De cada {data.trialFunnel.totalStarted} pessoas que iniciaram trial, <strong className="text-white">{data.trialFunnel.converted}</strong> pagaram</p>
                    </div>
                    <div className={cn(
                      "text-2xl font-bold px-4 py-2 rounded-xl",
                      data.trialFunnel.conversionRate >= 40 ? "text-green-400 bg-green-500/10 border border-green-500/20"
                      : data.trialFunnel.conversionRate >= 20 ? "text-yellow-400 bg-yellow-500/10 border border-yellow-500/20"
                      : "text-red-400 bg-red-500/10 border border-red-500/20"
                    )}>
                      {data.trialFunnel.conversionRate}%
                    </div>
                  </div>
                )}

                {data.trialFunnel.totalStarted === 0 && (
                  <p className="text-xs text-[#8A8F98] text-center py-4">
                    Nenhum dado de trial disponível ainda.
                  </p>
                )}
              </div>

              {/* ── Receita potencial + Urgência ── */}
              {data.trialFunnel.inTrialNow > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Receita potencial */}
                  <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <DollarSign size={14} className="text-green-400" />
                      <p className="text-xs font-semibold text-white">Receita potencial</p>
                      <Tooltip text="Se todos os usuários em trial agora converterem, essa é a receita que entra." />
                    </div>
                    <p className="text-2xl font-bold text-green-400">{R(data.trialFunnel.potentialRevenue)}</p>
                    <p className="text-[10px] text-[#8A8F98] mt-1">se 100% dos {data.trialFunnel.inTrialNow} trials converterem</p>
                    {data.trialFunnel.conversionRate != null && (
                      <p className="text-[10px] text-amber-400 mt-1">
                        Com taxa atual de {data.trialFunnel.conversionRate}% → {R(data.trialFunnel.potentialRevenue * data.trialFunnel.conversionRate / 100)} esperado
                      </p>
                    )}
                  </div>

                  {/* Dias restantes + cancelou renovação */}
                  <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <Zap size={14} className="text-amber-400" />
                        <p className="text-xs font-semibold text-white">Dias restantes no trial</p>
                      </div>
                      {data.trialFunnel.canceledRenewal > 0 && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20">
                          {data.trialFunnel.canceledRenewal} cancelou renovação
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {(data.trialFunnel.byDay ?? []).slice().reverse().map(({ day, count }) => {
                        const total = data.trialFunnel.inTrialNow || 1;
                        const pct = Math.round((count / total) * 100);
                        const color = day <= 2 ? "bg-red-500" : day <= 4 ? "bg-yellow-500" : "bg-green-500";
                        const textColor = day <= 2 ? "text-red-400" : day <= 4 ? "text-yellow-400" : "text-green-400";
                        return (
                          <div key={day}>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-[10px] text-[#8A8F98]">Dia {day}</span>
                              <span className={cn("text-[10px] font-bold tabular-nums", count > 0 ? textColor : "text-slate-600")}>{count}</span>
                            </div>
                            <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                              <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ── Por LP de origem ── */}
              {data.trialFunnel.byLpOrigin.length > 0 && (
                <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Link2 size={14} className="text-violet-400" />
                    <p className="text-xs font-semibold text-white">Conversão por origem</p>
                    <Tooltip text="De qual página/origem cada trial veio e qual a taxa de conversão por origem." />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-[10px] text-[#8A8F98] uppercase">
                          <th className="text-left pb-2">Origem</th>
                          <th className="text-center pb-2">Iniciaram</th>
                          <th className="text-center pb-2">Em trial</th>
                          <th className="text-center pb-2">Converteram</th>
                          <th className="text-center pb-2">Cancelaram</th>
                          <th className="text-right pb-2">Taxa conv.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {data.trialFunnel.byLpOrigin.map(row => (
                          <tr key={row.origin}>
                            <td className="py-2 font-medium text-white capitalize">
                              {row.origin === "lp_a" ? "LP A" : row.origin === "lp_b" ? "LP B" : row.origin}
                            </td>
                            <td className="py-2 text-center text-[#8A8F98]">{row.started}</td>
                            <td className="py-2 text-center text-amber-400">{row.inTrial}</td>
                            <td className="py-2 text-center text-green-400">{row.converted}</td>
                            <td className="py-2 text-center text-red-400">{row.canceled}</td>
                            <td className="py-2 text-right">
                              <span className={cn(
                                "font-bold",
                                row.conversionRate == null ? "text-[#8A8F98]"
                                : row.conversionRate >= 40 ? "text-green-400"
                                : row.conversionRate >= 20 ? "text-yellow-400"
                                : "text-red-400"
                              )}>
                                {row.conversionRate != null ? `${row.conversionRate}%` : "—"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ── Cohort semanal ── */}
              {data.trialFunnel.cohortByWeek.length > 0 && (
                <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <BarChart3 size={14} className="text-blue-400" />
                    <p className="text-xs font-semibold text-white">Cohort semanal de trials</p>
                    <Tooltip text="Trials iniciados por semana e o resultado de cada coorte (converteram, ainda em trial, cancelaram)." />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-[10px] text-[#8A8F98] uppercase">
                          <th className="text-left pb-2">Semana</th>
                          <th className="text-center pb-2">Iniciaram</th>
                          <th className="text-center pb-2">Em trial</th>
                          <th className="text-center pb-2">Converteram</th>
                          <th className="text-center pb-2">Cancelaram</th>
                          <th className="text-right pb-2">Taxa conv.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {data.trialFunnel.cohortByWeek.map(row => (
                          <tr key={row.week}>
                            <td className="py-2 text-[#8A8F98]">
                              {new Date(row.week + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
                            </td>
                            <td className="py-2 text-center text-white font-medium">{row.started}</td>
                            <td className="py-2 text-center text-amber-400">{row.inTrial || "—"}</td>
                            <td className="py-2 text-center text-green-400">{row.converted || "—"}</td>
                            <td className="py-2 text-center text-red-400">{row.canceled || "—"}</td>
                            <td className="py-2 text-right">
                              <span className={cn(
                                "font-bold",
                                row.conversionRate == null ? "text-[#8A8F98]"
                                : row.conversionRate >= 40 ? "text-green-400"
                                : row.conversionRate >= 20 ? "text-yellow-400"
                                : "text-red-400"
                              )}>
                                {row.conversionRate != null ? `${row.conversionRate}%` : "—"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Projeção: Se os Trials Converterem ── */}
          {data.trialFunnel && data.cac && data.trialFunnel.inTrialNow > 0 && data.cac.allTimeAdSpendBrl > 0 && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Zap size={16} className="text-amber-400" />
                Projeção: Se os Trials Converterem
              </h2>
              <p className="text-[11px] text-[#8A8F98] -mt-2">
                Impacto no CAC e LTV:CAC se parte dos <strong className="text-white">{data.trialFunnel.inTrialNow} trials ativos</strong> virarem pagantes. Clientes já pagantes não são recalculados.
              </p>

              <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[10px] text-[#8A8F98] uppercase border-b border-slate-700/40">
                      <th className="text-left pb-2 pr-4">Cenário</th>
                      <th className="text-center pb-2 pr-4">Trials pagam</th>
                      <th className="text-center pb-2 pr-4">Total clientes</th>
                      <th className="text-right pb-2 pr-4">CAC ajustado</th>
                      <th className="text-right pb-2 pr-4">Payback</th>
                      <th className="text-right pb-2">LTV:CAC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/20">
                    {/* Linha real (hoje) */}
                    {(() => {
                      const cac = data.cac.cacAllTime;
                      const ltv = data.cac.ltv;
                      const ltvCac = ltv != null && cac != null && cac > 0 ? Math.round(ltv / cac * 10) / 10 : null;
                      const payback = cac != null && data.arpu > 0 ? Math.round(cac / data.arpu * 10) / 10 : null;
                      const isGood = ltvCac != null && ltvCac >= 3;
                      const isMid  = ltvCac != null && ltvCac >= 1 && ltvCac < 3;
                      return (
                        <tr className="opacity-70">
                          <td className="py-2.5 pr-4 font-medium text-[#8A8F98]">Real (hoje)</td>
                          <td className="py-2.5 pr-4 text-center text-[#8A8F98]">0</td>
                          <td className="py-2.5 pr-4 text-center text-[#8A8F98]">{data.cac.allTimePaid}</td>
                          <td className="py-2.5 pr-4 text-right text-[#8A8F98]">{cac != null ? R(cac) : "—"}</td>
                          <td className="py-2.5 pr-4 text-right text-[#8A8F98]">{payback != null ? `${payback} m` : "—"}</td>
                          <td className="py-2.5 text-right font-bold">
                            <span className={cn(isGood ? "text-green-400" : isMid ? "text-yellow-400" : "text-red-400")}>
                              {ltvCac != null ? `${ltvCac}x` : "—"}
                            </span>
                          </td>
                        </tr>
                      );
                    })()}
                    {/* Cenários */}
                    {([
                      { label: "😬 Pessimista", pct: 0.20 },
                      { label: "😐 Realista",   pct: 0.50 },
                      { label: "😊 Otimista",   pct: 0.80 },
                    ] as const).map(({ label, pct }) => {
                      const newConverts = Math.round(data.trialFunnel.inTrialNow * pct);
                      const totalClients = data.cac.allTimePaid + newConverts;
                      const adjustedCac = totalClients > 0 ? Math.round(data.cac.allTimeAdSpendBrl / totalClients * 100) / 100 : null;
                      const ltv = data.cac.ltv; // LTV@20% fixo
                      const ltvCac = ltv != null && adjustedCac != null && adjustedCac > 0
                        ? Math.round(ltv / adjustedCac * 10) / 10 : null;
                      const payback = adjustedCac != null && data.arpu > 0
                        ? Math.round(adjustedCac / data.arpu * 10) / 10 : null;
                      const isGood = ltvCac != null && ltvCac >= 3;
                      const isMid  = ltvCac != null && ltvCac >= 1 && ltvCac < 3;
                      return (
                        <tr key={label}>
                          <td className="py-2.5 pr-4 font-medium text-white">{label} ({Math.round(pct * 100)}%)</td>
                          <td className="py-2.5 pr-4 text-center text-amber-400">+{newConverts}</td>
                          <td className="py-2.5 pr-4 text-center text-white font-semibold">{totalClients}</td>
                          <td className="py-2.5 pr-4 text-right">
                            <span className={cn("font-semibold",
                              adjustedCac != null && data.cac.cacIdeal != null && adjustedCac <= data.cac.cacIdeal
                                ? "text-emerald-400" : "text-orange-400"
                            )}>
                              {adjustedCac != null ? R(adjustedCac) : "—"}
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 text-right">
                            <span className={cn("font-semibold",
                              payback == null ? "text-[#8A8F98]"
                              : payback <= 6 ? "text-green-400"
                              : payback <= 12 ? "text-yellow-400"
                              : "text-red-400"
                            )}>
                              {payback != null ? `${payback} m` : "—"}
                            </span>
                          </td>
                          <td className="py-2.5 text-right font-bold">
                            <span className={cn(isGood ? "text-green-400" : isMid ? "text-yellow-400" : "text-red-400")}>
                              {ltvCac != null ? `${ltvCac}x` : "—"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="text-[10px] text-[#8A8F98] mt-3">LTV fixado em 20% churn (realista B2C). CAC ajustado = mesmo gasto em ads ÷ mais clientes no denominador. Verde = dentro da meta (LTV:CAC ≥ 3x ou payback ≤ 6m).</p>
              </div>
            </div>
          )}

          {/* ── Aviso integração Ads ── */}
          <div className="rounded-2xl border border-blue-500/30 bg-blue-500/5 p-4 flex items-start gap-4">
            <ShoppingBag size={18} className="text-blue-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-blue-300 mb-1">Próximo passo: integração Facebook Ads</p>
              <p className="text-xs text-[#8A8F98] leading-relaxed">
                Com a API do Meta Ads, os gastos de campanhas virão automaticamente — sem precisar lançar manualmente.
                Também será possível calcular <strong className="text-white">ROAS por campanha</strong>, custo por aquisição e comparar receita vs. spend por dia.
                Para implementar: crie um App no Meta Developer Portal e forneça o App ID + App Secret.
              </p>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
