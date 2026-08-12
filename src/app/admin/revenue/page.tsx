"use client";

import { memo, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCachedFetch, mutate } from "@/hooks/use-cached-fetch";
import {
  TrendingUp, DollarSign, Users, ChevronDown, RefreshCw,
  Trash2, Plus, Settings, BarChart3, ArrowUpRight, ArrowDownRight,
  CreditCard, Percent, ShoppingBag, Target, Clock, TrendingDown, AlertCircle,
  Info, FlaskConical, ArrowRight, Zap, Link2, Calendar as CalendarIcon, X as XIcon,
} from "lucide-react";
import { DayPicker, type DateRange } from "react-day-picker";
import { ptBR } from "date-fns/locale";
import "react-day-picker/style.css";
import { cn } from "@/lib/utils";

const fmtISO = (d: Date | undefined) =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "";
const fmtBR = (iso: string) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
};
const parseISO = (iso: string): Date | undefined => {
  if (!iso) return undefined;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

function DateRangePopover({
  since,
  until,
  onApply,
}: {
  since: string;
  until: string;
  onApply: (since: string, until: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const range: DateRange | undefined = since
    ? { from: parseISO(since), to: until ? parseISO(until) : undefined }
    : undefined;

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const label = since
    ? until
      ? `${fmtBR(since)} → ${fmtBR(until)}`
      : `desde ${fmtBR(since)}`
    : "Selecionar período";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1.5 bg-[#0F172A] border border-slate-700/60 hover:border-primary-500/60 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
      >
        <CalendarIcon size={12} className="text-primary-400" />
        {label}
        {since && (
          <XIcon
            size={12}
            className="text-[#8A8F98] hover:text-white ml-1"
            onClick={(e) => {
              e.stopPropagation();
              onApply("", "");
              setOpen(false);
            }}
          />
        )}
      </button>
      {open && (
        <div className="absolute top-full mt-2 right-0 z-[60] bg-[#0F172A] border border-slate-700/60 rounded-xl p-4 shadow-2xl rdp-dark">
          <DayPicker
            mode="range"
            selected={range}
            onSelect={(r) => {
              const newSince = fmtISO(r?.from);
              const newUntil = fmtISO(r?.to);
              onApply(newSince, newUntil);
              if (r?.from && r?.to) setOpen(false);
            }}
            locale={ptBR}
            numberOfMonths={2}
            disabled={{ after: new Date() }}
            weekStartsOn={0}
          />
          <style jsx global>{`
            .rdp-dark {
              --rdp-accent-color: #8B5CF6;
              --rdp-accent-background-color: rgba(139, 92, 246, 0.2);
              --rdp-day_button-border-radius: 8px;
              --rdp-selected-border: 2px solid #8B5CF6;
              --rdp-day-height: 36px;
              --rdp-day-width: 36px;
            }
            .rdp-dark .rdp-root {
              color: #E5E7EB;
              --rdp-background-color: #0F172A;
            }
            .rdp-dark .rdp-day_button:hover:not([disabled]) {
              background: rgba(139, 92, 246, 0.15);
            }
            .rdp-dark .rdp-chevron {
              fill: #8A8F98;
            }
            .rdp-dark .rdp-day:has(.rdp-day_button:hover) {
              color: white;
            }
            .rdp-dark .rdp-disabled {
              opacity: 0.3;
            }
            .rdp-dark .rdp-weekday {
              color: #8A8F98;
              font-size: 11px;
              text-transform: uppercase;
            }
            .rdp-dark .rdp-caption_label {
              color: #E5E7EB;
              font-weight: 600;
              text-transform: capitalize;
            }
            .rdp-dark .rdp-today:not(.rdp-selected) {
              color: #00E5FF;
              font-weight: 700;
            }
            .rdp-dark .rdp-range_middle {
              background: rgba(139, 92, 246, 0.15);
            }
          `}</style>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
interface DailyRow { date: string; gross: number; net: number; fees: number; count: number; adSpend: number; newSubs: number; newTrials: number; converted: number; }
interface AdSpendRow { id: string; date: string; platform: string; amountBrl: number; notes?: string; }
interface RecurringCostRow { id: string; description: string; category: string; costCents: number; notes?: string | null; }
interface LtvScenario {
  key: string; label: string; churnPct: number;
  ltv: number | null; avgMonths: number; ltvCac: number | null;
  cacIdeal: number | null; paybackIdeal: number | null;
}
interface RealChurnData {
  totalPaid: number;
  churned: number;
  refunded: number;
  canceledRenewal: number;
  disputes: number;
  rate: number;
  avgLifetimeMonths: number | null;
}
interface CacHistoryPoint { date: string; cumAds: number; cumSubs: number; cac: number | null; }
interface CacData {
  newSubsInPeriod: number;
  allTimePaid: number;
  allTimeAdSpendBrl: number;
  cacPeriod: number | null;
  cacAllTime: number | null;
  paybackPeriod: number | null;
  paybackAllTime: number | null;
  churnRate: number;
  realChurn: RealChurnData;
  ltv: number | null;
  ltvChurnUsed: number;
  ltvCacRatio: number | null;
  cacIdeal: number | null;
  paybackIdeal: number | null;
  ltvScenarios: LtvScenario[];
  history: CacHistoryPoint[];
  last30Days: {
    newPayers: number;
    adSpendBrl: number;
    cac: number | null;
    payback: number | null;
  };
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

interface MonthlyChurnRow {
  month: string;          // YYYY-MM
  refunds: number;
  refundAmount: number;
  disputes: number;
  disputeAmount: number;
  canceledRenewal: number;
  churnedPaid: number;
}

interface BillingCycleRow {
  months: number;   // 1..12, ou 13 = 12+ (agrupa 13+)
  users: number;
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
  monthlyChurn: MonthlyChurnRow[];
  billingCycles: BillingCycleRow[];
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

const KpiCard = memo(function KpiCard({ label, value, sub, icon, color = "text-primary-400", positive, tooltip }: {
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
});

const SectionCard = memo(function SectionCard({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
});

// Gráfico de barras CSS
const RevenueChart = memo(function RevenueChart({ data }: { data: DailyRow[] }) {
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
});

// Gráfico de evolução do CAC (série all-time cumulativa — independente do filtro de período)
const CacEvolutionChart = memo(function CacEvolutionChart({
  history,
  cacIdeal,
}: {
  history: CacHistoryPoint[];
  cacIdeal: number | null;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const points = history.filter(p => p.cac != null) as { date: string; cumAds: number; cumSubs: number; cac: number }[];

  if (points.length < 2) {
    return (
      <p className="text-xs text-[#8A8F98] text-center py-8">
        Dados insuficientes — é preciso ao menos 2 dias com ads e pagantes acumulados para plotar a evolução histórica.
      </p>
    );
  }

  const W = 720, H = 220, PL = 58, PR = 18, PT = 20, PB = 32;
  const cW = W - PL - PR;
  const cH = H - PT - PB;

  // CAC móvel dos últimos 14 dias por ponto: (Δ ad spend) ÷ (Δ pagantes) na janela de 14 dias.
  // Usa as séries cumulativas: pega o ponto atual e o de 14 dias atrás, faz a diferença.
  const WINDOW_DAYS = 14;
  const rolling: (number | null)[] = points.map((p, i) => {
    if (i < WINDOW_DAYS) return null;
    const prev = points[i - WINDOW_DAYS];
    const adsDiff = p.cumAds - prev.cumAds;
    const subsDiff = p.cumSubs - prev.cumSubs;
    return subsDiff > 0 ? adsDiff / subsDiff : null;
  });

  const cac14d = rolling[rolling.length - 1];
  // Janela anterior (15-28 dias atrás) para calcular tendência: rolling no ponto que está 14 dias antes do final.
  const prevIdx = points.length - 1 - WINDOW_DAYS;
  const cacPrev14d = prevIdx >= 0 ? rolling[prevIdx] : null;
  const trendPct = cac14d != null && cacPrev14d != null && cacPrev14d > 0
    ? ((cac14d - cacPrev14d) / cacPrev14d) * 100
    : null;

  const rollingValues = rolling.filter((v): v is number => v != null);
  const maxCac = Math.max(...points.map(p => p.cac), ...rollingValues, cacIdeal ?? 0) * 1.18;
  const toX = (i: number) => PL + (i / Math.max(points.length - 1, 1)) * cW;
  const toY = (v: number) => PT + cH - (v / maxCac) * cH;

  const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${toX(i)} ${toY(p.cac)}`).join(" ");
  const areaD = `${pathD} L ${toX(points.length - 1)} ${PT + cH} L ${toX(0)} ${PT + cH} Z`;

  // Path da linha móvel 14d, com quebras quando há valores nulos
  const rollingSegments: string[] = [];
  let segStarted = false;
  rolling.forEach((v, i) => {
    if (v == null) { segStarted = false; return; }
    rollingSegments.push(`${segStarted ? "L" : "M"} ${toX(i)} ${toY(v)}`);
    segStarted = true;
  });
  const rollingPathD = rollingSegments.join(" ");

  const yTicks = [0, maxCac * 0.25, maxCac * 0.5, maxCac * 0.75, maxCac];
  const xStep = Math.max(1, Math.ceil(points.length / 6));
  const xLabels = points.map((_, i) => i).filter(i => i % xStep === 0 || i === points.length - 1);

  const currentCac = points[points.length - 1].cac;
  const isAboveIdeal = cacIdeal != null && currentCac > cacIdeal;
  const lineColor = isAboveIdeal ? "#F87171" : "#8B5CF6";
  const rollingColor = "#22D3EE";

  const formatDate = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
  const Rcompact = (v: number) => `R$ ${Math.round(v).toLocaleString("pt-BR")}`;

  const hover = hoverIdx != null ? points[hoverIdx] : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * W;
    let closest = 0, closestDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const dist = Math.abs(toX(i) - mouseX);
      if (dist < closestDist) { closestDist = dist; closest = i; }
    }
    setHoverIdx(closest);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-[11px]">
        <span className="flex items-center gap-1.5 text-[#8A8F98]">
          <span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: lineColor }} />
          CAC acumulado
        </span>
        <span className="flex items-center gap-1.5 text-[#8A8F98]">
          <span className="w-3 border-t-2 border-dashed inline-block" style={{ borderColor: rollingColor }} />
          CAC móvel 14d
        </span>
        {cacIdeal != null && (
          <span className="flex items-center gap-1.5 text-[#8A8F98]">
            <span className="w-3 border-t border-dashed border-emerald-400 inline-block" />
            Meta: {R(cacIdeal)}
          </span>
        )}
        <span className="ml-auto flex items-center gap-3 text-[#8A8F98]">
          <span>Acumulado: <strong className="text-white">{R(currentCac)}</strong></span>
          {cac14d != null && (
            <span>14d: <strong style={{ color: rollingColor }}>{R(cac14d)}</strong></span>
          )}
          {trendPct != null && (
            <span
              className={cn(
                "flex items-center gap-0.5 font-semibold px-1.5 py-0.5 rounded-md",
                trendPct < 0 ? "text-green-400 bg-green-500/10" : trendPct > 0 ? "text-red-400 bg-red-500/10" : "text-slate-400 bg-slate-500/10"
              )}
              title="Variação do CAC dos últimos 14 dias vs janela anterior (15–28 dias atrás)"
            >
              {trendPct < 0 ? <ArrowDownRight size={12} /> : trendPct > 0 ? <ArrowUpRight size={12} /> : null}
              {trendPct >= 0 ? "+" : ""}{trendPct.toFixed(1)}%
            </span>
          )}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto cursor-crosshair"
        preserveAspectRatio="xMidYMid meet"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="cac-area-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={lineColor} stopOpacity="0.35" />
            <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
          </linearGradient>
        </defs>

        {yTicks.map((v, i) => {
          const y = toY(v);
          return (
            <g key={`yg-${i}`}>
              <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#1F2937" strokeWidth="0.8" />
              <text x={PL - 8} y={y + 4} fill="#4B5563" fontSize="10" fontFamily="system-ui" textAnchor="end">
                {Rcompact(v)}
              </text>
            </g>
          );
        })}

        {cacIdeal != null && cacIdeal <= maxCac && (
          <g>
            <line
              x1={PL} y1={toY(cacIdeal)} x2={W - PR} y2={toY(cacIdeal)}
              stroke="#10B981" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.85"
            />
            <text x={W - PR - 4} y={toY(cacIdeal) - 4} fill="#10B981" fontSize="10" fontFamily="system-ui" textAnchor="end" fontWeight="600">
              Meta {Rcompact(cacIdeal)}
            </text>
          </g>
        )}

        {xLabels.map(idx => (
          <text key={`xl-${idx}`} x={toX(idx)} y={H - 8} fill="#4B5563" fontSize="9" fontFamily="system-ui" textAnchor="middle">
            {formatDate(points[idx].date)}
          </text>
        ))}

        <path d={areaD} fill="url(#cac-area-grad)" />
        <path d={pathD} fill="none" stroke={lineColor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

        {rollingPathD && (
          <path
            d={rollingPathD}
            fill="none"
            stroke={rollingColor}
            strokeWidth="1.8"
            strokeDasharray="5 4"
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity="0.95"
          />
        )}

        <circle cx={toX(points.length - 1)} cy={toY(currentCac)} r="4" fill={lineColor} stroke="#0F172A" strokeWidth="2" />
        {cac14d != null && (
          <circle cx={toX(points.length - 1)} cy={toY(cac14d)} r="3.5" fill={rollingColor} stroke="#0F172A" strokeWidth="2" />
        )}

        {hover && hoverIdx != null && (() => {
          const x = toX(hoverIdx);
          const y = toY(hover.cac);
          const hoverRolling = rolling[hoverIdx];
          const tooltipW = 184;
          const tooltipH = hoverRolling != null ? 74 : 58;
          const tx = Math.min(Math.max(x - tooltipW / 2, PL), W - PR - tooltipW);
          const ty = Math.max(PT, y - tooltipH - 12);
          return (
            <g>
              <line x1={x} y1={PT} x2={x} y2={PT + cH} stroke="#64748B" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
              <circle cx={x} cy={y} r="4" fill={lineColor} stroke="#0F172A" strokeWidth="2" />
              {hoverRolling != null && (
                <circle cx={x} cy={toY(hoverRolling)} r="3.5" fill={rollingColor} stroke="#0F172A" strokeWidth="2" />
              )}
              <rect x={tx} y={ty} width={tooltipW} height={tooltipH} rx={6} fill="#111827" stroke="#334155" strokeWidth="1" />
              <text x={tx + 10} y={ty + 16} fill="#94A3B8" fontSize="9" fontFamily="system-ui">{formatDate(hover.date)}</text>
              <text x={tx + 10} y={ty + 33} fill={lineColor} fontSize="12" fontFamily="system-ui" fontWeight="700">Acum. {R(hover.cac)}</text>
              {hoverRolling != null && (
                <text x={tx + 10} y={ty + 48} fill={rollingColor} fontSize="11" fontFamily="system-ui" fontWeight="600">14d {R(hoverRolling)}</text>
              )}
              <text x={tx + 10} y={ty + tooltipH - 10} fill="#64748B" fontSize="9" fontFamily="system-ui">
                {hover.cumSubs} pag. · {Rcompact(hover.cumAds)} ads
              </text>
            </g>
          );
        })()}
      </svg>
    </div>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
type Preset = "today" | "yesterday" | "7d" | "30d" | "60d" | "90d" | "start" | "max";

// Início oficial do período de operação (primeiro dia do tracking de receita)
const PERIOD_START_DATE = "2026-03-13";

const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: "Hoje" },
  { key: "yesterday", label: "Ontem" },
  { key: "7d", label: "7 dias" },
  { key: "30d", label: "30 dias" },
  { key: "60d", label: "60 dias" },
  { key: "90d", label: "90 dias" },
  { key: "start", label: "Desde início" },
  { key: "max", label: "Máx" },
];

function presetToParams(preset: Preset): string {
  if (preset === "max") return "max=true";
  if (preset === "start") return `since=${PERIOD_START_DATE}`;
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

// ─────────────────────────────────────────────────────────────────────────────
// Segmentos por idioma (/api/admin/revenue/segments)
// ─────────────────────────────────────────────────────────────────────────────
type SLocale = "pt" | "en" | "es";

interface LocaleRev {
  locale: SLocale;
  totalActive: number; totalTrialing: number; planCounts: Record<string, number>;
  mrr: number; arr: number; arpu: number;
  grossRevenue: number; stripeFees: number; refundAmount: number; netRevenue: number;
  newPayersInPeriod: number; adSpendBrl: number; adSpendWithTax: number; metaConversionValueBrl: number;
  cac: number | null; payback: number | null; roas: number | null; roasMeta: number | null;
  trialStarted: number; trialConverted: number; trialConversionRate: number | null;
  daily: Array<{ date: string; gross: number; adSpend: number; newPayers: number }>;
}

interface SegData {
  period: { since: string; until: string | null; days: number; isMax: boolean };
  accountsSelected: string[];
  accounts: Array<{ id: string; label: string }>;
  byLocale: Record<SLocale, LocaleRev>;
  unclassified: { spendBrl: number };
  spendByAccount: Array<{ accountId: string; label: string; spendBrl: number }>;
  segmentedSpendTotal: number;
}

const LOCALE_META: Record<SLocale, { flag: string; label: string }> = {
  pt: { flag: "🇧🇷", label: "Português" },
  en: { flag: "🇺🇸", label: "English" },
  es: { flag: "🇪🇸", label: "Español" },
};

function LocalePanel({ rev, unclassifiedSpend, spendByAccount }: {
  rev: LocaleRev;
  unclassifiedSpend: number;
  spendByAccount: Array<{ accountId: string; label: string; spendBrl: number }>;
}) {
  const empty = rev.totalActive === 0 && rev.grossRevenue === 0 && rev.adSpendBrl === 0;
  return (
    <div className="space-y-6">
      {empty && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 flex items-start gap-3">
          <Info size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-[#8A8F98] leading-relaxed">
            Sem dados neste idioma no período. As campanhas internacionais são recentes — este painel
            se preenche conforme gasto e conversões acontecem.
          </p>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <KpiCard label="Assinantes ativos" value={String(rev.totalActive)} icon={<Users size={18} />} color="text-cyan-400"
          tooltip="Usuários pagantes ativos cujo idioma de origem (LP) é este." />
        <KpiCard label="MRR" value={R(rev.mrr)} sub="receita mensal recorrente" icon={<TrendingUp size={18} />} color="text-green-400" />
        <KpiCard label="Receita bruta" value={R(rev.grossRevenue)} sub="no período" icon={<DollarSign size={18} />} color="text-green-400" />
        <KpiCard label="Receita líquida" value={R(rev.netRevenue)} sub="− taxas − reembolsos" icon={<DollarSign size={18} />} color="text-emerald-400" />
        <KpiCard label="Gasto em ads" value={R(rev.adSpendWithTax)} sub="c/ imposto Meta 13%" icon={<ShoppingBag size={18} />} color="text-blue-400"
          tooltip="Gasto das campanhas atribuídas a este idioma (por prefixo/conta), no período e contas selecionadas." />
        <KpiCard label="Novos pagantes" value={String(rev.newPayersInPeriod)} sub="1ª compra no período" icon={<Plus size={18} />} color="text-violet-400" />
        <KpiCard label="CAC" value={rev.cac != null ? R(rev.cac) : "—"} sub="custo por aquisição" icon={<Target size={18} />} color="text-orange-400"
          tooltip="Gasto (c/ imposto) ÷ novos pagantes deste idioma no período." />
        <KpiCard label="ROAS" value={rev.roas != null ? `${rev.roas}x` : "—"} sub="receita líq. ÷ gasto" icon={<Percent size={18} />} color="text-green-400"
          positive={rev.roas != null && rev.roas >= 1} />
        <KpiCard label="ROAS Meta" value={rev.roasMeta != null ? `${rev.roasMeta}x` : "—"} sub="conversão Meta ÷ gasto" icon={<BarChart3 size={18} />} color="text-sky-400"
          tooltip="ROAS pela atribuição da própria Meta (valor de conversão do pixel ÷ gasto)." />
        <KpiCard label="Payback" value={rev.payback != null ? `${rev.payback}m` : "—"} sub="meses p/ recuperar CAC" icon={<Clock size={18} />} color="text-yellow-400" />
        <KpiCard label="Trials ativos" value={String(rev.totalTrialing)} icon={<FlaskConical size={18} />} color="text-fuchsia-400" />
        <KpiCard label="Conversão trial" value={rev.trialConversionRate != null ? `${rev.trialConversionRate}%` : "—"}
          sub={`${rev.trialConverted}/${rev.trialStarted} no período`} icon={<Percent size={18} />} color="text-pink-400" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Planos */}
        <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
          <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide mb-3">Assinantes por plano</p>
          {Object.keys(rev.planCounts).length === 0 ? (
            <p className="text-xs text-[#8A8F98]">Nenhum ativo.</p>
          ) : (
            <div className="space-y-2">
              {Object.entries(rev.planCounts).sort((a, b) => b[1] - a[1]).map(([plan, count]) => (
                <div key={plan} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <span className={cn("w-2 h-2 rounded-full", PLAN_COLOR[plan] || "bg-slate-500")} />
                    {PLAN_LABEL[plan] || plan}
                  </span>
                  <span className="font-semibold">{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Gasto por conta */}
        <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
          <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide mb-3">Gasto por conta <span className="normal-case text-[10px] text-slate-500">(todos os idiomas, período)</span></p>
          {spendByAccount.length === 0 ? (
            <p className="text-xs text-[#8A8F98]">Sem gasto no período.</p>
          ) : (
            <div className="space-y-2">
              {spendByAccount.sort((a, b) => b.spendBrl - a.spendBrl).map((a) => (
                <div key={a.accountId} className="flex items-center justify-between text-sm">
                  <span className="text-[#8A8F98] truncate mr-2">{a.label}</span>
                  <span className="font-semibold">{R(a.spendBrl)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Financeiro detalhe */}
        <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
          <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide mb-3">Detalhe do período</p>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-[#8A8F98]">Taxas Stripe</span><span>{R(rev.stripeFees)}</span></div>
            <div className="flex justify-between"><span className="text-[#8A8F98]">Reembolsos</span><span className="text-red-400">−{R(rev.refundAmount)}</span></div>
            <div className="flex justify-between"><span className="text-[#8A8F98]">ARR</span><span>{R(rev.arr)}</span></div>
            <div className="flex justify-between"><span className="text-[#8A8F98]">ARPU</span><span>{R(rev.arpu)}</span></div>
            <div className="flex justify-between"><span className="text-[#8A8F98]">Conversão Meta (valor)</span><span>{R(rev.metaConversionValueBrl)}</span></div>
          </div>
        </div>
      </div>

      {unclassifiedSpend > 0 && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4 flex items-start gap-3">
          <AlertCircle size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-[#8A8F98] leading-relaxed">
            <strong className="text-amber-300">{R(unclassifiedSpend)}</strong> de gasto em campanhas <strong>não classificadas</strong> por
            idioma no período (não entram em nenhuma aba de idioma). Renomeie a campanha com um prefixo
            <code className="mx-1 px-1 rounded bg-slate-800">EN/ES/PT</code> ou classifique manualmente para incluí-la.
          </p>
        </div>
      )}
    </div>
  );
}

export default function RevenuePage() {
  const router = useRouter();
  const [preset, setPreset] = useState<Preset>("start");
  const [saving, setSaving] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [customSince, setCustomSince] = useState("");
  const [customUntil, setCustomUntil] = useState("");
  const [appliedParams, setAppliedParams] = useState<string>(() => presetToParams("start"));

  // Abas por idioma + filtro por conta de anúncio.
  const [view, setView] = useState<"geral" | SLocale>("geral");
  const [accountFilter, setAccountFilter] = useState<string[]>([]); // ids; [] = todas

  // Segmentos: busca só quando precisa (aba de idioma OU filtro de conta ativo),
  // para não onerar o Stripe no Geral padrão. Endpoint tem cache próprio.
  const needSeg = view !== "geral" || accountFilter.length > 0;
  const segParams = accountFilter.length > 0 ? `${appliedParams}&accounts=${accountFilter.join(",")}` : appliedParams;
  const segUrl = needSeg ? `/api/admin/revenue/segments?${segParams}` : null;
  const { data: segData, isLoading: segLoading } = useCachedFetch<SegData>(segUrl, { keepPreviousData: true });

  // SWR: cache compartilhado entre navegações; mostra dados anteriores instantaneamente
  // enquanto revalida em background. Combinado com SWR backend → quase instantâneo.
  // `keepPreviousData` evita pisca de UI ao trocar período/filtro.
  const apiUrl = `/api/admin/revenue?${appliedParams}`;
  const { data, refresh, isLoading } = useCachedFetch<Data>(apiUrl, { keepPreviousData: true });
  const loading = isLoading;

  // Quando preset muda (e não está em custom), aplica novo filtro
  useEffect(() => {
    if (!showCustom) setAppliedParams(presetToParams(preset));
  }, [preset, showCustom]);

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

  const load = useCallback(() => {
    if (showCustom && customSince) {
      let p = `since=${customSince}`;
      if (customUntil) p += `&until=${customUntil}`;
      setAppliedParams(p);
    } else {
      setAppliedParams(presetToParams(preset));
    }
    refresh();
  }, [preset, showCustom, customSince, customUntil, refresh]);

  useEffect(() => {
    if (data?.taxRate != null) setTaxRate(String(data.taxRate || ""));
  }, [data?.taxRate]);

  // Helper: roda mutação otimista no cache do SWR (UI atualiza no ato), faz o
  // POST/DELETE em background e revalida quando volta. Não trava a UI.
  const optimisticMutate = useCallback(async (
    updater: (cur: Data) => Data,
    request: () => Promise<Response>,
  ) => {
    await mutate<Data>(apiUrl, (cur) => (cur ? updater(cur) : cur), { revalidate: false });
    try {
      await request();
    } finally {
      mutate(apiUrl); // revalida em background — sem aguardar
    }
  }, [apiUrl]);

  const saveSettings = async () => {
    setSaving(true);
    const newTaxRate = parseFloat(taxRate || "0");
    await optimisticMutate(
      (cur) => {
        const taxAmount = cur.netRevenue * (newTaxRate / 100);
        const oldTaxAmount = cur.taxAmount;
        const netProfit = cur.netProfit - (taxAmount - oldTaxAmount);
        return {
          ...cur,
          taxRate: newTaxRate,
          taxAmount: Math.round(taxAmount * 100) / 100,
          netProfit: Math.round(netProfit * 100) / 100,
          margin: cur.netRevenue > 0 ? Math.round((netProfit / cur.netRevenue) * 1000) / 10 : 0,
        };
      },
      () => fetch("/api/admin/revenue/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tax_rate: taxRate }),
      }),
    );
    setSaving(false);
  };

  const addAdSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adAmount || !adDate) return;
    setAdLoading(true);
    const amount = parseFloat(adAmount);
    const platform = adPlatform;
    const date = adDate;
    const notesSnapshot = adNotes;
    setAdAmount(""); setAdNotes("");

    await optimisticMutate(
      (cur) => {
        const existing = cur.adSpends.find(a => a.date === date && a.platform === platform);
        const oldSpend = existing?.amountBrl ?? 0;
        const newAdSpends = existing
          ? cur.adSpends.map(a => a.id === existing.id ? { ...a, amountBrl: amount, notes: notesSnapshot || a.notes } : a)
          : [{ id: `temp-${Date.now()}`, date, platform, amountBrl: amount, notes: notesSnapshot }, ...cur.adSpends];
        const newAdSpendPeriod = cur.adSpendPeriod - oldSpend + amount;
        const newMetaTax = newAdSpendPeriod * 0.13;
        const newAdSpendWithTax = newAdSpendPeriod + newMetaTax;
        const newNetProfit = cur.netProfit - ((newAdSpendWithTax) - cur.adSpendWithTax);
        const newDaily = cur.daily.map(d =>
          d.date === date ? { ...d, adSpend: Math.max(0, d.adSpend - oldSpend + amount) } : d
        );
        return {
          ...cur,
          adSpends: newAdSpends,
          adSpendPeriod: Math.round(newAdSpendPeriod * 100) / 100,
          metaTaxAmount: Math.round(newMetaTax * 100) / 100,
          adSpendWithTax: Math.round(newAdSpendWithTax * 100) / 100,
          netProfit: Math.round(newNetProfit * 100) / 100,
          margin: cur.netRevenue > 0 ? Math.round((newNetProfit / cur.netRevenue) * 1000) / 10 : 0,
          daily: newDaily,
        };
      },
      () => fetch("/api/admin/revenue/ad-spend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, platform, amountBrl: amount, notes: notesSnapshot }),
      }),
    );
    setAdLoading(false);
  };

  const deleteAdSpend = async (id: string) => {
    await optimisticMutate(
      (cur) => {
        const target = cur.adSpends.find(a => a.id === id);
        if (!target) return cur;
        const newAdSpendPeriod = cur.adSpendPeriod - target.amountBrl;
        const newMetaTax = newAdSpendPeriod * 0.13;
        const newAdSpendWithTax = newAdSpendPeriod + newMetaTax;
        const newNetProfit = cur.netProfit - (newAdSpendWithTax - cur.adSpendWithTax);
        const newDaily = cur.daily.map(d =>
          d.date === target.date ? { ...d, adSpend: Math.max(0, d.adSpend - target.amountBrl) } : d
        );
        return {
          ...cur,
          adSpends: cur.adSpends.filter(a => a.id !== id),
          adSpendPeriod: Math.round(newAdSpendPeriod * 100) / 100,
          metaTaxAmount: Math.round(newMetaTax * 100) / 100,
          adSpendWithTax: Math.round(newAdSpendWithTax * 100) / 100,
          netProfit: Math.round(newNetProfit * 100) / 100,
          margin: cur.netRevenue > 0 ? Math.round((newNetProfit / cur.netRevenue) * 1000) / 10 : 0,
          daily: newDaily,
        };
      },
      () => fetch("/api/admin/revenue/ad-spend", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      }),
    );
  };

  const recurringCostDelta = (cur: Data, deltaMonthly: number) => {
    const newOtherCostsMonthly = cur.otherCostsMonthly + deltaMonthly;
    const days = cur.period?.days ?? 30;
    const newOtherCostsPeriod = Math.round(newOtherCostsMonthly * (days / 30) * 100) / 100;
    const newNetProfit = cur.netProfit - (newOtherCostsPeriod - cur.otherCostsPeriod);
    return {
      otherCostsMonthly: newOtherCostsMonthly,
      otherCostsPeriod: newOtherCostsPeriod,
      netProfit: Math.round(newNetProfit * 100) / 100,
      margin: cur.netRevenue > 0 ? Math.round((newNetProfit / cur.netRevenue) * 1000) / 10 : 0,
    };
  };

  const addRecurringCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rcDesc || !rcAmount) return;
    setRcLoading(true);
    const desc = rcDesc, category = rcCategory, amount = parseFloat(rcAmount), notes = rcNotes;
    setRcDesc(""); setRcAmount(""); setRcNotes("");

    await optimisticMutate(
      (cur) => ({
        ...cur,
        recurringCosts: [...cur.recurringCosts, { id: `temp-${Date.now()}`, description: desc, category, costCents: Math.round(amount * 100), notes: notes || null }],
        ...recurringCostDelta(cur, amount),
      }),
      () => fetch("/api/admin/costs/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: desc, category,
          costCents: Math.round(amount * 100),
          date: new Date().toISOString().slice(0, 10),
          recurring: true, notes: notes || null,
        }),
      }),
    );
    setRcLoading(false);
  };

  const deleteRecurringCost = async (id: string) => {
    await optimisticMutate(
      (cur) => {
        const target = cur.recurringCosts.find(c => c.id === id);
        if (!target) return cur;
        return {
          ...cur,
          recurringCosts: cur.recurringCosts.filter(c => c.id !== id),
          ...recurringCostDelta(cur, -target.costCents / 100),
        };
      },
      () => fetch(`/api/admin/costs/manual?id=${id}`, { method: "DELETE" }),
    );
  };

  const startEdit = (c: RecurringCostRow) => {
    setEditingId(c.id);
    setEditDesc(c.description);
    setEditCategory(c.category);
    setEditAmount(String(c.costCents / 100));
  };

  const saveEdit = async (id: string) => {
    const newAmount = parseFloat(editAmount);
    const desc = editDesc, category = editCategory;
    setEditingId(null);
    await optimisticMutate(
      (cur) => {
        const target = cur.recurringCosts.find(c => c.id === id);
        if (!target) return cur;
        const oldAmount = target.costCents / 100;
        return {
          ...cur,
          recurringCosts: cur.recurringCosts.map(c =>
            c.id === id ? { ...c, description: desc, category, costCents: Math.round(newAmount * 100) } : c
          ),
          ...recurringCostDelta(cur, newAmount - oldAmount),
        };
      },
      () => fetch("/api/admin/costs/manual", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, description: desc, category, costCents: Math.round(newAmount * 100) }),
      }),
    );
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

  // Memoiza arrays derivados pesados (evita recomputo em cada render).
  const dailyMarketingRows = useMemo(
    () => data
      ? [...data.daily].reverse().filter(d => d.adSpend > 0 || d.newSubs > 0 || d.newTrials > 0 || d.converted > 0)
      : [],
    [data?.daily],
  );

  const dailyTotals = useMemo(() => {
    if (!data) return { newSubs: 0, newTrials: 0, converted: 0 };
    return data.daily.reduce(
      (acc, d) => ({
        newSubs: acc.newSubs + d.newSubs,
        newTrials: acc.newTrials + d.newTrials,
        converted: acc.converted + d.converted,
      }),
      { newSubs: 0, newTrials: 0, converted: 0 },
    );
  }, [data?.daily]);

  const subscriptionBreakdownSorted = useMemo(() => {
    if (!data) return [];
    return data.subscriptionBreakdown?.length > 0
      ? [...data.subscriptionBreakdown].sort((a, b) => b.monthlyEquiv - a.monthlyEquiv)
      : (["annual", "quarterly", "monthly"] as const).map(p => ({
          plan: p, monthlyEquiv: { annual: 19.9, quarterly: 24.9, monthly: 29.9 }[p],
          unitAmount: 0, count: data.planCounts[p] || 0, isLegacy: false,
        }));
  }, [data?.subscriptionBreakdown, data?.planCounts]);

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
                <DateRangePopover
                  since={customSince}
                  until={customUntil}
                  onApply={(s, u) => {
                    setCustomSince(s);
                    setCustomUntil(u);
                  }}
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
        {/* Abas por idioma + filtro por conta de anúncio */}
        <div className="max-w-7xl mx-auto mt-3 flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1 bg-[#0F172A] border border-slate-700/60 rounded-lg p-0.5">
            {([["geral", "Geral", ""], ["pt", "PT", "🇧🇷"], ["en", "EN", "🇺🇸"], ["es", "ES", "🇪🇸"]] as const).map(([key, label, flag]) => (
              <button
                key={key}
                onClick={() => setView(key)}
                className={cn(
                  "text-xs font-medium px-3 py-1 rounded-md transition-colors",
                  view === key ? "bg-primary-600 text-white" : "text-[#8A8F98] hover:text-white",
                )}
              >
                {flag ? `${flag} ` : ""}{label}
              </button>
            ))}
          </div>
          {view !== "geral" && segData?.accounts && segData.accounts.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] uppercase tracking-wide text-[#8A8F98]">Contas (gasto):</span>
              <button
                onClick={() => setAccountFilter([])}
                className={cn(
                  "text-xs px-2.5 py-1 rounded-md border transition-colors",
                  accountFilter.length === 0 ? "bg-primary-600/20 border-primary-500 text-white" : "border-slate-700/60 text-[#8A8F98] hover:text-white",
                )}
              >
                Todas
              </button>
              {segData.accounts.map((a) => {
                const on = accountFilter.includes(a.id);
                return (
                  <button
                    key={a.id}
                    onClick={() => setAccountFilter((cur) => (on ? cur.filter((x) => x !== a.id) : [...cur, a.id]))}
                    className={cn(
                      "text-xs px-2.5 py-1 rounded-md border transition-colors",
                      on ? "bg-primary-600/20 border-primary-500 text-white" : "border-slate-700/60 text-[#8A8F98] hover:text-white",
                    )}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {view === "geral" && loading && !data && (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {view === "geral" && data && (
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
              value={String(dailyTotals.newSubs)}
              sub={`${data.totalTrialing ?? 0} em trial · ${data.totalCanceled} cancelaram`}
              icon={<Users size={18} />}
              color="text-primary-400"
              tooltip="Assinantes que efetivamente pagaram — trials gratuitos são contados separadamente e não entram aqui."
            />
            <KpiCard label="ARPU" value={R(data.arpu)} sub="receita por usuário/mês" icon={<DollarSign size={18} />} color="text-cyan-400" tooltip="Average Revenue Per User — MRR dividido pelo número de pagantes reais. Mede o valor médio de cada cliente por mês." />
            <KpiCard
              label={`Receita bruta (${periodLabel})`}
              value={R(data.grossRevenue)}
              sub={`Líquida ${R(data.netRevenue)} · após refunds e taxas`}
              icon={<CreditCard size={18} />}
              color="text-white"
              tooltip="Receita BRUTA = soma de todos os pagamentos sucedidos no Stripe no período (sem deduzir nada). A 'Líquida' embaixo é o que sobra após refunds e taxas Stripe — é a que você reporta como faturamento real."
            />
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
                    {dailyMarketingRows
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
                      <td className="pt-2 pr-3 text-right text-green-400 font-bold">{dailyTotals.newSubs}</td>
                      <td className="pt-2 pr-3 text-right text-amber-400 font-bold">{dailyTotals.newTrials}</td>
                      <td className="pt-2 pr-3 text-right text-cyan-400 font-bold">{dailyTotals.converted}</td>
                      <td className="pt-2 text-right">
                        {(() => {
                          const cacTotal = dailyTotals.newSubs > 0 && data.adSpendPeriod > 0 ? data.adSpendPeriod / dailyTotals.newSubs : null;
                          return cacTotal != null ? (
                            <span className={cn("font-bold", cacTotal <= 50 ? "text-green-400" : cacTotal <= 100 ? "text-yellow-400" : "text-red-400")}>{R(cacTotal)}</span>
                          ) : <span className="text-slate-700">—</span>;
                        })()}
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
                {subscriptionBreakdownSorted.map((row, i) => (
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
                { label: "Receita bruta", value: data.grossRevenue, color: "text-white", desc: "tudo que entrou no Stripe" },
                { label: "− Reembolsos", value: -data.refundAmount, color: "text-red-400", desc: `${data.refunds?.length ?? 0} transação(ões) estornadas` },
                { label: "− Taxas Stripe", value: -data.stripeFees, color: "text-orange-400", desc: "~3,4% + R$0,60 por transação" },
                { label: "= Receita líquida", value: data.netRevenue, color: "text-green-400", desc: "o que sobrou após refunds + taxas" },
                { label: "− Gastos com ads", value: -data.adSpendPeriod, color: "text-red-400", desc: "lançamentos manuais (sem imposto)" },
                { label: "− Imposto Meta (13%)", value: -data.metaTaxAmount, color: "text-red-300", desc: `13% sobre ${R(data.adSpendPeriod)} em ads` },
                { label: "= Ads + Imposto Meta", value: -data.adSpendWithTax, color: "text-red-500", desc: "custo real com anúncios" },
                { label: "− Custos com IA", value: -data.aiCostBrl, color: "text-yellow-400", desc: "OpenAI no período" },
                { label: "− Impostos sobre receita", value: -data.taxAmount, color: "text-pink-400", desc: `${data.taxRate}% sobre receita líquida` },
                { label: "− Outros custos fixos", value: -data.otherCostsPeriod, color: "text-slate-400", desc: `proporcional ao período (${data.period.days}d / 30d)` },
                { label: "= Lucro líquido", value: data.netProfit, color: data.netProfit >= 0 ? "text-emerald-400" : "text-red-400", desc: `margem ${data.margin}% sobre receita líquida` },
              ].map(({ label, value, color, desc }) => (
                <div key={label} className="bg-[#111827] rounded-xl p-4">
                  <p className="text-[10px] text-[#8A8F98] mb-1">{label}</p>
                  <p className={cn("text-lg font-bold", color)}>{R(value)}</p>
                  <p className="text-[9px] text-[#8A8F98] mt-0.5">{desc}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          {/* ── Saídas & Churn (histórico mensal) ── */}
          {data.monthlyChurn && data.monthlyChurn.length > 0 && (() => {
            // Totais all-time agregados a partir da série mensal
            const totals = data.monthlyChurn.reduce(
              (acc, m) => ({
                refunds: acc.refunds + m.refunds,
                refundAmount: acc.refundAmount + m.refundAmount,
                disputes: acc.disputes + m.disputes,
                disputeAmount: acc.disputeAmount + m.disputeAmount,
                canceledRenewal: acc.canceledRenewal + m.canceledRenewal,
                churnedPaid: acc.churnedPaid + m.churnedPaid,
              }),
              { refunds: 0, refundAmount: 0, disputes: 0, disputeAmount: 0, canceledRenewal: 0, churnedPaid: 0 },
            );
            // Para o gráfico de barras: maior count entre refunds+disputes+cancelaram em qualquer mês
            const maxBar = Math.max(
              1,
              ...data.monthlyChurn.map(m => m.refunds + m.disputes + m.canceledRenewal),
            );
            const monthLabel = (m: string) => {
              const [y, mm] = m.split("-");
              const d = new Date(Number(y), Number(mm) - 1, 1);
              return d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", "");
            };
            const sortedDesc = [...data.monthlyChurn].reverse();
            return (
              <div className="space-y-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <TrendingDown size={16} className="text-red-400" />
                  Saídas & Churn (histórico mensal)
                  <Tooltip text="Quem saiu da base e quanto isso custou — agregado por mês desde sempre. Inclui reembolsos, chargebacks (disputes não vencidas) e cancelamentos de renovação." />
                </h2>

                {/* KPIs agregados */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-4">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Reembolsos</p>
                    <p className="text-xl font-bold text-red-400">{totals.refunds}</p>
                    <p className="text-[11px] text-red-400/70 mt-1">-{R(totals.refundAmount)}</p>
                  </div>
                  <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-4">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Chargebacks</p>
                    <p className="text-xl font-bold text-orange-400">{totals.disputes}</p>
                    <p className="text-[11px] text-orange-400/70 mt-1">-{R(totals.disputeAmount)}</p>
                  </div>
                  <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-4">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Cancelaram renovação</p>
                    <p className="text-xl font-bold text-yellow-400">{totals.canceledRenewal}</p>
                    <p className="text-[11px] text-[#8A8F98] mt-1">não renovam no próximo ciclo</p>
                  </div>
                  <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-4">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Pagantes que saíram</p>
                    <p className="text-xl font-bold text-rose-400">{totals.churnedPaid}</p>
                    <p className="text-[11px] text-[#8A8F98] mt-1">refund + chargeback no DB</p>
                  </div>
                </div>

                {/* Tabela mensal + barras visuais */}
                <SectionCard title="Por mês">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-[#8A8F98] border-b border-slate-700/40">
                          <th className="text-left pb-2 pr-3 font-medium">Mês</th>
                          <th className="text-left pb-2 pr-3 font-medium">Volume</th>
                          <th className="text-right pb-2 pr-3 font-medium">Refunds</th>
                          <th className="text-right pb-2 pr-3 font-medium">$ refund</th>
                          <th className="text-right pb-2 pr-3 font-medium">Chargebacks</th>
                          <th className="text-right pb-2 pr-3 font-medium">$ chargeback</th>
                          <th className="text-right pb-2 pr-3 font-medium">Não renova</th>
                          <th className="text-right pb-2 font-medium">Saíram</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/20">
                        {sortedDesc.map(m => {
                          const totalCount = m.refunds + m.disputes + m.canceledRenewal;
                          const refundsPct = (m.refunds / maxBar) * 100;
                          const disputesPct = (m.disputes / maxBar) * 100;
                          const cancelPct = (m.canceledRenewal / maxBar) * 100;
                          return (
                            <tr key={m.month} className="hover:bg-slate-700/10">
                              <td className="py-2 pr-3 text-[#8A8F98] capitalize">{monthLabel(m.month)}</td>
                              <td className="py-2 pr-3 w-40">
                                {totalCount > 0 ? (
                                  <div className="flex h-1.5 bg-slate-800/40 rounded-full overflow-hidden">
                                    <div className="bg-red-500/70" style={{ width: `${refundsPct}%` }} title={`${m.refunds} refunds`} />
                                    <div className="bg-orange-500/70" style={{ width: `${disputesPct}%` }} title={`${m.disputes} chargebacks`} />
                                    <div className="bg-yellow-500/70" style={{ width: `${cancelPct}%` }} title={`${m.canceledRenewal} não renovam`} />
                                  </div>
                                ) : (
                                  <span className="text-slate-700 text-[10px]">—</span>
                                )}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {m.refunds > 0 ? <span className="text-red-400 font-semibold">{m.refunds}</span> : <span className="text-slate-700">—</span>}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {m.refundAmount > 0 ? <span className="text-red-400/80">-{R(m.refundAmount)}</span> : <span className="text-slate-700">—</span>}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {m.disputes > 0 ? <span className="text-orange-400 font-semibold">{m.disputes}</span> : <span className="text-slate-700">—</span>}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {m.disputeAmount > 0 ? <span className="text-orange-400/80">-{R(m.disputeAmount)}</span> : <span className="text-slate-700">—</span>}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {m.canceledRenewal > 0 ? <span className="text-yellow-400 font-semibold">{m.canceledRenewal}</span> : <span className="text-slate-700">—</span>}
                              </td>
                              <td className="py-2 text-right">
                                {m.churnedPaid > 0 ? <span className="text-rose-400 font-semibold">{m.churnedPaid}</span> : <span className="text-slate-700">—</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="border-t border-slate-700/60">
                        <tr>
                          <td className="pt-2 pr-3 font-semibold text-white">Total</td>
                          <td />
                          <td className="pt-2 pr-3 text-right text-red-400 font-bold">{totals.refunds}</td>
                          <td className="pt-2 pr-3 text-right text-red-400 font-bold">-{R(totals.refundAmount)}</td>
                          <td className="pt-2 pr-3 text-right text-orange-400 font-bold">{totals.disputes}</td>
                          <td className="pt-2 pr-3 text-right text-orange-400 font-bold">-{R(totals.disputeAmount)}</td>
                          <td className="pt-2 pr-3 text-right text-yellow-400 font-bold">{totals.canceledRenewal}</td>
                          <td className="pt-2 text-right text-rose-400 font-bold">{totals.churnedPaid}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 mt-3 text-[10px] text-[#8A8F98]">
                    <span className="flex items-center gap-1.5"><span className="w-2.5 h-2 rounded-sm bg-red-500/70 inline-block" />Refunds</span>
                    <span className="flex items-center gap-1.5"><span className="w-2.5 h-2 rounded-sm bg-orange-500/70 inline-block" />Chargebacks</span>
                    <span className="flex items-center gap-1.5"><span className="w-2.5 h-2 rounded-sm bg-yellow-500/70 inline-block" />Cancelaram renovação</span>
                    <span className="ml-auto">Cancelaram renovação e Saíram usam <code>updatedAt</code> do usuário no DB como aproximação do mês do evento.</span>
                  </div>
                </SectionCard>
              </div>
            );
          })()}

          {/* ── Retenção por ciclos cobrados ── */}
          {data.billingCycles && data.billingCycles.length > 0 && (() => {
            const cycles = data.billingCycles;
            const totalUsers = cycles.reduce((a, r) => a + r.users, 0);
            const maxUsers = Math.max(...cycles.map(r => r.users), 1);
            const usersAtLeast = (n: number) => cycles.filter(r => r.months >= n).reduce((a, r) => a + r.users, 0);
            const pctAtLeast = (n: number) => totalUsers > 0 ? Math.round((usersAtLeast(n) / totalUsers) * 1000) / 10 : 0;
            const labelFor = (m: number) => m >= 13 ? "12+ meses" : `${m} ${m === 1 ? "mês" : "meses"}`;
            return (
              <SectionCard title="Retenção por ciclos cobrados">
                <div className="flex items-center gap-2 mb-4 text-[10px] text-[#8A8F98]">
                  <Tooltip text="Soma os meses pagos efetivamente por cada cliente (descontando refunds proporcionalmente). Trimestral = 3 meses por cobrança, anual = 12 meses. Permite ver quantos clientes 'sobreviveram' até cada marco." />
                  <span>Cada cobrança vale os meses do plano (mensal=1, trimestral=3, anual=12). Refunds descontam proporcionalmente.</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                  <div className="bg-[#111827] rounded-xl p-3">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Total pagantes</p>
                    <p className="text-xl font-bold text-white">{totalUsers}</p>
                  </div>
                  <div className="bg-[#111827] rounded-xl p-3">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">≥ 3 meses</p>
                    <p className="text-xl font-bold text-cyan-400">{usersAtLeast(3)} <span className="text-xs font-normal text-[#8A8F98]">({pctAtLeast(3)}%)</span></p>
                  </div>
                  <div className="bg-[#111827] rounded-xl p-3">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">≥ 6 meses</p>
                    <p className="text-xl font-bold text-violet-400">{usersAtLeast(6)} <span className="text-xs font-normal text-[#8A8F98]">({pctAtLeast(6)}%)</span></p>
                  </div>
                  <div className="bg-[#111827] rounded-xl p-3">
                    <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">≥ 12 meses</p>
                    <p className="text-xl font-bold text-green-400">{usersAtLeast(12)} <span className="text-xs font-normal text-[#8A8F98]">({pctAtLeast(12)}%)</span></p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {cycles.map(row => {
                    const pct = (row.users / maxUsers) * 100;
                    const sharePct = totalUsers > 0 ? Math.round((row.users / totalUsers) * 1000) / 10 : 0;
                    return (
                      <div key={row.months}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs text-[#8A8F98]">{labelFor(row.months)}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-[#8A8F98]">{sharePct}%</span>
                            <span className="text-xs font-bold text-white tabular-nums">{row.users}</span>
                          </div>
                        </div>
                        <Bar pct={pct} color="bg-primary-500" />
                      </div>
                    );
                  })}
                </div>
              </SectionCard>
            );
          })()}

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
                      { label: "Receita líquida (após refunds + taxas)", value: data.netRevenue, color: "text-white" },
                      { label: "− Gastos com ads", value: -data.adSpendPeriod, color: "text-red-400" },
                      { label: "− Imposto Meta (13%)", value: -data.metaTaxAmount, color: "text-red-300" },
                      { label: "− Custos IA (OpenAI)", value: -data.aiCostBrl, color: "text-yellow-400" },
                      { label: `− Impostos sobre receita (${data.taxRate}%)`, value: -data.taxAmount, color: "text-pink-400" },
                      { label: `− Custos fixos rateados (${data.period.days}d)`, value: -data.otherCostsPeriod, color: "text-slate-400" },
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
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {/* CAC últimos 30 dias — número mais útil pra decisões diárias */}
                <div className="bg-[#0F172A] border border-primary-500/40 bg-primary-500/5 rounded-2xl p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[11px] text-primary-300 font-medium uppercase tracking-wide">CAC 30 dias</p>
                      <Tooltip text="Recorte fixo dos últimos 30 dias — ad spend (com imposto Meta) ÷ novos clientes (1ª charge efetiva). Reflete a realidade atual da sua aquisição, sem o peso de meses antigos. Use este número para decisões de mídia." />
                    </div>
                    <Target size={16} className="text-primary-400" />
                  </div>
                  <p className="text-2xl font-bold text-primary-400">
                    {data.cac.last30Days.cac != null ? R(data.cac.last30Days.cac) : "—"}
                  </p>
                  <p className="text-[11px] text-[#8A8F98] mt-1">
                    {data.cac.last30Days.newPayers} novos · {R(data.cac.last30Days.adSpendBrl)} em ads
                  </p>
                  {data.cac.last30Days.payback != null && (
                    <p className="text-[10px] text-cyan-400 mt-1">Payback: {data.cac.last30Days.payback} m</p>
                  )}
                </div>

                {/* CAC histórico */}
                <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide">CAC histórico</p>
                      <Tooltip text={`Média acumulada desde o primeiro ad — ${R(data.cac.allTimeAdSpendBrl)} ÷ ${data.cac.allTimePaid} pagantes. Inclui meses antigos quando o CAC era diferente — pode mascarar melhorias recentes. Para decisões diárias use o CAC 30d ao lado.`} />
                    </div>
                    <Target size={16} className="text-slate-400 opacity-70" />
                  </div>
                  <p className="text-2xl font-bold text-slate-300">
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
                      <Tooltip text={`ARPU ÷ churn real = receita média por cliente durante toda a vida dele. Usando churn real de ${data.cac.ltvChurnUsed}%/mês baseado em pagantes que saíram (refund + chargeback + cancelaram renovação).`} />
                    </div>
                    <TrendingUp size={16} className="text-green-400 opacity-70" />
                  </div>
                  <p className="text-2xl font-bold text-green-400">
                    {data.cac.ltv != null ? R(data.cac.ltv) : "—"}
                  </p>
                  <p className="text-[11px] text-[#8A8F98] mt-1">
                    ARPU {R(data.arpu)} · churn {data.cac.ltvChurnUsed}%/mês{data.cac.realChurn.avgLifetimeMonths != null ? ` · ~${data.cac.realChurn.avgLifetimeMonths} meses` : ""}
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
                      <Tooltip text={`LTV (${data.cac.ltvChurnUsed}% churn real) ÷ CAC histórico. Meta saudável para B2C: ≥ 3x. Abaixo de 1x = você gasta mais pra adquirir do que vai receber.`} />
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
                        <Tooltip text={`O CAC máximo para que LTV:CAC ≥ 3x. Calculado como LTV (${data.cac.ltvChurnUsed}% churn real) ÷ 3. Se seu CAC estiver acima disso, a aquisição está cara.`} />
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
                        <span className="text-[#8A8F98]">LTV({data.cac.ltvChurnUsed}%) ÷ 3</span>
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

              {/* ── Evolução do CAC ── */}
              <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-sm font-semibold text-white">Evolução do CAC histórico</h3>
                  <Tooltip text="CAC acumulado desde o primeiro investimento até hoje: ads (com imposto Meta) acumulados ÷ pagantes acumulados. Não depende do filtro de período. A linha tracejada verde é a meta (CAC ideal para LTV:CAC ≥ 3x). Linha roxa = dentro da meta, vermelha = acima." />
                </div>
                <p className="text-[10px] text-[#8A8F98] mb-4">
                  Curva all-time — como o custo médio de aquisição evoluiu desde o primeiro ad até hoje. O último ponto bate com o card "CAC histórico".
                </p>
                <CacEvolutionChart history={data.cac.history} cacIdeal={data.cac.cacIdeal} />
              </div>

              {/* ── Churn Real ── */}
              {data.cac.realChurn && (
                <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <h3 className="text-sm font-semibold text-white">Churn Real (Pagantes)</h3>
                    <Tooltip text="Churn calculado apenas com quem realmente pagou (teve charge succeeded no Stripe). Exclui quem só fez trial e saiu. Inclui refunds, chargebacks/disputes e quem cancelou renovação." />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                    <div>
                      <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Total pagantes</p>
                      <p className="text-xl font-bold text-white">{data.cac.realChurn.totalPaid}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Churn total</p>
                      <p className={cn("text-xl font-bold", data.cac.realChurn.rate <= 10 ? "text-green-400" : data.cac.realChurn.rate <= 20 ? "text-yellow-400" : "text-red-400")}>
                        {data.cac.realChurn.churned} <span className="text-sm font-normal">({data.cac.realChurn.rate}%)</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Vida média</p>
                      <p className="text-xl font-bold text-cyan-400">
                        {data.cac.realChurn.avgLifetimeMonths != null ? `${data.cac.realChurn.avgLifetimeMonths} m` : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Churn usado no LTV</p>
                      <p className="text-xl font-bold text-primary-400">{data.cac.ltvChurnUsed}%</p>
                    </div>
                  </div>
                  <div className="flex gap-6 text-[11px] text-[#8A8F98] border-t border-slate-700/30 pt-3">
                    <span>Refunded: <strong className="text-red-400">{data.cac.realChurn.refunded}</strong></span>
                    <span>Chargebacks: <strong className="text-red-400">{data.cac.realChurn.disputes}</strong></span>
                    <span>Cancelaram renovação: <strong className="text-yellow-400">{data.cac.realChurn.canceledRenewal}</strong></span>
                  </div>
                  <p className="text-[10px] text-[#8A8F98] mt-2">
                    Fórmula: vida média = 1 ÷ churn = 1 ÷ {data.cac.ltvChurnUsed}% = ~{data.cac.realChurn.avgLifetimeMonths} meses · LTV = ARPU × vida média
                  </p>
                </div>
              )}

              {/* ── Cenários de LTV ── */}
              {data.cac.ltvScenarios && data.cac.ltvScenarios.length > 0 && (
                <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-sm font-semibold text-white">Cenários de LTV</h3>
                    <Tooltip text="LTV projetado por cenário de churn mensal. Conservadores para B2C — se a realidade for melhor, ótimo! Use isso para planejar sem surpresas." />
                  </div>
                  <p className="text-[10px] text-[#8A8F98] mb-4">Cenários hipotéticos de churn mensal. Seu churn real atual é <strong className="text-primary-400">{data.cac.ltvChurnUsed}%</strong></p>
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
                        // LTV por plano: usa churn real
                        const churnForLtv = (data.cac.ltvChurnUsed || 20) / 100;
                        const planLtv = Math.round(monthly / churnForLtv * 100) / 100;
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
                  <p><strong className="text-white">LTV estimado</strong> = ARPU ÷ churn real ({data.cac.ltvChurnUsed}%). Calculado com base em pagantes que realmente saíram (refund + chargeback + cancelaram renovação).</p>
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
                      const ltv = data.cac.ltv; // LTV com churn real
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
                <p className="text-[10px] text-[#8A8F98] mt-3">LTV com churn real ({data.cac.ltvChurnUsed}%). CAC ajustado = mesmo gasto em ads ÷ mais clientes no denominador. Verde = dentro da meta (LTV:CAC ≥ 3x ou payback ≤ 6m).</p>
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

      {view !== "geral" && (
        <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
          {segLoading && !segData && (
            <div className="flex items-center justify-center h-64">
              <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
            </div>
          )}
          {segData && (
            <>
              <div className="flex items-center gap-2 text-sm text-[#8A8F98] flex-wrap">
                <span className="text-lg">{LOCALE_META[view as SLocale].flag}</span>
                <span className="font-semibold text-white">{LOCALE_META[view as SLocale].label}</span>
                <span>· receita por idioma de origem (LP) · gasto por campanha</span>
                {segData.segmentedSpendTotal > 0 && (
                  <span className="ml-auto text-[11px]">gasto segmentado no período: <strong className="text-white">{R(segData.segmentedSpendTotal)}</strong></span>
                )}
              </div>
              <LocalePanel
                rev={segData.byLocale[view as SLocale]}
                unclassifiedSpend={segData.unclassified.spendBrl}
                spendByAccount={segData.spendByAccount}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
