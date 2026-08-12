"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3, TrendingUp, Users, ShoppingCart, Clock, MousePointer2,
  Smartphone, Monitor, Tablet, Target, ArrowDown, RefreshCw,
  Filter, ChevronDown, Mail, Zap, Eye, Timer, Play, ArrowRight,
  Lightbulb, Phone,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
interface Overview {
  totalSessions: number; conversionRate: number; checkoutAbandonRate: number;
  avgTimeOnPage: number; topPlan: string | null; purchased: number;
}
interface FunnelStep { step: string; count: number; pct: number; }
interface ScrollRow { depth: number; count: number; pct: number; }
interface SectionRow { section: string; views: number; pct: number; avgSeconds: number; }
interface SourceRow { source: string; sessions: number; pct: number; conversions: number; convRate: number; }
interface PlanRow { plan: string; count: number; pct: number; }
interface DeviceRow { device: string; count: number; pct: number; }
interface CtaRow { cta: string; count: number; pct: number; }
interface HeatmapPoint { x: number; y: number; count: number; }
interface DailyRow { date: string; sessions: number; conversions: number; }
interface TimeToPurchase { avg: number; under60s: number; under5m: number; over5m: number; total: number; }
interface LeadsInfo { total: number; converted: number; conversionRate: number; }
interface VariantRow { key: string; experiment: string; variant: string; sessions: number; conversions: number; convRate: number; }

interface CampaignRow { campaign: string; source: string; medium: string; content: string; term: string; sessions: number; checkoutOpens: number; conversions: number; convRate: number; }
interface AbRow { page: string; label: string; sessions: number; ctaClicks: number; checkoutOpens: number; conversions: number; ctaRate: number; checkoutOpenRate: number; conversionRate: number; }

interface WebVitalsRow { country: string; samples: number; lcpP50: number | null; lcpP75: number | null; ttfbP50: number | null; ttfbP75: number | null; }

interface DashData {
  overview: Overview; funnel: FunnelStep[]; scrollDepth: ScrollRow[];
  sections: SectionRow[]; sources: SourceRow[]; plans: PlanRow[];
  devices: DeviceRow[]; ctas: CtaRow[]; clickHeatmap: HeatmapPoint[];
  daily: DailyRow[]; timeToPurchase: TimeToPurchase; leads: LeadsInfo;
  variants: VariantRow[]; campaigns: CampaignRow[]; abComparison: AbRow[];
  webVitals?: WebVitalsRow[];
  filters: { days: number; page: string | null; source: string | null; device: string | null; variant: string | null; experimentId: string | null; };
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function fmtTime(secs: number) {
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60), s = secs % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}
function fmtDate(d: string) {
  return new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}
const SECTION_LABELS: Record<string, string> = {
  hero: "Hero", pain: "Dor", consolidation: "Consolidação", features: "Funcionalidades",
  mobile: "Mobile", compare: "Comparação", rewards: "Gamificação", compound: "Efeito Composto",
  proof: "Prova Social", pricing: "Pricing", faq: "FAQ", manifesto: "Manifesto", "cta-final": "CTA Final",
};
const SOURCE_COLORS: Record<string, string> = {
  facebook: "bg-blue-500", youtube: "bg-red-500", google: "bg-yellow-500",
  instagram: "bg-pink-500", direct: "bg-slate-500", organic: "bg-green-500",
};
const DEVICE_ICONS: Record<string, React.ReactNode> = {
  mobile: <Smartphone size={14} />, desktop: <Monitor size={14} />, tablet: <Tablet size={14} />,
};

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, icon, color = "text-primary-400" }: {
  label: string; value: string | number; sub?: string; icon: React.ReactNode; color?: string;
}) {
  return (
    <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
      <div className="flex items-start justify-between mb-3">
        <p className="text-xs text-[#8A8F98] font-medium uppercase tracking-wide">{label}</p>
        <div className={cn("opacity-70", color)}>{icon}</div>
      </div>
      <p className={cn("text-2xl font-bold", color)}>{value}</p>
      {sub && <p className="text-xs text-[#8A8F98] mt-1">{sub}</p>}
    </div>
  );
}

function Bar({ pct, color = "bg-primary-500", height = "h-2" }: { pct: number; color?: string; height?: string }) {
  return (
    <div className={cn("w-full bg-slate-700/40 rounded-full overflow-hidden", height)}>
      <div className={cn("h-full rounded-full transition-all duration-500", color)} style={{ width: `${Math.min(pct, 100)}%` }} />
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
      <h3 className="text-sm font-semibold text-white mb-4">{title}</h3>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Heatmap
// ─────────────────────────────────────────────────────────────────────────────
function ClickHeatmap({ points }: { points: HeatmapPoint[] }) {
  if (!points.length) return <div className="h-64 flex items-center justify-center text-[#8A8F98] text-sm">Sem dados de clique ainda</div>;
  const maxCount = Math.max(...points.map(p => p.count), 1);

  return (
    <div className="relative w-full bg-[#0B0F1A] rounded-xl overflow-hidden" style={{ paddingTop: "177%" }}>
      <div className="absolute inset-0">
        {/* Page outline */}
        <div className="absolute inset-x-[15%] top-[2%] bottom-[2%] border border-slate-700/30 rounded" />
        {points.map((p, i) => {
          const intensity = p.count / maxCount;
          const r = Math.round(255 * intensity);
          const g = Math.round(255 * (1 - intensity));
          const size = 8 + intensity * 20;
          return (
            <div
              key={i}
              className="absolute rounded-full pointer-events-none"
              style={{
                left: `${p.x}%`, top: `${p.y}%`,
                width: size, height: size,
                transform: "translate(-50%, -50%)",
                background: `radial-gradient(circle, rgba(${r},${g},0,${0.7 * intensity + 0.2}), transparent)`,
              }}
            />
          );
        })}
      </div>
      <div className="absolute bottom-2 right-2 flex items-center gap-1">
        <div className="w-16 h-2 rounded-full" style={{ background: "linear-gradient(to right, rgba(0,255,0,0.6), rgba(255,165,0,0.6), rgba(255,0,0,0.8))" }} />
        <span className="text-[9px] text-[#8A8F98]">+ clicks</span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Daily Chart (CSS bars)
// ─────────────────────────────────────────────────────────────────────────────
function DailyChart({ data }: { data: DailyRow[] }) {
  if (!data.length) return <div className="h-32 flex items-center justify-center text-[#8A8F98] text-sm">Sem dados</div>;
  const maxSessions = Math.max(...data.map(d => d.sessions), 1);
  const last14 = data.slice(-14);

  return (
    <div className="flex items-end gap-1 h-32">
      {last14.map((d) => (
        <div key={d.date} className="flex-1 flex flex-col items-center gap-0.5 group relative">
          <div
            className="w-full rounded-t bg-primary-500/40 group-hover:bg-primary-500/70 transition-colors relative"
            style={{ height: `${(d.sessions / maxSessions) * 100}%` }}
          >
            {d.conversions > 0 && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-green-500/60 rounded-t"
                style={{ height: `${(d.conversions / d.sessions) * 100}%` }}
              />
            )}
          </div>
          {/* Tooltip */}
          <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-[#111827] border border-slate-700/60 rounded-lg px-2 py-1 text-[9px] text-white opacity-0 group-hover:opacity-100 transition-opacity z-10 whitespace-nowrap pointer-events-none">
            {fmtDate(d.date)}<br />{d.sessions} sessões · {d.conversions} conv.
          </div>
          <span className="text-[7px] text-[#8A8F98] rotate-45 origin-left">{fmtDate(d.date).split(" ")[0]}</span>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────
export default function LpAnalyticsPage() {
  const router = useRouter();
  const [data, setData] = useState<DashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [days, setDays] = useState(30);
  const [filterPage, setFilterPage] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [filterDevice, setFilterDevice] = useState("");
  const [filterVariant, setFilterVariant] = useState("");
  const [filterExperiment, setFilterExperiment] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ days: String(days) });
      if (filterPage) params.set("page", filterPage);
      if (filterSource) params.set("source", filterSource);
      if (filterDevice) params.set("device", filterDevice);
      if (filterVariant) params.set("variant", filterVariant);
      if (filterExperiment) params.set("experimentId", filterExperiment);
      const res = await fetch(`/api/admin/lp-analytics?${params}`, { cache: "no-store" });
      if (res.status === 401) { router.push("/admin"); return; }
      const json = await res.json();
      setData(json);
    } catch {
      setError("Erro ao carregar dados");
    } finally {
      setLoading(false);
    }
  }, [days, filterPage, filterSource, filterDevice, filterVariant, filterExperiment, router]);

  useEffect(() => { load(); }, [load]);

  const planLabel = (p: string) => ({ monthly: "Mensal", quarterly: "Trimestral", annual: "Anual" }[p] || p);
  const deviceLabel = (d: string) => ({ mobile: "Mobile", desktop: "Desktop", tablet: "Tablet" }[d] || d);

  return (
    <div className="min-h-screen bg-[#0B0F1A] text-white">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-[#0B0F1A]/95 backdrop-blur border-b border-slate-700/60 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <button onClick={() => router.push("/admin")} className="text-[#8A8F98] hover:text-white transition-colors text-sm">← Admin</button>
            <span className="text-slate-700">/</span>
            <h1 className="text-base font-bold flex items-center gap-2">
              <BarChart3 size={18} className="text-primary-400" />
              Analytics LP
            </h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Period */}
            <div className="relative">
              <select
                value={days}
                onChange={e => setDays(Number(e.target.value))}
                className="appearance-none bg-[#0F172A] border border-slate-700/60 text-xs text-white rounded-lg pl-3 pr-7 py-1.5 focus:outline-none focus:border-primary-500/60"
              >
                <option value={7}>Últimos 7 dias</option>
                <option value={14}>Últimos 14 dias</option>
                <option value={30}>Últimos 30 dias</option>
                <option value={60}>Últimos 60 dias</option>
                <option value={90}>Últimos 90 dias</option>
              </select>
              <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8A8F98] pointer-events-none" />
            </div>
            {/* Page filter */}
            <input
              type="text"
              value={filterPage}
              onChange={e => setFilterPage(e.target.value)}
              placeholder="Página (ex: lp12)"
              className="bg-[#0F172A] border border-slate-700/60 text-xs text-white rounded-lg px-3 py-1.5 w-28 focus:outline-none focus:border-primary-500/60 placeholder-[#8A8F98]"
            />
            {/* Source filter */}
            <input
              type="text"
              value={filterSource}
              onChange={e => setFilterSource(e.target.value)}
              placeholder="Origem"
              className="bg-[#0F172A] border border-slate-700/60 text-xs text-white rounded-lg px-3 py-1.5 w-24 focus:outline-none focus:border-primary-500/60 placeholder-[#8A8F98]"
            />
            {/* Device filter */}
            <div className="relative">
              <select
                value={filterDevice}
                onChange={e => setFilterDevice(e.target.value)}
                className="appearance-none bg-[#0F172A] border border-slate-700/60 text-xs text-white rounded-lg pl-3 pr-7 py-1.5 focus:outline-none focus:border-primary-500/60"
              >
                <option value="">Dispositivo</option>
                <option value="mobile">Mobile</option>
                <option value="desktop">Desktop</option>
                <option value="tablet">Tablet</option>
              </select>
              <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8A8F98] pointer-events-none" />
            </div>
            {/* Experiment filter */}
            <input
              type="text"
              value={filterExperiment}
              onChange={e => setFilterExperiment(e.target.value)}
              placeholder="Experimento"
              className="bg-[#0F172A] border border-slate-700/60 text-xs text-white rounded-lg px-3 py-1.5 w-28 focus:outline-none focus:border-primary-500/60 placeholder-[#8A8F98]"
            />
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
              {loading ? "..." : "Aplicar"}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 text-sm">{error}</div>
        </div>
      )}

      {loading && !data && (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {data && (
        <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">

          {/* ── Próxima melhoria: captura de telefone ── */}
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 flex items-start gap-4">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center shrink-0 mt-0.5">
              <Lightbulb size={18} className="text-amber-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <p className="text-sm font-semibold text-amber-300">Próxima melhoria: Funil de recuperação via WhatsApp</p>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-medium shrink-0">Pendente</span>
              </div>
              <p className="text-xs text-[#8A8F98] leading-relaxed">
                Antes do checkout, capturar o <strong className="text-white">número de telefone</strong> do visitante.
                Isso permite montar um funil de recuperação de carrinho via <strong className="text-white">WhatsApp</strong> —
                muito mais eficiente do que e-mail. Ao confirmar o número, disparar automaticamente uma sequência:
                <span className="text-amber-400"> 1h após abandono → 24h → 72h</span>, com mensagem personalizada e link direto para o checkout.
                Implementar como passo opcional antes da abertura do Stripe Embedded Checkout.
              </p>
              <div className="flex flex-wrap gap-2 mt-2.5">
                {["Captura de telefone pré-checkout", "Webhook checkout.session.expired → salva lead", "Sequência WhatsApp via Evolution API", "Dashboard de leads com status"].map(tag => (
                  <span key={tag} className="text-[10px] px-2 py-0.5 bg-[#0F172A] border border-slate-700/60 rounded-full text-[#8A8F98]">{tag}</span>
                ))}
              </div>
            </div>
            <Phone size={16} className="text-amber-400/50 shrink-0 mt-1" />
          </div>

          {/* ── KPI Cards ── */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <KpiCard label="Sessões" value={data.overview.totalSessions.toLocaleString("pt-BR")} icon={<Users size={18} />} color="text-primary-400" />
            <KpiCard label="Conversão" value={`${data.overview.conversionRate}%`} sub={`${data.overview.purchased} compras`} icon={<ShoppingCart size={18} />} color="text-green-400" />
            <KpiCard label="Aband. Checkout" value={`${data.overview.checkoutAbandonRate}%`} icon={<ArrowDown size={18} />} color="text-orange-400" />
            <KpiCard label="Tempo médio" value={fmtTime(data.overview.avgTimeOnPage)} icon={<Clock size={18} />} color="text-cyan-400" />
            <KpiCard label="Plano top" value={planLabel(data.overview.topPlan || "—")} icon={<Target size={18} />} color="text-primary-400" />
            <KpiCard label="Leads capturados" value={data.leads.total} sub={`${data.leads.conversionRate}% converteram`} icon={<Mail size={18} />} color="text-pink-400" />
          </div>

          {/* ── Funnel + Daily ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Funnel */}
            <SectionCard title="Funil de Conversão">
              <div className="space-y-3">
                {data.funnel.map((step, i) => {
                  const drop = i > 0 ? data.funnel[i - 1].pct - step.pct : 0;
                  return (
                    <div key={step.step}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-[#8A8F98]">{step.step}</span>
                        <div className="flex items-center gap-2">
                          {drop > 0 && <span className="text-[10px] text-red-400">-{drop.toFixed(1)}%</span>}
                          <span className="text-xs font-semibold text-white">{step.count.toLocaleString("pt-BR")}</span>
                          <span className="text-[10px] text-[#8A8F98] w-10 text-right">{step.pct}%</span>
                        </div>
                      </div>
                      <Bar pct={step.pct} color={i === 4 ? "bg-green-500" : "bg-primary-500"} height="h-3" />
                    </div>
                  );
                })}
              </div>
            </SectionCard>

            {/* Daily trend */}
            <SectionCard title={`Sessões + Conversões (últimos ${Math.min(data.daily.length, 14)} dias)`}>
              <DailyChart data={data.daily} />
              <div className="flex items-center gap-4 mt-3 text-[10px] text-[#8A8F98]">
                <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded bg-primary-500/40 inline-block" />Sessões</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded bg-green-500/60 inline-block" />Conversões</span>
              </div>
            </SectionCard>
          </div>

          {/* ── Scroll Depth + Sections ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Scroll Depth */}
            <SectionCard title="Profundidade de Scroll">
              <div className="space-y-3">
                {data.scrollDepth.map((row) => (
                  <div key={row.depth}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-[#8A8F98]">Chegou a {row.depth}%</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">{row.count}</span>
                        <span className="text-[10px] text-[#8A8F98] w-10 text-right">{row.pct}%</span>
                      </div>
                    </div>
                    <Bar pct={row.pct} color={row.depth >= 90 ? "bg-green-500" : row.depth >= 50 ? "bg-cyan-500" : "bg-primary-500"} />
                  </div>
                ))}
              </div>
            </SectionCard>

            {/* Sections */}
            <SectionCard title="Engajamento por Seção">
              <div className="space-y-2.5">
                {data.sections.slice(0, 10).map((row) => (
                  <div key={row.section} className="flex items-center gap-3">
                    <span className="text-[10px] text-[#8A8F98] w-28 shrink-0 truncate">{SECTION_LABELS[row.section] || row.section}</span>
                    <div className="flex-1">
                      <Bar pct={row.pct} color="bg-primary-500/70" height="h-1.5" />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-white w-8 text-right">{row.pct}%</span>
                      {row.avgSeconds > 0 && (
                        <span className="text-[9px] text-[#8A8F98] flex items-center gap-0.5">
                          <Timer size={9} />{fmtTime(row.avgSeconds)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>

          {/* ── Sources + Devices + Plans ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Sources */}
            <SectionCard title="Origens do Tráfego">
              <div className="space-y-3">
                {data.sources.map((row) => (
                  <div key={row.source}>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className={cn("w-2 h-2 rounded-full", SOURCE_COLORS[row.source] || "bg-slate-400")} />
                        <span className="text-xs text-[#8A8F98] capitalize">{row.source || "direto"}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-green-400">{row.convRate}% conv.</span>
                        <span className="text-xs font-semibold">{row.sessions}</span>
                      </div>
                    </div>
                    <Bar pct={row.pct} color={SOURCE_COLORS[row.source] || "bg-slate-500"} />
                  </div>
                ))}
                {!data.sources.length && <p className="text-xs text-[#8A8F98]">Sem dados ainda</p>}
              </div>
            </SectionCard>

            {/* Devices */}
            <SectionCard title="Dispositivos">
              <div className="space-y-3">
                {data.devices.map((row) => (
                  <div key={row.device}>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2 text-[#8A8F98]">
                        {DEVICE_ICONS[row.device] || <Monitor size={14} />}
                        <span className="text-xs capitalize">{deviceLabel(row.device)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">{row.count}</span>
                        <span className="text-[10px] text-[#8A8F98] w-8 text-right">{row.pct}%</span>
                      </div>
                    </div>
                    <Bar pct={row.pct} color="bg-cyan-500/70" />
                  </div>
                ))}
              </div>
            </SectionCard>

            {/* Web Vitals por país (RUM) */}
            <SectionCard title="Velocidade por país (visitantes reais)">
              <div className="space-y-1">
                {(data.webVitals || []).length > 0 && (
                  <div className="grid grid-cols-[2.5rem_1fr_1fr_2.5rem] gap-2 text-[10px] text-[#8A8F98] pb-1 border-b border-white/5">
                    <span>País</span>
                    <span className="text-right">LCP p50 / p75</span>
                    <span className="text-right">TTFB p50 / p75</span>
                    <span className="text-right">n</span>
                  </div>
                )}
                {(data.webVitals || []).map((row) => {
                  const lcpColor = (v: number | null) =>
                    v == null ? "text-[#8A8F98]" : v <= 2500 ? "text-emerald-400" : v <= 4000 ? "text-amber-400" : "text-red-400";
                  const fmt = (v: number | null) => (v == null ? "—" : v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${v}ms`);
                  return (
                    <div key={row.country} className="grid grid-cols-[2.5rem_1fr_1fr_2.5rem] gap-2 text-xs py-1">
                      <span className="font-semibold">{row.country}</span>
                      <span className={`text-right ${lcpColor(row.lcpP75)}`}>
                        {fmt(row.lcpP50)} / {fmt(row.lcpP75)}
                      </span>
                      <span className="text-right text-[#8A8F98]">
                        {fmt(row.ttfbP50)} / {fmt(row.ttfbP75)}
                      </span>
                      <span className="text-right text-[#8A8F98]">{row.samples}</span>
                    </div>
                  );
                })}
                {!(data.webVitals || []).length && (
                  <p className="text-xs text-[#8A8F98]">Sem dados ainda — coleta começa após o próximo deploy</p>
                )}
              </div>
            </SectionCard>

            {/* Plans */}
            <SectionCard title="Planos Selecionados">
              <div className="space-y-3">
                {data.plans.map((row) => (
                  <div key={row.plan}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-[#8A8F98]">{planLabel(row.plan)}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">{row.count}</span>
                        <span className="text-[10px] text-[#8A8F98] w-8 text-right">{row.pct}%</span>
                      </div>
                    </div>
                    <Bar pct={row.pct} color="bg-violet-500/70" />
                  </div>
                ))}
                {!data.plans.length && <p className="text-xs text-[#8A8F98]">Sem dados ainda</p>}
              </div>
            </SectionCard>
          </div>

          {/* ── CTAs + Time to Purchase + Leads ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* CTAs */}
            <SectionCard title="Performance dos CTAs">
              <div className="space-y-3">
                {data.ctas.map((row) => (
                  <div key={row.cta}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-[#8A8F98] font-mono">{row.cta}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">{row.count}</span>
                        <span className="text-[10px] text-[#8A8F98] w-8 text-right">{row.pct}%</span>
                      </div>
                    </div>
                    <Bar pct={row.pct} color="bg-orange-500/70" />
                  </div>
                ))}
                {!data.ctas.length && <p className="text-xs text-[#8A8F98]">Sem dados ainda</p>}
              </div>
            </SectionCard>

            {/* Time to purchase */}
            <SectionCard title="Tempo até Compra">
              {data.timeToPurchase.total > 0 ? (
                <div className="space-y-4">
                  <div className="text-center">
                    <p className="text-3xl font-bold text-green-400">{fmtTime(data.timeToPurchase.avg)}</p>
                    <p className="text-xs text-[#8A8F98] mt-1">média ({data.timeToPurchase.total} compras)</p>
                  </div>
                  <div className="space-y-2">
                    {[
                      { label: "< 1 minuto (impulsivo)", count: data.timeToPurchase.under60s, color: "bg-green-500" },
                      { label: "1–5 minutos", count: data.timeToPurchase.under5m, color: "bg-cyan-500" },
                      { label: "> 5 minutos (deliberado)", count: data.timeToPurchase.over5m, color: "bg-primary-500" },
                    ].map(r => (
                      <div key={r.label} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className={cn("w-2 h-2 rounded-full", r.color)} />
                          <span className="text-[#8A8F98]">{r.label}</span>
                        </div>
                        <span className="font-semibold">{r.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="h-32 flex items-center justify-center text-[#8A8F98] text-sm">Sem conversões ainda</div>
              )}
            </SectionCard>

            {/* Leads */}
            <SectionCard title="Leads Capturados">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#111827] rounded-xl p-3 text-center">
                    <p className="text-2xl font-bold text-pink-400">{data.leads.total}</p>
                    <p className="text-[10px] text-[#8A8F98] mt-1">total</p>
                  </div>
                  <div className="bg-[#111827] rounded-xl p-3 text-center">
                    <p className="text-2xl font-bold text-green-400">{data.leads.converted}</p>
                    <p className="text-[10px] text-[#8A8F98] mt-1">converteram</p>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#8A8F98]">Taxa de conversão de leads</span>
                    <span className="font-semibold text-green-400">{data.leads.conversionRate}%</span>
                  </div>
                  <Bar pct={data.leads.conversionRate} color="bg-green-500" />
                </div>
                <p className="text-[10px] text-[#8A8F98]">E-mails coletados antes do checkout para remarketing e recuperação de carrinho.</p>
              </div>
            </SectionCard>
          </div>

          {/* ── Campanhas / UTM Breakdown ── */}
          <SectionCard title="Campanhas e UTMs — Detalhamento">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[#8A8F98] border-b border-slate-700/40">
                    <th className="text-left pb-2 pr-4 font-medium">Campanha</th>
                    <th className="text-left pb-2 pr-4 font-medium">Anúncio</th>
                    <th className="text-left pb-2 pr-4 font-medium">Conjunto</th>
                    <th className="text-left pb-2 pr-4 font-medium">Origem</th>
                    <th className="text-right pb-2 pr-4 font-medium">Sessões</th>
                    <th className="text-right pb-2 pr-4 font-medium">Checkout</th>
                    <th className="text-right pb-2 pr-4 font-medium">Vendas</th>
                    <th className="text-right pb-2 font-medium">Conv.%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/20">
                  {data.campaigns?.map((row, i) => (
                    <tr key={i} className={cn("hover:bg-slate-700/10 transition-colors", row.conversions > 0 && "bg-green-500/5")}>
                      <td className="py-2 pr-4 max-w-[200px]">
                        <span className="font-mono text-[10px] text-white/80 block truncate" title={row.campaign}>{row.campaign}</span>
                      </td>
                      <td className="py-2 pr-4 max-w-[140px]">
                        <span className="font-mono text-[10px] text-white/70 block truncate" title={row.content}>{row.content}</span>
                      </td>
                      <td className="py-2 pr-4 max-w-[140px]">
                        <span className="font-mono text-[10px] text-white/70 block truncate" title={row.term}>{row.term}</span>
                      </td>
                      <td className="py-2 pr-4">
                        <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold",
                          row.source === "FB" || row.source === "facebook" ? "bg-blue-500/20 text-blue-300" :
                          row.source === "ig" || row.source === "instagram" ? "bg-pink-500/20 text-pink-300" :
                          row.source === "google" ? "bg-yellow-500/20 text-yellow-300" :
                          "bg-slate-500/20 text-slate-300"
                        )}>{row.source}</span>
                      </td>
                      <td className="py-2 pr-4 text-right font-semibold">{row.sessions}</td>
                      <td className="py-2 pr-4 text-right text-cyan-400">{row.checkoutOpens}</td>
                      <td className="py-2 pr-4 text-right">
                        {row.conversions > 0
                          ? <span className="text-green-400 font-bold">{row.conversions}</span>
                          : <span className="text-[#8A8F98]">0</span>}
                      </td>
                      <td className="py-2 text-right">
                        {row.convRate > 0
                          ? <span className="text-green-400 font-semibold">{row.convRate}%</span>
                          : <span className="text-[#8A8F98]">—</span>}
                      </td>
                    </tr>
                  ))}
                  {!data.campaigns?.length && (
                    <tr><td colSpan={9} className="py-4 text-center text-[#8A8F98]">Sem dados ainda</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>

          {/* ── Heatmap ── */}
          <SectionCard title="Heatmap de Cliques">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-1">
                <ClickHeatmap points={data.clickHeatmap} />
              </div>
              <div className="lg:col-span-2 flex flex-col justify-between">
                <div className="space-y-3">
                  <p className="text-xs text-[#8A8F98]">
                    Mapa de calor baseado em {data.clickHeatmap.reduce((a, b) => a + b.count, 0).toLocaleString("pt-BR")} cliques registrados.
                    Zonas vermelhas = mais clicadas.
                  </p>
                  <div className="space-y-2">
                    {data.clickHeatmap.slice(0, 8).map((p, i) => (
                      <div key={i} className="flex items-center gap-3 text-xs">
                        <span className="text-[#8A8F98] w-4 shrink-0">#{i + 1}</span>
                        <span className="text-white font-mono">x:{p.x}% y:{p.y}%</span>
                        <Bar pct={(p.count / (data.clickHeatmap[0]?.count || 1)) * 100} color="bg-orange-500/60" height="h-1.5" />
                        <span className="shrink-0 font-semibold">{p.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="text-[10px] text-[#8A8F98] mt-4">Coordenadas em % da largura/altura total da página.</p>
              </div>
            </div>
          </SectionCard>

          {/* ── A/B LP Comparison ── */}
          {data.abComparison && data.abComparison.some(r => r.sessions > 0) && (
            <SectionCard title="Comparação A/B — LP A vs LP B">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                {data.abComparison.map((row) => (
                  <div key={row.page} className={cn(
                    "rounded-xl border p-4",
                    row.page === "lp_a" ? "border-primary-500/30 bg-primary-500/5" : "border-cyan-500/30 bg-cyan-500/5"
                  )}>
                    <div className="flex items-center justify-between mb-3">
                      <h4 className={cn("text-sm font-bold", row.page === "lp_a" ? "text-primary-400" : "text-cyan-400")}>{row.label}</h4>
                      <span className="text-[10px] text-[#8A8F98] font-mono">{row.page}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-xl font-bold text-white">{row.sessions.toLocaleString("pt-BR")}</p>
                        <p className="text-[10px] text-[#8A8F98]">Sessões</p>
                      </div>
                      <div>
                        <p className={cn("text-xl font-bold", row.conversionRate > 0 ? "text-green-400" : "text-white")}>{row.conversionRate}%</p>
                        <p className="text-[10px] text-[#8A8F98]">Conversão</p>
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-white">{row.checkoutOpens.toLocaleString("pt-BR")}</p>
                        <p className="text-[10px] text-[#8A8F98]">Checkout abertos ({row.checkoutOpenRate}%)</p>
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-white">{row.conversions.toLocaleString("pt-BR")}</p>
                        <p className="text-[10px] text-[#8A8F98]">Compras</p>
                      </div>
                    </div>
                    <div className="mt-3 space-y-1.5">
                      <div>
                        <div className="flex justify-between text-[10px] mb-0.5">
                          <span className="text-[#8A8F98]">CTA → Checkout</span>
                          <span className="text-white">{row.checkoutOpenRate}%</span>
                        </div>
                        <Bar pct={row.checkoutOpenRate} color={row.page === "lp_a" ? "bg-primary-500" : "bg-cyan-500"} />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] mb-0.5">
                          <span className="text-[#8A8F98]">Checkout → Compra</span>
                          <span className="text-white">{row.checkoutOpens > 0 ? Math.round((row.conversions / row.checkoutOpens) * 1000) / 10 : 0}%</span>
                        </div>
                        <Bar pct={row.checkoutOpens > 0 ? (row.conversions / row.checkoutOpens) * 100 : 0} color="bg-green-500" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {/* Delta comparison */}
              {data.abComparison.length === 2 && data.abComparison[0].sessions > 0 && data.abComparison[1].sessions > 0 && (() => {
                const [a, b] = data.abComparison;
                const deltaConv = Math.round((b.conversionRate - a.conversionRate) * 10) / 10;
                const deltaCheckout = Math.round((b.checkoutOpenRate - a.checkoutOpenRate) * 10) / 10;
                const winner = deltaConv > 0 ? "LP B" : deltaConv < 0 ? "LP A" : null;
                return (
                  <div className="rounded-xl bg-[#111827] border border-slate-700/40 p-4">
                    <p className="text-xs font-semibold text-white mb-3">Resultado do Teste</p>
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div>
                        <p className={cn("text-lg font-bold", deltaConv > 0 ? "text-green-400" : deltaConv < 0 ? "text-red-400" : "text-white")}>
                          {deltaConv > 0 ? "+" : ""}{deltaConv}pp
                        </p>
                        <p className="text-[10px] text-[#8A8F98]">Δ Conversão (B-A)</p>
                      </div>
                      <div>
                        <p className={cn("text-lg font-bold", deltaCheckout > 0 ? "text-green-400" : deltaCheckout < 0 ? "text-red-400" : "text-white")}>
                          {deltaCheckout > 0 ? "+" : ""}{deltaCheckout}pp
                        </p>
                        <p className="text-[10px] text-[#8A8F98]">Δ Checkout Open (B-A)</p>
                      </div>
                      <div>
                        {winner ? (
                          <>
                            <p className="text-lg font-bold text-yellow-400">{winner}</p>
                            <p className="text-[10px] text-[#8A8F98]">Vencedor atual</p>
                          </>
                        ) : (
                          <>
                            <p className="text-lg font-bold text-[#8A8F98]">Empate</p>
                            <p className="text-[10px] text-[#8A8F98]">Sem diferença</p>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </SectionCard>
          )}

          {/* ── A/B Variants ── */}
          {data.variants.length > 0 && (
            <SectionCard title="Testes A/B e Variantes">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-700/40">
                      <th className="text-left text-[#8A8F98] pb-2 pr-4">Experimento</th>
                      <th className="text-left text-[#8A8F98] pb-2 pr-4">Variante</th>
                      <th className="text-right text-[#8A8F98] pb-2 pr-4">Sessões</th>
                      <th className="text-right text-[#8A8F98] pb-2 pr-4">Conversões</th>
                      <th className="text-right text-[#8A8F98] pb-2">Taxa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/20">
                    {data.variants.map((v) => (
                      <tr key={v.key}>
                        <td className="py-2 pr-4 font-mono text-[#8A8F98]">{v.experiment}</td>
                        <td className="py-2 pr-4">
                          <span className="px-2 py-0.5 bg-primary-500/10 text-primary-400 rounded-full">{v.variant}</span>
                        </td>
                        <td className="py-2 pr-4 text-right">{v.sessions}</td>
                        <td className="py-2 pr-4 text-right">{v.conversions}</td>
                        <td className="py-2 text-right">
                          <span className={cn("font-semibold", v.convRate > 3 ? "text-green-400" : "text-white")}>{v.convRate}%</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

        </div>
      )}
    </div>
  );
}
