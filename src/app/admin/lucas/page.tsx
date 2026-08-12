"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Wallet,
  HandCoins,
  Receipt,
  Sparkles,
  Monitor,
  Users,
  PiggyBank,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  LayoutDashboard,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ═══════════════════════════════════════════════════════════════════
// Tipos — espelham as respostas das APIs existentes (não há backend novo)
// ═══════════════════════════════════════════════════════════════════

type MonthlyBreakdown = {
  month: string; // 'YYYY-MM'
  grossBrl: number;
  stripeFeesBrl: number;
  refundsBrl: number;
  revenueNetBrl: number;
  infraBrl: number;
  adsBrl: number;
  aiBrl: number;
  serviceBrl: number;
  otherBrl: number;
  autoTotalBrl: number;
  ownerPaidBrl: number;
  partnerPaidBrl: number;
  costTotalBrl: number;
  profitBrl: number;
};

type BusinessOverview = {
  since: string | null;
  until: string;
  payingCustomers: number;
  revenue: { grossBrl: number; stripeFeesBrl: number; refundsBrl: number; netBrl: number };
  costs: {
    manualCostBrl: number;
    adSpendBrl: number;
    metaTaxBrl: number;
    aiCostBrl: number;
    autoBrl: number;
    personalBrl: number;
    totalBrl: number;
  };
  profit: number;
  monthly: MonthlyBreakdown[];
};

type PartnershipSummary = {
  config: { partnerEmail: string; startedAt: string; userCutoff: string; splitPct: number };
  ownerEmail: string;
  eligibleUserCount: number;
  revenue: { grossBrl: number; stripeFeesBrl: number; refundsBrl: number; netBrl: number };
  autoExpenses: {
    manualCostBrl: number;
    adSpendBrl: number;
    adSpendPaidBrl: number;
    adSpendUnpaidBrl: number;
    metaTaxBrl: number;
    aiCostBrl: number;
    totalBrl: number;
  };
  metaPayable: {
    balanceBrl: number | null;
    capturedAt: string | null;
    paidBrl: number;
    unpaidBrl: number;
    taxUnpaidBrl: number;
    totalUnpaidBrl: number;
  };
  ledger: { transferOToPBrl: number; transferPToOBrl: number };
  personalExpenses: { ownerPaidBrl: number; partnerPaidBrl: number; totalBrl: number };
  profit: number;
  targetEach: number;
  ownerInHand: number;
  partnerInHand: number;
  ownerToReceive: number;
  partnerToReceive: number;
  ownerDebtToPartner: number;
  business: BusinessOverview;
};

type SubscriptionBreakdownRow = {
  plan: string;
  monthlyEquiv: number;
  unitAmount: number;
  count: number;
  isLegacy: boolean;
};

type DailyRow = {
  date: string;
  gross: number;
  net: number;
  fees: number;
  count: number;
  adSpend: number;
  newSubs: number;
  newTrials: number;
  converted: number;
};

type RevenueData = {
  mrr: number;
  arr: number;
  arpu: number;
  totalActive: number;
  totalTrialing: number;
  totalCanceled: number;
  subscriptionBreakdown: SubscriptionBreakdownRow[];
  grossRevenue: number;
  refundAmount: number;
  stripeFees: number;
  netRevenue: number;
  adSpendPeriod: number;
  metaTaxAmount: number;
  adSpendWithTax: number;
  aiCostBrl: number;
  taxAmount: number;
  taxRate: number;
  otherCostsPeriod: number;
  netProfit: number;
  margin: number;
  daily: DailyRow[];
  period: { days: number; isMax?: boolean };
};

type ManualCostRow = {
  id: string;
  description: string;
  category: string;
  costCents: number;
  date: string;
  recurring: boolean;
  notes: string | null;
};

type CostsData = {
  totals: {
    allTime: { ai: number; render: number; manual: number; total: number };
    month: { ai: number; render: number; manual: number; total: number };
    aiCalls: number;
    aiCallsMonth: number;
    renders: number;
    rendersMonth: number;
  };
  manualCosts: ManualCostRow[];
  openaiBalance: { total: number; used: number; available: number } | null;
};

// ═══════════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════════

const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });

const usd = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

const dash = (n: number) => (Math.abs(n) < 0.005 ? "—" : brl(n));

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

const emailShort = (e: string) => {
  if (!e) return "—";
  const [user] = e.split("@");
  return user.charAt(0).toUpperCase() + user.slice(1);
};

const fmtBR = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

// 'YYYY-MM' → 'mai/26'
const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1)
    .toLocaleDateString("pt-BR", { month: "short", year: "2-digit" })
    .replace(".", "");
};

const ymdLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type PeriodPreset = "current" | "last" | "all";

function presetRange(preset: PeriodPreset): { since: string | null; until: string | null } {
  const now = new Date();
  if (preset === "current") {
    return { since: ymdLocal(new Date(now.getFullYear(), now.getMonth(), 1)), until: ymdLocal(now) };
  }
  if (preset === "last") {
    return {
      since: ymdLocal(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      until: ymdLocal(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  return { since: null, until: null }; // all-time
}

const MANUAL_CATEGORY_LABEL: Record<string, string> = {
  vps: "VPS",
  domain: "Domínio",
  database: "Banco de Dados",
  storage: "Armazenamento",
  service: "Serviço",
  other: "Outro",
};

// ═══════════════════════════════════════════════════════════════════
// Blocos visuais básicos
// ═══════════════════════════════════════════════════════════════════

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("bg-[#0F172A] border border-slate-700/60 rounded-2xl p-5", className)}>
      {children}
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  color = "text-white",
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
  icon?: React.ReactNode;
}) {
  return (
    <Panel>
      <div className="flex items-start justify-between mb-2">
        <p className="text-[11px] text-[#8A8F98] font-medium uppercase tracking-wide">{label}</p>
        {icon && <div className="text-[#8A8F98] opacity-70">{icon}</div>}
      </div>
      <p className={cn("text-2xl font-bold tabular-nums", color)}>{value}</p>
      {sub && <p className="text-[11px] text-[#8A8F98] mt-1">{sub}</p>}
    </Panel>
  );
}

function SectionTitle({ icon, title, hint }: { icon: React.ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <div className="text-primary-400">{icon}</div>
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      {hint && <span className="text-[11px] text-[#8A8F98]">{hint}</span>}
    </div>
  );
}

// Linha da cascata bruta → lucro
function WaterfallRow({
  label,
  value,
  kind,
}: {
  label: string;
  value: number;
  kind: "in" | "out" | "total";
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between px-4 py-2.5 rounded-lg",
        kind === "total" ? "bg-primary-500/10 border border-primary-500/30" : "bg-slate-800/40",
      )}
    >
      <span
        className={cn(
          "text-xs",
          kind === "total" ? "font-semibold text-white" : "text-[#B4B8C0]",
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "text-sm font-semibold tabular-nums",
          kind === "in" && "text-emerald-400",
          kind === "out" && "text-rose-400",
          kind === "total" && (value >= 0 ? "text-emerald-300" : "text-rose-300"),
        )}
      >
        {kind === "out" ? `− ${brl(Math.abs(value))}` : brl(value)}
      </span>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Box da Sociedade (aba Geral)
// ═══════════════════════════════════════════════════════════════════

function SociedadeBox({ summary }: { summary: PartnershipSummary }) {
  const ownerName = emailShort(summary.ownerEmail) || "Dono";
  const partnerName = emailShort(summary.config.partnerEmail) || "Sócio";
  const debt = summary.ownerDebtToPartner;
  const ownerOwes = debt > 0.005;
  const partnerOwes = debt < -0.005;
  const settled = !ownerOwes && !partnerOwes;

  const ownerTarget = summary.profit - summary.targetEach;
  const ownerPaidTotal = summary.autoExpenses.totalBrl + summary.personalExpenses.ownerPaidBrl;
  const partnerPaidTotal = summary.personalExpenses.partnerPaidBrl;

  return (
    <Panel className="border-fuchsia-500/30">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <HandCoins className="w-4 h-4 text-fuchsia-400" />
          <h2 className="text-sm font-semibold text-white">Sociedade</h2>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-fuchsia-500/15 text-fuchsia-300">
            {100 - summary.config.splitPct}/{summary.config.splitPct}
          </span>
        </div>
        <Link
          href="/admin/partnership"
          className="flex items-center gap-1 text-[11px] text-fuchsia-300 hover:text-fuchsia-200 transition-colors"
        >
          Ver conta completa <ExternalLink className="w-3 h-3" />
        </Link>
      </div>

      {/* Acerto pendente — a resposta principal */}
      <div
        className={cn(
          "rounded-xl px-4 py-3 mb-4 border",
          settled
            ? "bg-emerald-500/10 border-emerald-500/30"
            : "bg-amber-500/10 border-amber-500/30",
        )}
      >
        {settled ? (
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <p className="text-sm text-emerald-300 font-medium">Contas em dia — ninguém deve ninguém.</p>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="text-sm text-amber-200">
              <span className="font-semibold">{ownerOwes ? ownerName : partnerName}</span> deve
              transferir{" "}
              <span className="font-bold text-white">{brl(Math.abs(debt))}</span> para{" "}
              <span className="font-semibold">{ownerOwes ? partnerName : ownerName}</span>
            </p>
          </div>
        )}
      </div>

      {/* Como a conta fecha */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
        <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
          <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Lucro da sociedade</p>
          <p className={cn("text-base font-bold tabular-nums", summary.profit >= 0 ? "text-emerald-400" : "text-rose-400")}>
            {brl(summary.profit)}
          </p>
          <p className="text-[10px] text-[#8A8F98] mt-0.5">só clientes elegíveis (trial ≥ {fmtBR(summary.config.userCutoff)})</p>
        </div>
        <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
          <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Fatia de cada sócio</p>
          <p className="text-base font-bold text-white tabular-nums">{brl(summary.targetEach)}</p>
          <p className="text-[10px] text-[#8A8F98] mt-0.5">
            {ownerName}: {brl(ownerTarget)} · {partnerName}: {brl(summary.targetEach)}
          </p>
        </div>
        <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
          <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Receita líquida elegível</p>
          <p className="text-base font-bold text-white tabular-nums">{brl(summary.revenue.netBrl)}</p>
          <p className="text-[10px] text-[#8A8F98] mt-0.5">{summary.eligibleUserCount} clientes no pool 50/50</p>
        </div>
        <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
          <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">{ownerName} pagou</p>
          <p className="text-base font-bold text-white tabular-nums">{brl(ownerPaidTotal)}</p>
          <p className="text-[10px] text-[#8A8F98] mt-0.5">
            infra + ads + IA ({brl(summary.autoExpenses.totalBrl)}) + pessoal ({brl(summary.personalExpenses.ownerPaidBrl)})
          </p>
        </div>
        <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
          <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">{partnerName} pagou</p>
          <p className="text-base font-bold text-white tabular-nums">{dash(partnerPaidTotal)}</p>
          <p className="text-[10px] text-[#8A8F98] mt-0.5">gastos no cartão pessoal</p>
        </div>
        <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
          <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Transferências feitas</p>
          <p className="text-base font-bold text-white tabular-nums">
            {dash(summary.ledger.transferOToPBrl + summary.ledger.transferPToOBrl)}
          </p>
          <p className="text-[10px] text-[#8A8F98] mt-0.5">
            {ownerName}→{partnerName}: {dash(summary.ledger.transferOToPBrl)} · {partnerName}→{ownerName}:{" "}
            {dash(summary.ledger.transferPToOBrl)}
          </p>
        </div>
      </div>

      {/* Dívida com a Meta (ads rodados e ainda não cobrados) */}
      {summary.metaPayable.totalUnpaidBrl > 0.005 && (
        <div className="flex items-start gap-2 rounded-lg bg-rose-500/10 border border-rose-500/25 px-3 py-2.5 mb-4">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 mt-0.5 shrink-0" />
          <p className="text-[11px] text-rose-200 leading-relaxed">
            <span className="font-semibold">Meta a pagar: {brl(summary.metaPayable.totalUnpaidBrl)}</span>{" "}
            (com imposto) — anúncios que já rodaram mas ainda não foram cobrados no cartão. É dívida
            da sociedade (50/50), fora do acerto acima até ser paga.
          </p>
        </div>
      )}

      <p className="text-[11px] text-[#8A8F98] leading-relaxed">
        <span className="text-[#B4B8C0] font-medium">Como a conta fecha:</span> receita líquida dos
        clientes elegíveis − tudo que foi pago pela sociedade = lucro. Cada sócio tem direito a{" "}
        {summary.config.splitPct}%. Como a receita entra na conta do {ownerName} e a maioria dos
        custos sai do cartão dele, o acerto compara o que cada um tem “em mãos” com a sua fatia — a
        diferença é o valor a transferir.
      </p>
    </Panel>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Seção GERAL
// ═══════════════════════════════════════════════════════════════════

function GeralSection({
  summary,
  revenue,
}: {
  summary: PartnershipSummary;
  revenue: RevenueData | null;
}) {
  const b = summary.business;
  const margin = b.revenue.netBrl > 0 ? b.profit / b.revenue.netBrl : 0;
  const months = useMemo(() => [...b.monthly].reverse().slice(0, 12), [b.monthly]);

  return (
    <div className="space-y-4">
      {/* Os 3 números do negócio */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Stat
          label="Receita líquida"
          value={brl(b.revenue.netBrl)}
          sub={`bruta ${brl(b.revenue.grossBrl)} − taxas ${brl(b.revenue.stripeFeesBrl)} − reembolsos ${brl(b.revenue.refundsBrl)}`}
          color="text-emerald-400"
          icon={<TrendingUp className="w-4 h-4" />}
        />
        <Stat
          label="Custos totais"
          value={brl(b.costs.totalBrl)}
          sub={`infra+ads+IA ${brl(b.costs.autoBrl)} · cartão pessoal ${brl(b.costs.personalBrl)}`}
          color="text-rose-400"
          icon={<Receipt className="w-4 h-4" />}
        />
        <Stat
          label="Lucro"
          value={brl(b.profit)}
          sub={`margem ${pct(margin)} · ${b.payingCustomers} clientes pagantes`}
          color={b.profit >= 0 ? "text-primary-400" : "text-rose-400"}
          icon={<PiggyBank className="w-4 h-4" />}
        />
      </div>

      {/* Recorrência (independe do período) */}
      {revenue && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="MRR" value={brl(revenue.mrr)} sub={`ARR ${brl(revenue.arr)}`} />
          <Stat
            label="Assinantes ativos"
            value={String(revenue.totalActive)}
            sub={`${revenue.totalTrialing} em trial`}
            icon={<Users className="w-4 h-4" />}
          />
          <Stat label="ARPU" value={brl(revenue.arpu)} sub="receita média por ativo" />
          <Stat
            label="Lucro (painel Receita)"
            value={brl(revenue.netProfit)}
            sub={`inclui imposto s/ receita · margem ${pct(revenue.margin)}`}
            color={revenue.netProfit >= 0 ? "text-emerald-400" : "text-rose-400"}
          />
        </div>
      )}

      {/* Box da sociedade */}
      <SociedadeBox summary={summary} />

      {/* Mês a mês do negócio */}
      <Panel>
        <SectionTitle
          icon={<TrendingUp className="w-4 h-4" />}
          title="Mês a mês (negócio inteiro)"
          hint="todos os clientes e todos os custos"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[10px] text-[#8A8F98] uppercase tracking-wide">
                <th className="text-left py-2 pr-3 font-medium">Mês</th>
                <th className="text-right py-2 px-3 font-medium">Receita líq.</th>
                <th className="text-right py-2 px-3 font-medium">Custos</th>
                <th className="text-right py-2 pl-3 font-medium">Lucro</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month} className="border-t border-slate-800">
                  <td className="py-2 pr-3 text-[#B4B8C0] capitalize">{monthLabel(m.month)}</td>
                  <td className="py-2 px-3 text-right tabular-nums text-emerald-400">
                    {dash(m.revenueNetBrl)}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums text-rose-400">
                    {dash(m.costTotalBrl)}
                  </td>
                  <td
                    className={cn(
                      "py-2 pl-3 text-right tabular-nums font-semibold",
                      m.profitBrl >= 0 ? "text-emerald-300" : "text-rose-300",
                    )}
                  >
                    {dash(m.profitBrl)}
                  </td>
                </tr>
              ))}
              {months.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-[#8A8F98]">
                    Sem dados no período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Seção RECEITA
// ═══════════════════════════════════════════════════════════════════

function ReceitaSection({ data }: { data: RevenueData }) {
  const dailyBars = useMemo(() => data.daily.slice(-30), [data.daily]);
  const maxNet = Math.max(...dailyBars.map((d) => d.net), 1);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Receita bruta (período)" value={brl(data.grossRevenue)} sub={`líquida ${brl(data.netRevenue)}`} color="text-emerald-400" />
        <Stat label="MRR" value={brl(data.mrr)} sub={`ARR ${brl(data.arr)}`} />
        <Stat
          label="Reembolsos"
          value={brl(data.refundAmount)}
          sub={`taxas Stripe ${brl(data.stripeFees)}`}
          color="text-rose-400"
          icon={<TrendingDown className="w-4 h-4" />}
        />
        <Stat
          label="Lucro líquido"
          value={brl(data.netProfit)}
          sub={`margem ${pct(data.margin)}`}
          color={data.netProfit >= 0 ? "text-primary-400" : "text-rose-400"}
        />
      </div>

      {/* Da receita bruta ao lucro */}
      <Panel>
        <SectionTitle
          icon={<Wallet className="w-4 h-4" />}
          title="Da receita bruta ao lucro"
          hint="período selecionado, todos os clientes"
        />
        <div className="space-y-1.5">
          <WaterfallRow label="Receita bruta (Stripe)" value={data.grossRevenue} kind="in" />
          <WaterfallRow label="Reembolsos" value={data.refundAmount} kind="out" />
          <WaterfallRow label="Taxas Stripe (~3,4% + R$0,60)" value={data.stripeFees} kind="out" />
          <WaterfallRow label="= Receita líquida" value={data.netRevenue} kind="total" />
          <WaterfallRow
            label={`Anúncios + imposto Meta 13% (${brl(data.adSpendPeriod)} + ${brl(data.metaTaxAmount)})`}
            value={data.adSpendWithTax}
            kind="out"
          />
          <WaterfallRow label="Custo de IA (OpenAI)" value={data.aiCostBrl} kind="out" />
          <WaterfallRow label={`Impostos sobre receita (${pct(data.taxRate)})`} value={data.taxAmount} kind="out" />
          <WaterfallRow label="Custos fixos (rateados no período)" value={data.otherCostsPeriod} kind="out" />
          <WaterfallRow label="= Lucro líquido" value={data.netProfit} kind="total" />
        </div>
      </Panel>

      {/* Receita líquida diária */}
      <Panel>
        <SectionTitle icon={<TrendingUp className="w-4 h-4" />} title="Receita líquida por dia" hint="últimos 30 dias do período" />
        <div className="flex items-end gap-[3px] h-28">
          {dailyBars.map((d) => (
            <div
              key={d.date}
              className="flex-1 bg-emerald-500/70 hover:bg-emerald-400 rounded-t transition-colors min-w-[3px]"
              style={{ height: `${Math.max((d.net / maxNet) * 100, 2)}%` }}
              title={`${fmtBR(d.date)} — líquida ${brl(d.net)} · ${d.count} cobranças · ${d.newSubs} novos pagantes`}
            />
          ))}
          {dailyBars.length === 0 && (
            <p className="text-xs text-[#8A8F98] self-center mx-auto">Sem cobranças no período.</p>
          )}
        </div>
      </Panel>

      {/* Assinantes por plano */}
      <Panel>
        <SectionTitle icon={<Users className="w-4 h-4" />} title="Assinantes por plano" />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[10px] text-[#8A8F98] uppercase tracking-wide">
                <th className="text-left py-2 pr-3 font-medium">Plano</th>
                <th className="text-right py-2 px-3 font-medium">Preço</th>
                <th className="text-right py-2 px-3 font-medium">Equiv. mensal</th>
                <th className="text-right py-2 pl-3 font-medium">Assinantes</th>
              </tr>
            </thead>
            <tbody>
              {data.subscriptionBreakdown.map((row, i) => (
                <tr key={`${row.plan}-${row.unitAmount}-${i}`} className="border-t border-slate-800">
                  <td className="py-2 pr-3 text-[#B4B8C0]">
                    {row.plan}
                    {row.isLegacy && (
                      <span className="ml-2 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                        legado
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums text-[#B4B8C0]">{brl(row.unitAmount)}</td>
                  <td className="py-2 px-3 text-right tabular-nums text-[#B4B8C0]">{brl(row.monthlyEquiv)}</td>
                  <td className="py-2 pl-3 text-right tabular-nums font-semibold text-white">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <p className="text-[11px] text-[#8A8F98]">
        Números do Stripe (não incluem Apple/IAP). Detalhes completos — CAC, LTV, funil de trial,
        churn e abas por idioma — em{" "}
        <Link href="/admin/revenue" className="text-primary-400 hover:text-primary-300">
          /admin/revenue
        </Link>
        .
      </p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Seção CUSTOS
// ═══════════════════════════════════════════════════════════════════

function CustosSection({
  business,
  costs,
}: {
  business: BusinessOverview;
  costs: CostsData | null;
}) {
  const c = business.costs;
  const recentManual = useMemo(
    () => (costs?.manualCosts ?? []).slice(0, 12),
    [costs?.manualCosts],
  );

  return (
    <div className="space-y-4">
      {/* Custos em BRL do período — mesma matemática da Sociedade */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Stat label="Infra & serviços" value={brl(c.manualCostBrl)} sub="custos manuais" color="text-amber-400" />
        <Stat
          label="Anúncios (Meta)"
          value={brl(c.adSpendBrl + c.metaTaxBrl)}
          sub={`spend ${brl(c.adSpendBrl)} + imposto ${brl(c.metaTaxBrl)}`}
          color="text-blue-400"
        />
        <Stat label="IA (OpenAI)" value={brl(c.aiCostBrl)} sub="convertido para BRL" color="text-violet-400" />
        <Stat label="Cartão pessoal" value={brl(c.personalBrl)} sub="lançado na Sociedade" color="text-fuchsia-400" />
        <Stat label="Total do período" value={brl(c.totalBrl)} color="text-rose-400" icon={<Receipt className="w-4 h-4" />} />
      </div>

      {/* Operacional em USD — fora do rateio da sociedade */}
      {costs && (
        <Panel>
          <SectionTitle
            icon={<Monitor className="w-4 h-4" />}
            title="Operacional em USD"
            hint="GPU e créditos — hoje fora do cálculo da sociedade"
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
              <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">GPU este mês</p>
              <p className="text-base font-bold text-cyan-400 tabular-nums">{usd(costs.totals.month.render)}</p>
              <p className="text-[10px] text-[#8A8F98] mt-0.5">{costs.totals.rendersMonth} renders</p>
            </div>
            <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
              <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">GPU total</p>
              <p className="text-base font-bold text-cyan-400 tabular-nums">{usd(costs.totals.allTime.render)}</p>
              <p className="text-[10px] text-[#8A8F98] mt-0.5">{costs.totals.renders} renders</p>
            </div>
            <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
              <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">IA este mês</p>
              <p className="text-base font-bold text-violet-400 tabular-nums">{usd(costs.totals.month.ai)}</p>
              <p className="text-[10px] text-[#8A8F98] mt-0.5">{costs.totals.aiCallsMonth} chamadas</p>
            </div>
            <div className="rounded-lg bg-slate-800/40 px-3 py-2.5">
              <p className="text-[10px] text-[#8A8F98] uppercase tracking-wide mb-1">Créditos OpenAI</p>
              {costs.openaiBalance ? (
                <>
                  <p
                    className={cn(
                      "text-base font-bold tabular-nums",
                      costs.openaiBalance.available < 5 ? "text-rose-400" : "text-emerald-400",
                    )}
                  >
                    ${costs.openaiBalance.available.toFixed(2)}
                  </p>
                  <p className="text-[10px] text-[#8A8F98] mt-0.5">
                    de ${costs.openaiBalance.total.toFixed(2)} concedidos
                  </p>
                </>
              ) : (
                <p className="text-base font-bold text-[#8A8F98]">—</p>
              )}
            </div>
          </div>
        </Panel>
      )}

      {/* Custos manuais recentes */}
      <Panel>
        <div className="flex items-center justify-between mb-3">
          <SectionTitle icon={<Receipt className="w-4 h-4" />} title="Custos manuais recentes" />
          <Link
            href="/admin/costs"
            className="flex items-center gap-1 text-[11px] text-primary-400 hover:text-primary-300 transition-colors"
          >
            Gerenciar em Custos <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[10px] text-[#8A8F98] uppercase tracking-wide">
                <th className="text-left py-2 pr-3 font-medium">Data</th>
                <th className="text-left py-2 px-3 font-medium">Descrição</th>
                <th className="text-left py-2 px-3 font-medium">Categoria</th>
                <th className="text-right py-2 pl-3 font-medium">Valor</th>
              </tr>
            </thead>
            <tbody>
              {recentManual.map((m) => (
                <tr key={m.id} className="border-t border-slate-800">
                  <td className="py-2 pr-3 text-[#8A8F98] whitespace-nowrap">{fmtBR(m.date)}</td>
                  <td className="py-2 px-3 text-[#B4B8C0]">
                    {m.description}
                    {m.recurring && (
                      <span className="ml-2 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-primary-500/15 text-primary-300">
                        recorrente
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-[#8A8F98]">
                    {MANUAL_CATEGORY_LABEL[m.category] ?? m.category}
                  </td>
                  <td className="py-2 pl-3 text-right tabular-nums font-semibold text-white">
                    {brl(m.costCents / 100)}
                  </td>
                </tr>
              ))}
              {recentManual.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-[#8A8F98]">
                    Nenhum custo manual registrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <p className="text-[11px] text-[#8A8F98]">
        Os cards em BRL usam a mesma matemática da Sociedade (IA convertida a câmbio fixo, imposto
        Meta incluído) e respeitam o período selecionado. O bloco em USD vem de{" "}
        <Link href="/admin/costs" className="text-primary-400 hover:text-primary-300">
          /admin/costs
        </Link>{" "}
        (janelas fixas: mês atual e total).
      </p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Página
// ═══════════════════════════════════════════════════════════════════

type SectionKey = "geral" | "receita" | "custos";

const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: "geral", label: "Geral" },
  { key: "receita", label: "Receita" },
  { key: "custos", label: "Custos" },
];

const PERIODS: { key: PeriodPreset; label: string }[] = [
  { key: "current", label: "Este mês" },
  { key: "last", label: "Mês passado" },
  { key: "all", label: "Tudo" },
];

export default function AdminLucasPage() {
  const [section, setSection] = useState<SectionKey>("geral");
  const [period, setPeriod] = useState<PeriodPreset>("all");

  const [summary, setSummary] = useState<PartnershipSummary | null>(null);
  const [revenue, setRevenue] = useState<RevenueData | null>(null);
  const [costs, setCosts] = useState<CostsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async (preset: PeriodPreset) => {
    setLoading(true);
    setError(null);
    const { since, until } = presetRange(preset);

    const partnershipQs = since && until ? `?since=${since}&until=${until}` : "";
    const revenueQs = since && until ? `since=${since}&until=${until}` : "max=true";

    try {
      const [pRes, rRes, cRes] = await Promise.all([
        fetch(`/api/admin/partnership/summary${partnershipQs}`, { cache: "no-store" }),
        fetch(`/api/admin/revenue?${revenueQs}`, { cache: "no-store" }),
        fetch("/api/admin/costs", { cache: "no-store" }).catch(() => null),
      ]);

      if (!pRes.ok) throw new Error(`Sociedade: HTTP ${pRes.status}`);
      setSummary((await pRes.json()) as PartnershipSummary);

      if (rRes.ok) setRevenue((await rRes.json()) as RevenueData);
      else setRevenue(null);

      if (cRes?.ok) setCosts((await cRes.json()) as CostsData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar dados");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll(period);
  }, [period, fetchAll]);

  return (
    <div className="min-h-screen bg-[#0B1120] p-4 lg:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="w-9 h-9 rounded-xl bg-slate-800/60 hover:bg-slate-700/60 flex items-center justify-center transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#8A8F98]" />
          </Link>
          <div className="w-10 h-10 rounded-xl bg-primary-900/30 flex items-center justify-center">
            <LayoutDashboard className="w-5 h-5 text-primary-400" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-white">Painel Lucas</h1>
            <p className="text-xs text-[#8A8F98]">Visão consolidada — nada aqui altera os painéis originais</p>
          </div>
          <button
            onClick={() => fetchAll(period)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 hover:bg-slate-700/60 text-[#8A8F98] hover:text-white transition-colors text-xs font-medium"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            Atualizar
          </button>
        </div>

        {/* Sub-abas do painel (por enquanto só Financeiro) */}
        <div className="flex items-center gap-2 border-b border-slate-800 pb-0">
          <button className="px-4 py-2 text-sm font-semibold text-primary-300 border-b-2 border-primary-500 -mb-px">
            Financeiro
          </button>
        </div>

        {/* Seções + período */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-800/50 rounded-xl p-1">
            {SECTIONS.map((s) => (
              <button
                key={s.key}
                onClick={() => setSection(s.key)}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-medium transition-colors",
                  section === s.key
                    ? "bg-primary-500/20 text-primary-300"
                    : "text-[#8A8F98] hover:text-white",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 bg-slate-800/50 rounded-xl p-1">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                  period === p.key
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "text-[#8A8F98] hover:text-white",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Conteúdo */}
        {loading && !summary ? (
          <div className="flex items-center justify-center py-24 text-[#8A8F98] text-sm gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" /> Carregando dados financeiros…
          </div>
        ) : error && !summary ? (
          <Panel className="border-rose-500/30">
            <div className="flex items-center gap-2 text-rose-300 text-sm">
              <AlertTriangle className="w-4 h-4" /> {error}
            </div>
          </Panel>
        ) : summary ? (
          <div className={cn(loading && "opacity-60 pointer-events-none transition-opacity")}>
            {section === "geral" && <GeralSection summary={summary} revenue={revenue} />}
            {section === "receita" &&
              (revenue ? (
                <ReceitaSection data={revenue} />
              ) : (
                <Panel>
                  <p className="text-sm text-[#8A8F98]">Não consegui carregar os dados de receita.</p>
                </Panel>
              ))}
            {section === "custos" && <CustosSection business={summary.business} costs={costs} />}
          </div>
        ) : null}

        {/* Rodapé com atalhos para os painéis originais */}
        <div className="flex flex-wrap items-center gap-2 pt-2 pb-6">
          <span className="text-[11px] text-[#8A8F98]">Painéis originais:</span>
          {[
            { href: "/admin/revenue", label: "Receita" },
            { href: "/admin/costs", label: "Custos" },
            { href: "/admin/partnership", label: "Sociedade" },
            { href: "/admin/meta-intelligence", label: "Meta Ads" },
          ].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/50 hover:bg-slate-700/60 text-[11px] text-[#8A8F98] hover:text-white transition-colors"
            >
              {l.label} <ArrowRight className="w-3 h-3" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
