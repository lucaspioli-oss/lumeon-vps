"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  RefreshCw,
  TrendingUp,
  Wallet,
  Settings as SettingsIcon,
  Plus,
  Trash2,
  Info,
  HandCoins,
  Percent,
  Filter,
  PiggyBank,
  Send,
  Inbox,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Types ────────────────────────────────────────────────────────────

type LedgerType = "transfer_o_to_p" | "transfer_p_to_o" | "expense_owner" | "expense_partner";
type ExpenseWho = "owner" | "partner" | "split";

type LedgerEntry = {
  id: string;
  type: LedgerType;
  amountBrl: number;
  date: string;
  description: string | null;
  category: string | null;
  paymentMethod: string | null;
  createdAt: string;
};

type ExpenseGroup = "infra" | "service" | "other_auto" | "ads" | "ai";

type ExpenseLine = {
  id: string;
  source: "manual_cost" | "ad_spend" | "ai_usage";
  group: ExpenseGroup;
  description: string;
  category: string | null;
  date: string;
  amountBrl: number;
  note: string | null;
};

type PartnershipConfig = {
  partnerEmail: string;
  startedAt: string;
  userCutoff: string;
  splitPct: number;
};

type Summary = {
  config: PartnershipConfig;
  ownerEmail: string;
  eligibleUserCount: number;
  revenue: { grossBrl: number; stripeFeesBrl: number; refundsBrl: number; netBrl: number };
  autoExpenses: { manualCostBrl: number; adSpendBrl: number; metaTaxBrl: number; aiCostBrl: number; totalBrl: number };
  ledger: { transferOToPBrl: number; transferPToOBrl: number };
  personalExpenses: { ownerPaidBrl: number; partnerPaidBrl: number; totalBrl: number };
  profit: number;
  targetEach: number;
  ownerInHand: number;
  partnerInHand: number;
  ownerToReceive: number;
  partnerToReceive: number;
  ownerDebtToPartner: number;
  entries: LedgerEntry[];
  expenseLines: ExpenseLine[];
};

// ─── Helpers ─────────────────────────────────────────────────────────

const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });

const today = () => new Date().toISOString().slice(0, 10);

const emailShort = (e: string) => {
  if (!e) return "—";
  const [user] = e.split("@");
  return user;
};

// Recalcula tudo no client a partir de entries — usado para refresh otimista
function recalc(s: Summary): Summary {
  let transferOToP = 0;
  let transferPToO = 0;
  let ownerPaid = 0;
  let partnerPaid = 0;
  for (const e of s.entries) {
    if (e.type === "transfer_o_to_p") transferOToP += e.amountBrl;
    else if (e.type === "transfer_p_to_o") transferPToO += e.amountBrl;
    else if (e.type === "expense_owner") ownerPaid += e.amountBrl;
    else if (e.type === "expense_partner") partnerPaid += e.amountBrl;
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const ownerInHand = s.revenue.netBrl - s.autoExpenses.totalBrl - ownerPaid - transferOToP + transferPToO;
  const partnerInHand = transferOToP - transferPToO - partnerPaid;
  const profit = s.revenue.netBrl - s.autoExpenses.totalBrl - ownerPaid - partnerPaid;
  const pct = s.config.splitPct / 100;
  const targetEach = profit * pct;
  const ownerTarget = profit - targetEach;
  const ownerDebtToPartner = ownerInHand - ownerTarget;
  return {
    ...s,
    ledger: { transferOToPBrl: r2(transferOToP), transferPToOBrl: r2(transferPToO) },
    personalExpenses: { ownerPaidBrl: r2(ownerPaid), partnerPaidBrl: r2(partnerPaid), totalBrl: r2(ownerPaid + partnerPaid) },
    profit: r2(profit),
    targetEach: r2(targetEach),
    ownerInHand: r2(ownerInHand),
    partnerInHand: r2(partnerInHand),
    ownerToReceive: Math.max(0, r2(ownerTarget - ownerInHand)),
    partnerToReceive: Math.max(0, r2(targetEach - partnerInHand)),
    ownerDebtToPartner: r2(ownerDebtToPartner),
  };
}

// ─── Page ────────────────────────────────────────────────────────────

export default function PartnershipPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [showSettings, setShowSettings] = useState(false);

  const fetchSummary = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (since) params.set("since", since);
      if (until) params.set("until", until);
      const res = await fetch(`/api/admin/partnership/summary?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      setSummary((await res.json()) as Summary);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro desconhecido");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [since, until]);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  // Refresh otimista: aplica a mudança no estado local imediatamente
  const applyOptimistic = (mutator: (s: Summary) => Summary) => {
    setSummary((prev) => (prev ? recalc(mutator(prev)) : prev));
    // Sincroniza em background
    void fetchSummary();
  };

  if (loading && !summary) {
    return (
      <div className="min-h-screen bg-surface-base flex items-center justify-center">
        <RefreshCw className="w-6 h-6 text-primary-400 animate-spin" />
      </div>
    );
  }
  if (error && !summary) {
    return (
      <div className="min-h-screen bg-surface-base flex flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-red-400 text-sm">Erro ao carregar: {error}</p>
        <Link href="/admin" className="text-xs text-primary-400 hover:underline">
          Voltar ao admin
        </Link>
      </div>
    );
  }
  if (!summary) return null;

  const ownerName = emailShort(summary.ownerEmail) || "Dono";
  const partnerName = emailShort(summary.config.partnerEmail) || "Sócio";

  const debt = summary.ownerDebtToPartner;
  const ownerOwes = debt > 0.005;
  const partnerOwes = debt < -0.005;

  const transferEntries = summary.entries.filter(
    (e) => e.type === "transfer_o_to_p" || e.type === "transfer_p_to_o",
  );
  const expenseEntries = summary.entries.filter(
    (e) => e.type === "expense_owner" || e.type === "expense_partner",
  );

  return (
    <div className="min-h-screen bg-surface-base p-4 lg:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* ── Header ── */}
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/admin"
            className="flex items-center justify-center w-9 h-9 rounded-lg bg-zinc-900/50 hover:bg-zinc-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-zinc-400" />
          </Link>
          <div className="w-10 h-10 rounded-xl bg-primary-900/30 flex items-center justify-center">
            <HandCoins className="w-5 h-5 text-primary-400" />
          </div>
          <div className="flex-1 min-w-[180px]">
            <h1 className="text-xl font-bold text-zinc-100">Sociedade Lumeon</h1>
            <p className="text-xs text-zinc-500">
              {ownerName} · {partnerName} · {summary.config.splitPct}% / {100 - summary.config.splitPct}%
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="date"
              value={since}
              onChange={(e) => setSince(e.target.value)}
              className="bg-[#0F172A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-1.5 rounded-lg"
            />
            <span className="text-zinc-600 text-xs">→</span>
            <input
              type="date"
              value={until}
              onChange={(e) => setUntil(e.target.value)}
              className="bg-[#0F172A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-1.5 rounded-lg"
            />
            <button
              onClick={() => void fetchSummary()}
              disabled={refreshing}
              className="p-2 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-50"
              title="Atualizar"
            >
              <RefreshCw className={cn("w-4 h-4 text-zinc-400", refreshing && "animate-spin")} />
            </button>
            <button
              onClick={() => setShowSettings((v) => !v)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary-500/10 text-primary-400 hover:bg-primary-500/20 transition-colors text-xs font-medium"
            >
              <SettingsIcon className="w-3.5 h-3.5" />
              Configurar
            </button>
          </div>
        </div>

        {showSettings && <SettingsPanel config={summary.config} onSaved={() => void fetchSummary()} />}

        {/* ── BLOCO 1: Acerto pendente ── */}
        <BalanceCard
          debt={debt}
          ownerOwes={ownerOwes}
          partnerOwes={partnerOwes}
          ownerName={ownerName}
          partnerName={partnerName}
        />

        {/* ── BLOCO 2: Empresa ── */}
        <CompanyCard summary={summary} />

        {/* ── BLOCO 3: Posição de cada um ── */}
        <PositionTable
          ownerName={ownerName}
          partnerName={partnerName}
          revenue={summary.revenue.netBrl}
          autoExpenses={summary.autoExpenses.totalBrl}
          ownerPaid={summary.personalExpenses.ownerPaidBrl}
          partnerPaid={summary.personalExpenses.partnerPaidBrl}
          transferOToP={summary.ledger.transferOToPBrl}
          transferPToO={summary.ledger.transferPToOBrl}
          splitPct={summary.config.splitPct}
        />

        {/* ── BLOCO 4: Gastos pessoais dos sócios (cartão pessoal) ── */}
        <PersonalExpensesBlock
          entries={expenseEntries}
          ownerName={ownerName}
          partnerName={partnerName}
          ownerPaid={summary.personalExpenses.ownerPaidBrl}
          partnerPaid={summary.personalExpenses.partnerPaidBrl}
          onChanged={(next) => applyOptimistic((s) => ({ ...s, entries: next }))}
          allEntries={summary.entries}
        />

        {/* ── BLOCO 5: Despesas automáticas (somente leitura) ── */}
        <ExpensesBlock
          expenseLines={summary.expenseLines}
          totalAuto={summary.autoExpenses.totalBrl}
          metaTax={summary.autoExpenses.metaTaxBrl}
        />

        {/* ── BLOCO 6: Transferências ── */}
        <TransfersBlock
          entries={transferEntries}
          ownerName={ownerName}
          partnerName={partnerName}
          onCreated={(entry) => applyOptimistic((s) => ({ ...s, entries: [entry, ...s.entries] }))}
          onDeleted={(id) => applyOptimistic((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) }))}
        />
      </div>
    </div>
  );
}

// ─── BLOCO 1 · Acerto pendente ──────────────────────────────────────

function BalanceCard({
  debt,
  ownerOwes,
  partnerOwes,
  ownerName,
  partnerName,
}: {
  debt: number;
  ownerOwes: boolean;
  partnerOwes: boolean;
  ownerName: string;
  partnerName: string;
}) {
  const zero = !ownerOwes && !partnerOwes;
  return (
    <div
      className={cn(
        "rounded-2xl border p-6 flex flex-col lg:flex-row items-start lg:items-center gap-4",
        ownerOwes && "border-amber-500/40 bg-amber-500/5",
        partnerOwes && "border-emerald-500/40 bg-emerald-500/5",
        zero && "border-slate-700/60 bg-[#0F172A]",
      )}
    >
      <div className="flex items-center gap-3 flex-1">
        <div
          className={cn(
            "w-14 h-14 rounded-2xl flex items-center justify-center",
            ownerOwes && "bg-amber-500/15 text-amber-400",
            partnerOwes && "bg-emerald-500/15 text-emerald-400",
            zero && "bg-slate-700/40 text-zinc-400",
          )}
        >
          {zero ? <CheckCircle2 className="w-7 h-7" /> : <ArrowLeftRight className="w-7 h-7" />}
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Acerto pendente</p>
          {ownerOwes && (
            <p className="text-zinc-100 text-base mt-1">
              <span className="font-semibold capitalize">{ownerName}</span> deve transferir a{" "}
              <span className="font-semibold capitalize">{partnerName}</span>
            </p>
          )}
          {partnerOwes && (
            <p className="text-zinc-100 text-base mt-1">
              <span className="font-semibold capitalize">{partnerName}</span> deve transferir a{" "}
              <span className="font-semibold capitalize">{ownerName}</span>
            </p>
          )}
          {zero && <p className="text-zinc-300 text-base mt-1 font-medium">Contas zeradas</p>}
        </div>
      </div>
      <div
        className={cn(
          "text-4xl lg:text-5xl font-bold tabular-nums",
          ownerOwes && "text-amber-300",
          partnerOwes && "text-emerald-300",
          zero && "text-zinc-400",
        )}
      >
        {brl(Math.abs(debt))}
      </div>
    </div>
  );
}

// ─── BLOCO 2 · Empresa ──────────────────────────────────────────────

function CompanyCard({ summary }: { summary: Summary }) {
  const totalExp = summary.autoExpenses.totalBrl + summary.personalExpenses.totalBrl;
  const pct = summary.config.splitPct / 100;
  const revenueEach = summary.revenue.netBrl * pct;
  const expensesEach = totalExp * pct;
  const profitEach = summary.targetEach;
  return (
    <div className="rounded-2xl border border-slate-700/60 bg-[#0F172A] p-5">
      <div className="flex items-center gap-2 mb-4">
        <PiggyBank className="w-4 h-4 text-primary-400" />
        <h2 className="text-sm font-semibold text-zinc-200">Empresa</h2>
        <span className="text-[10px] text-zinc-500">· divisão {summary.config.splitPct}/{100 - summary.config.splitPct}</span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">Receita líquida</p>
          <p className="text-2xl font-bold text-emerald-300 tabular-nums mt-1">{brl(summary.revenue.netBrl)}</p>
          <div className="mt-2 px-2 py-1.5 rounded-md bg-emerald-500/5 border border-emerald-500/15">
            <p className="text-[10px] text-zinc-400">
              50% cada · <span className="text-emerald-300 font-semibold tabular-nums">{brl(revenueEach)}</span>
            </p>
          </div>
          <p className="text-[10px] text-zinc-500 mt-1.5">
            Stripe pós-{summary.config.userCutoff} · {summary.eligibleUserCount} usuários
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">Despesas totais</p>
          <p className="text-2xl font-bold text-rose-300 tabular-nums mt-1">− {brl(totalExp)}</p>
          <div className="mt-2 px-2 py-1.5 rounded-md bg-rose-500/5 border border-rose-500/15">
            <p className="text-[10px] text-zinc-400">
              50% cada · <span className="text-rose-300 font-semibold tabular-nums">− {brl(expensesEach)}</span>
            </p>
          </div>
          <p className="text-[10px] text-zinc-500 mt-1.5">
            Automáticas {brl(summary.autoExpenses.totalBrl)} + cartão pessoal {brl(summary.personalExpenses.totalBrl)}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">Lucro acumulado</p>
          <p
            className={cn(
              "text-2xl font-bold tabular-nums mt-1",
              summary.profit >= 0 ? "text-primary-300" : "text-rose-300",
            )}
          >
            {summary.profit < 0 ? `− ${brl(Math.abs(summary.profit))}` : brl(summary.profit)}
          </p>
          <div
            className={cn(
              "mt-2 px-2 py-1.5 rounded-md border",
              summary.profit >= 0
                ? "bg-primary-500/5 border-primary-500/15"
                : "bg-rose-500/5 border-rose-500/15",
            )}
          >
            <p className="text-[10px] text-zinc-400">
              50% cada ·{" "}
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  profitEach >= 0 ? "text-primary-300" : "text-rose-300",
                )}
              >
                {profitEach < 0 ? `− ${brl(Math.abs(profitEach))}` : brl(profitEach)}
              </span>
            </p>
          </div>
          <p className="text-[10px] text-zinc-500 mt-1.5">Receita − despesas, dividido igualmente</p>
        </div>
      </div>
    </div>
  );
}

// ─── BLOCO 3 · Posição de cada um ───────────────────────────────────

function PositionTable({
  ownerName,
  partnerName,
  revenue,
  autoExpenses,
  ownerPaid,
  partnerPaid,
  transferOToP,
  transferPToO,
  splitPct,
}: {
  ownerName: string;
  partnerName: string;
  revenue: number;
  autoExpenses: number;
  ownerPaid: number;
  partnerPaid: number;
  transferOToP: number;
  transferPToO: number;
  splitPct: number;
}) {
  // Posição de caixa real (não a divisão ideal):
  // receita cai no dono; despesas automáticas no cartão do dono;
  // cada um paga seus gastos pessoais; transferências acertam o resto.
  const ownerInHand = revenue - autoExpenses - ownerPaid - transferOToP + transferPToO;
  const partnerInHand = transferOToP - transferPToO - partnerPaid;

  const Cell = ({ v, kind }: { v: number; kind: "pos" | "neg" }) =>
    v > 0.005 ? (
      <span className={kind === "pos" ? "text-emerald-300" : "text-rose-300"}>
        {kind === "pos" ? "+" : "−"} {brl(v)}
      </span>
    ) : (
      <span className="text-zinc-600">—</span>
    );

  return (
    <div className="rounded-2xl border border-slate-700/60 bg-[#0F172A] p-5">
      <div className="flex items-center gap-2 mb-1">
        <ArrowLeftRight className="w-4 h-4 text-cyan-400" />
        <h2 className="text-sm font-semibold text-zinc-200">Posição de caixa de cada um</h2>
      </div>
      <p className="text-[11px] text-zinc-500 mb-4">Quanto cada um realmente desembolsou/recebeu pela empresa.</p>
      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-wide text-zinc-500">
              <th className="text-left font-medium px-2 py-2"></th>
              <th className="text-right font-medium px-2 py-2 capitalize">{ownerName}</th>
              <th className="text-right font-medium px-2 py-2 capitalize">{partnerName}</th>
            </tr>
          </thead>
          <tbody className="text-xs">
            <tr className="text-zinc-400">
              <td className="px-2 py-1.5">Receita recebida (Stripe)</td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={revenue} kind="pos" /></td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={0} kind="pos" /></td>
            </tr>
            <tr className="text-zinc-400">
              <td className="px-2 py-1.5">Despesas automáticas (infra/ads/IA)</td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={autoExpenses} kind="neg" /></td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={0} kind="neg" /></td>
            </tr>
            <tr className="text-zinc-400">
              <td className="px-2 py-1.5">Gastos no cartão pessoal</td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={ownerPaid} kind="neg" /></td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={partnerPaid} kind="neg" /></td>
            </tr>
            <tr className="text-zinc-400 border-t border-slate-700/40">
              <td className="px-2 py-1.5">Enviou pro outro</td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={transferOToP} kind="neg" /></td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={transferPToO} kind="neg" /></td>
            </tr>
            <tr className="text-zinc-400">
              <td className="px-2 py-1.5">Recebeu do outro</td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={transferPToO} kind="pos" /></td>
              <td className="px-2 py-1.5 text-right tabular-nums"><Cell v={transferOToP} kind="pos" /></td>
            </tr>
            <tr className="border-t border-slate-700/60 font-semibold text-zinc-200">
              <td className="px-2 py-2">Saldo em mãos</td>
              <td className={cn("px-2 py-2 text-right tabular-nums", ownerInHand >= 0 ? "text-emerald-300" : "text-rose-300")}>
                {ownerInHand < 0 ? `− ${brl(Math.abs(ownerInHand))}` : brl(ownerInHand)}
              </td>
              <td className={cn("px-2 py-2 text-right tabular-nums", partnerInHand >= 0 ? "text-emerald-300" : "text-rose-300")}>
                {partnerInHand < 0 ? `− ${brl(Math.abs(partnerInHand))}` : brl(partnerInHand)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-zinc-500">
        Split {splitPct}/{100 - splitPct} aplicado no lucro · acerto no topo da página.
      </p>
    </div>
  );
}

// ─── BLOCO 4 · Despesas ─────────────────────────────────────────────

const GROUP_META: Record<
  ExpenseGroup,
  { label: string; accent: string; bg: string }
> = {
  infra: { label: "Infraestrutura", accent: "text-blue-300", bg: "bg-blue-500/10" },
  service: { label: "Serviços", accent: "text-cyan-300", bg: "bg-cyan-500/10" },
  other_auto: { label: "Outros", accent: "text-zinc-300", bg: "bg-zinc-500/10" },
  ads: { label: "Ads", accent: "text-orange-300", bg: "bg-orange-500/10" },
  ai: { label: "AI/OpenAI", accent: "text-violet-300", bg: "bg-violet-500/10" },
};

const GROUP_ORDER: ExpenseGroup[] = ["infra", "ads", "ai", "service", "other_auto"];

function ExpensesBlock({
  expenseLines,
  totalAuto,
  metaTax,
}: {
  expenseLines: ExpenseLine[];
  totalAuto: number;
  metaTax: number;
}) {
  const [filter, setFilter] = useState<ExpenseGroup | "all">("all");

  const grouped = useMemo(() => {
    const map = new Map<ExpenseGroup, ExpenseLine[]>();
    for (const line of expenseLines) {
      const arr = map.get(line.group) ?? [];
      arr.push(line);
      map.set(line.group, arr);
    }
    return map;
  }, [expenseLines]);

  const groupTotals: Record<ExpenseGroup, number> = {
    infra: 0, service: 0, other_auto: 0, ads: 0, ai: 0,
  };
  for (const l of expenseLines) groupTotals[l.group] += l.amountBrl;
  groupTotals.ads += metaTax;

  const visibleGroups = filter === "all" ? GROUP_ORDER : ([filter] as ExpenseGroup[]);

  return (
    <div className="rounded-2xl border border-slate-700/60 bg-[#0F172A] p-5">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-rose-400" />
          <h2 className="text-sm font-semibold text-zinc-200">Despesas da empresa</h2>
          <span className="text-[11px] text-zinc-500">({expenseLines.length} itens)</span>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">Total</p>
          <p className="text-xl font-bold text-rose-300 tabular-nums">{brl(totalAuto)}</p>
        </div>
      </div>

      {/* Chips de filtro */}
      <div className="flex items-center gap-1.5 mb-4 flex-wrap">
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
          Todos · {brl(totalAuto)}
        </FilterChip>
        {GROUP_ORDER.map((g) => {
          const total = groupTotals[g];
          if (total <= 0) return null;
          return (
            <FilterChip key={g} active={filter === g} onClick={() => setFilter(g)} accent={GROUP_META[g].accent}>
              {GROUP_META[g].label} · {brl(total)}
            </FilterChip>
          );
        })}
      </div>

      {/* Lista agrupada */}
      <div className="space-y-4">
        {visibleGroups.map((g) => {
          const lines = grouped.get(g);
          if (!lines || lines.length === 0) return null;
          const meta = GROUP_META[g];
          return (
            <div key={g}>
              <div className="flex items-center gap-2 mb-2 pb-1.5 border-b border-slate-700/30">
                <span className={cn("text-[10px] uppercase tracking-wide font-semibold", meta.accent)}>
                  {meta.label}
                </span>
                <span className="text-[10px] text-zinc-500">·</span>
                <span className="text-[11px] text-zinc-400 tabular-nums">{brl(groupTotals[g])}</span>
              </div>
              <div>
                {lines.map((line) => (
                  <ExpenseRow key={line.id} line={line} />
                ))}
                {g === "ads" && metaTax > 0 && (
                  <div className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-[11px] text-zinc-500 italic">
                    <span className="w-20 tabular-nums">—</span>
                    <span className="flex-1">Imposto Meta (13% sobre {brl(groupTotals.ads - metaTax)})</span>
                    <span className="tabular-nums">+ {brl(metaTax)}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {expenseLines.length === 0 && (
          <p className="text-xs text-zinc-500 text-center py-6">Nenhuma despesa no período.</p>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-700/30 flex items-start gap-2 text-[11px] text-zinc-500">
        <Info className="w-3.5 h-3.5 text-primary-400 flex-shrink-0 mt-0.5" />
        <p>
          Todas as despesas saem do seu cartão (centralizado). Para alterar, edite em{" "}
          <Link href="/admin/costs" className="text-primary-400 hover:underline">/admin/costs</Link> ou{" "}
          <Link href="/admin/revenue" className="text-primary-400 hover:underline">/admin/revenue</Link>.
        </p>
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  accent,
  children,
}: {
  active: boolean;
  onClick: () => void;
  accent?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors border",
        active
          ? cn("border-primary-500/60 bg-primary-500/15", accent ?? "text-primary-200")
          : "border-slate-700/50 bg-[#0B0F1A] text-zinc-400 hover:border-slate-600/60",
      )}
    >
      {children}
    </button>
  );
}

function ExpenseRow({ line }: { line: ExpenseLine }) {
  return (
    <div className="flex items-center gap-3 rounded-lg px-3 py-1.5 hover:bg-zinc-800/30 transition-colors">
      <div className="text-[10px] text-zinc-500 tabular-nums w-20 flex-shrink-0">{line.date}</div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-zinc-200 truncate">{line.description}</p>
        {line.note && <p className="text-[10px] text-zinc-500 truncate">{line.note}</p>}
      </div>
      <div className="text-xs font-semibold text-zinc-200 tabular-nums flex-shrink-0">{brl(line.amountBrl)}</div>
    </div>
  );
}

// ─── BLOCO 4 · Gastos pessoais dos sócios ───────────────────────────

const EXPENSE_CATEGORIES = ["infra", "ads", "ai", "marketing", "ferramentas", "outros"] as const;

function PersonalExpensesBlock({
  entries,
  ownerName,
  partnerName,
  ownerPaid,
  partnerPaid,
  onChanged,
  allEntries,
}: {
  entries: LedgerEntry[];
  ownerName: string;
  partnerName: string;
  ownerPaid: number;
  partnerPaid: number;
  onChanged: (nextEntries: LedgerEntry[]) => void;
  allEntries: LedgerEntry[];
}) {
  const [adding, setAdding] = useState(false);

  const handleDelete = async (id: string) => {
    if (!confirm("Remover este gasto?")) return;
    onChanged(allEntries.filter((e) => e.id !== id)); // otimista
    await fetch(`/api/admin/partnership/entries?id=${id}`, { method: "DELETE" });
  };

  return (
    <div className="rounded-2xl border border-slate-700/60 bg-[#0F172A] p-5">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-fuchsia-400" />
          <h2 className="text-sm font-semibold text-zinc-200">Gastos no cartão pessoal</h2>
          <span className="text-[11px] text-zinc-500">({entries.length})</span>
        </div>
        <button
          onClick={() => setAdding((v) => !v)}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
            adding
              ? "bg-fuchsia-500/20 text-fuchsia-200 ring-1 ring-fuchsia-500/40"
              : "bg-fuchsia-500/10 text-fuchsia-400 hover:bg-fuchsia-500/20",
          )}
        >
          <Plus className="w-3.5 h-3.5" />
          Adicionar gasto
        </button>
      </div>

      {adding && (
        <AddPersonalExpenseForm
          ownerName={ownerName}
          partnerName={partnerName}
          onCancel={() => setAdding(false)}
          onCreated={(created) => {
            setAdding(false);
            onChanged([...created, ...allEntries]);
          }}
        />
      )}

      {/* Resumo: quanto cada um pagou */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="rounded-lg border border-slate-700/40 bg-[#0B0F1A] px-3 py-2">
          <p className="text-[10px] uppercase tracking-wide text-amber-400 capitalize">{ownerName} pagou</p>
          <p className="text-sm font-semibold text-zinc-200 tabular-nums mt-0.5">{brl(ownerPaid)}</p>
        </div>
        <div className="rounded-lg border border-slate-700/40 bg-[#0B0F1A] px-3 py-2">
          <p className="text-[10px] uppercase tracking-wide text-cyan-400 capitalize">{partnerName} pagou</p>
          <p className="text-sm font-semibold text-zinc-200 tabular-nums mt-0.5">{brl(partnerPaid)}</p>
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-6">
          Nenhum gasto registrado. Use &quot;Adicionar gasto&quot; para lançar o que cada um pagou do cartão pessoal.
        </p>
      ) : (
        <div className="space-y-1.5">
          {entries.map((e) => (
            <PersonalExpenseRow
              key={e.id}
              entry={e}
              ownerName={ownerName}
              partnerName={partnerName}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      <div className="mt-4 pt-3 border-t border-slate-700/30 flex items-start gap-2 text-[11px] text-zinc-500">
        <Info className="w-3.5 h-3.5 text-primary-400 flex-shrink-0 mt-0.5" />
        <p>
          Registre aqui o que cada sócio pagou do <strong>cartão pessoal</strong> (gastos ainda não centralizados).
          Gastos divididos entram como uma parte de cada um. Isso alimenta o acerto 50-50 no topo.
        </p>
      </div>
    </div>
  );
}

function PersonalExpenseRow({
  entry,
  ownerName,
  partnerName,
  onDelete,
}: {
  entry: LedgerEntry;
  ownerName: string;
  partnerName: string;
  onDelete: (id: string) => void;
}) {
  const isOwner = entry.type === "expense_owner";
  const who = isOwner ? ownerName : partnerName;
  const color = isOwner ? "text-amber-400 bg-amber-500/10" : "text-cyan-400 bg-cyan-500/10";

  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-700/40 bg-[#0B0F1A] px-3 py-2.5 hover:border-slate-700/70 transition-colors">
      <div className="text-[10px] text-zinc-500 tabular-nums w-20 flex-shrink-0">{entry.date}</div>
      <span className={cn("text-[10px] font-medium px-1.5 py-0.5 rounded capitalize flex-shrink-0", color)}>{who}</span>
      <div className="flex-1 min-w-0 text-xs">
        <span className="text-zinc-200">{entry.description || "Gasto"}</span>
        {entry.category && (
          <span className="text-[10px] text-zinc-500 ml-1.5 px-1.5 py-0.5 rounded bg-zinc-800/60">{entry.category}</span>
        )}
      </div>
      <div className="text-sm font-semibold text-zinc-200 tabular-nums">{brl(entry.amountBrl)}</div>
      <button
        onClick={() => onDelete(entry.id)}
        className="p-1.5 rounded-md hover:bg-red-500/10 text-zinc-500 hover:text-red-400 transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function AddPersonalExpenseForm({
  ownerName,
  partnerName,
  onCancel,
  onCreated,
}: {
  ownerName: string;
  partnerName: string;
  onCancel: () => void;
  onCreated: (created: LedgerEntry[]) => void;
}) {
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [date, setDate] = useState(today());
  const [who, setWho] = useState<ExpenseWho>("owner");
  const [total, setTotal] = useState("");
  const [ownerVal, setOwnerVal] = useState("");
  const [partnerVal, setPartnerVal] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const totalNum = Number(total) || 0;
  const ownerNum = Number(ownerVal) || 0;
  const partnerNum = Number(partnerVal) || 0;
  const splitSum = ownerNum + partnerNum;
  const splitMismatch = who === "split" && totalNum > 0 && Math.abs(splitSum - totalNum) > 0.005;

  const canSubmit =
    !!date &&
    !!description.trim() &&
    (who === "split" ? ownerNum > 0 && partnerNum > 0 : totalNum > 0);

  const postOne = async (type: LedgerType, amountBrl: number): Promise<LedgerEntry> => {
    const res = await fetch("/api/admin/partnership/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, amountBrl, date, description: description.trim(), category }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `HTTP ${res.status}`);
    }
    return (await res.json()) as LedgerEntry;
  };

  const submit = async () => {
    setSubmitting(true);
    setErr(null);
    try {
      const created: LedgerEntry[] = [];
      if (who === "owner") {
        created.push(await postOne("expense_owner", totalNum));
      } else if (who === "partner") {
        created.push(await postOne("expense_partner", totalNum));
      } else {
        // split parcial → um lançamento de cada
        if (ownerNum > 0) created.push(await postOne("expense_owner", ownerNum));
        if (partnerNum > 0) created.push(await postOne("expense_partner", partnerNum));
      }
      onCreated(created);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setSubmitting(false);
    }
  };

  const WhoButton = ({ value, label }: { value: ExpenseWho; label: string }) => (
    <button
      type="button"
      onClick={() => setWho(value)}
      className={cn(
        "flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors border",
        who === value
          ? "border-fuchsia-500/60 bg-fuchsia-500/15 text-fuchsia-200"
          : "border-slate-700/50 bg-[#0B0F1A] text-zinc-400 hover:border-slate-600/60",
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/5 p-4 mb-4 space-y-3">
      <p className="text-[11px] uppercase tracking-wide text-zinc-300 font-semibold">Novo gasto pessoal</p>

      <div>
        <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">Descrição</label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          autoFocus
          placeholder="ex: domínio anual, anúncio avulso…"
          className="w-full bg-[#0B0F1A] border border-slate-700/60 text-sm text-zinc-200 px-2.5 py-2 rounded-lg"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">Categoria</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-2 rounded-lg capitalize"
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c} className="capitalize">{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">Data</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-2 rounded-lg"
          />
        </div>
      </div>

      <div>
        <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">Quem pagou?</label>
        <div className="flex items-center gap-2">
          <WhoButton value="owner" label={ownerName} />
          <WhoButton value="partner" label={partnerName} />
          <WhoButton value="split" label="Dividido" />
        </div>
      </div>

      {who === "split" ? (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1 capitalize">{ownerName} pagou (R$)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={ownerVal}
              onChange={(e) => setOwnerVal(e.target.value)}
              className="w-full bg-[#0B0F1A] border border-slate-700/60 text-sm text-zinc-200 px-2.5 py-2 rounded-lg"
              placeholder="0,00"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1 capitalize">{partnerName} pagou (R$)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={partnerVal}
              onChange={(e) => setPartnerVal(e.target.value)}
              className="w-full bg-[#0B0F1A] border border-slate-700/60 text-sm text-zinc-200 px-2.5 py-2 rounded-lg"
              placeholder="0,00"
            />
          </div>
          <p className="col-span-2 text-[10px] text-zinc-500">Total do gasto: {brl(splitSum)}</p>
        </div>
      ) : (
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">Valor (R$)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-sm text-zinc-200 px-2.5 py-2 rounded-lg"
            placeholder="0,00"
          />
        </div>
      )}

      {splitMismatch && (
        <p className="text-[11px] text-amber-400">
          Atenção: a soma ({brl(splitSum)}) não bate com o total informado ({brl(totalNum)}). Cada parte será lançada como está.
        </p>
      )}
      {err && <p className="text-xs text-red-400">{err}</p>}

      <div className="flex items-center justify-end gap-2">
        <button
          onClick={onCancel}
          disabled={submitting}
          className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
        >
          Cancelar
        </button>
        <button
          onClick={submit}
          disabled={!canSubmit || submitting}
          className="px-3 py-1.5 rounded-lg bg-fuchsia-500 text-white text-xs font-medium hover:bg-fuchsia-600 transition-colors disabled:opacity-50"
        >
          {submitting ? "Salvando…" : "Salvar gasto"}
        </button>
      </div>
    </div>
  );
}

// ─── BLOCO 6 · Transferências ───────────────────────────────────────

function TransfersBlock({
  entries,
  ownerName,
  partnerName,
  onCreated,
  onDeleted,
}: {
  entries: LedgerEntry[];
  ownerName: string;
  partnerName: string;
  onCreated: (entry: LedgerEntry) => void;
  onDeleted: (id: string) => void;
}) {
  const [adding, setAdding] = useState<LedgerType | null>(null);

  const totalIn = entries.filter((e) => e.type === "transfer_p_to_o").reduce((a, e) => a + e.amountBrl, 0);
  const totalOut = entries.filter((e) => e.type === "transfer_o_to_p").reduce((a, e) => a + e.amountBrl, 0);

  return (
    <div className="rounded-2xl border border-slate-700/60 bg-[#0F172A] p-5">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="w-4 h-4 text-primary-400" />
          <h2 className="text-sm font-semibold text-zinc-200">Transferências entre vocês</h2>
          <span className="text-[11px] text-zinc-500">({entries.length})</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAdding(adding === "transfer_p_to_o" ? null : "transfer_p_to_o")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
              adding === "transfer_p_to_o"
                ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40"
                : "bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20",
            )}
          >
            <Inbox className="w-3.5 h-3.5" />
            Recebi do {partnerName}
          </button>
          <button
            onClick={() => setAdding(adding === "transfer_o_to_p" ? null : "transfer_o_to_p")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
              adding === "transfer_o_to_p"
                ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40"
                : "bg-amber-500/10 text-amber-400 hover:bg-amber-500/20",
            )}
          >
            <Send className="w-3.5 h-3.5" />
            Enviei pro {partnerName}
          </button>
        </div>
      </div>

      {adding && (
        <AddTransferForm
          type={adding}
          ownerName={ownerName}
          partnerName={partnerName}
          onCancel={() => setAdding(null)}
          onCreated={(entry) => {
            setAdding(null);
            onCreated(entry);
          }}
        />
      )}

      {/* Resumo */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="rounded-lg border border-slate-700/40 bg-[#0B0F1A] px-3 py-2">
          <p className="text-[10px] uppercase tracking-wide text-emerald-400 flex items-center gap-1">
            <Inbox className="w-3 h-3" />
            Recebido de {partnerName}
          </p>
          <p className="text-sm font-semibold text-zinc-200 tabular-nums mt-0.5">{brl(totalIn)}</p>
        </div>
        <div className="rounded-lg border border-slate-700/40 bg-[#0B0F1A] px-3 py-2">
          <p className="text-[10px] uppercase tracking-wide text-amber-400 flex items-center gap-1">
            <Send className="w-3 h-3" />
            Enviado a {partnerName}
          </p>
          <p className="text-sm font-semibold text-zinc-200 tabular-nums mt-0.5">{brl(totalOut)}</p>
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-6">
          Nenhuma transferência ainda. Quando o acerto não estiver zerado, use os botões acima para registrar.
        </p>
      ) : (
        <div className="space-y-1.5">
          {entries.map((e) => (
            <TransferRow key={e.id} entry={e} ownerName={ownerName} partnerName={partnerName} onDeleted={onDeleted} />
          ))}
        </div>
      )}
    </div>
  );
}

function TransferRow({
  entry,
  ownerName,
  partnerName,
  onDeleted,
}: {
  entry: LedgerEntry;
  ownerName: string;
  partnerName: string;
  onDeleted: (id: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const isIncoming = entry.type === "transfer_p_to_o";
  const from = isIncoming ? partnerName : ownerName;
  const to = isIncoming ? ownerName : partnerName;
  const Icon = isIncoming ? Inbox : Send;
  const color = isIncoming ? "text-emerald-400" : "text-amber-400";

  const handleDelete = async () => {
    if (!confirm("Remover esta transferência?")) return;
    setDeleting(true);
    onDeleted(entry.id); // otimista
    try {
      await fetch(`/api/admin/partnership/entries?id=${entry.id}`, { method: "DELETE" });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-700/40 bg-[#0B0F1A] px-3 py-2.5 hover:border-slate-700/70 transition-colors">
      <div className="text-[10px] text-zinc-500 tabular-nums w-20 flex-shrink-0">{entry.date}</div>
      <Icon className={cn("w-3.5 h-3.5 flex-shrink-0", color)} />
      <div className="flex-1 min-w-0 text-xs">
        <span className="text-zinc-300 capitalize">{from}</span>
        <ArrowRight className="w-3 h-3 inline mx-1 text-zinc-600" />
        <span className="text-zinc-300 capitalize">{to}</span>
        {entry.description && <span className="text-zinc-500 ml-2 truncate">— {entry.description}</span>}
        {entry.paymentMethod && (
          <span className="text-[10px] text-zinc-500 ml-1.5 px-1.5 py-0.5 rounded bg-zinc-800/60">
            {entry.paymentMethod}
          </span>
        )}
      </div>
      <div className="text-sm font-semibold text-zinc-200 tabular-nums">{brl(entry.amountBrl)}</div>
      <button
        onClick={handleDelete}
        disabled={deleting}
        className="p-1.5 rounded-md hover:bg-red-500/10 text-zinc-500 hover:text-red-400 transition-colors disabled:opacity-50"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function AddTransferForm({
  type,
  ownerName,
  partnerName,
  onCancel,
  onCreated,
}: {
  type: LedgerType;
  ownerName: string;
  partnerName: string;
  onCancel: () => void;
  onCreated: (entry: LedgerEntry) => void;
}) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [description, setDescription] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const isIncoming = type === "transfer_p_to_o";
  const label = isIncoming ? `${partnerName} → ${ownerName}` : `${ownerName} → ${partnerName}`;
  const canSubmit = Number(amount) > 0 && !!date;

  const submit = async () => {
    setSubmitting(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/partnership/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          amountBrl: Number(amount),
          date,
          description: description || null,
          paymentMethod: paymentMethod || null,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const created = (await res.json()) as LedgerEntry;
      onCreated(created);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={cn(
        "rounded-xl border p-4 mb-4 space-y-3",
        isIncoming ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5",
      )}
    >
      <p className="text-[11px] uppercase tracking-wide text-zinc-300 font-semibold capitalize">{label}</p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">Valor (R$)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-sm text-zinc-200 px-2.5 py-2 rounded-lg"
            placeholder="0,00"
          />
        </div>
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">Data</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-2 rounded-lg"
          />
        </div>
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">Canal</label>
          <input
            type="text"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            placeholder="pix, ted…"
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-2 rounded-lg"
          />
        </div>
      </div>
      <div>
        <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">Observação</label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="ex: acerto de abril"
          className="w-full bg-[#0B0F1A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-2 rounded-lg"
        />
      </div>

      {err && <p className="text-xs text-red-400">{err}</p>}

      <div className="flex items-center justify-end gap-2">
        <button
          onClick={onCancel}
          disabled={submitting}
          className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
        >
          Cancelar
        </button>
        <button
          onClick={submit}
          disabled={!canSubmit || submitting}
          className={cn(
            "px-3 py-1.5 rounded-lg text-white text-xs font-medium transition-colors disabled:opacity-50",
            isIncoming ? "bg-emerald-500 hover:bg-emerald-600" : "bg-amber-500 hover:bg-amber-600",
          )}
        >
          {submitting ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </div>
  );
}

// ─── Settings ────────────────────────────────────────────────────────

function SettingsPanel({ config, onSaved }: { config: PartnershipConfig; onSaved: () => void }) {
  const [partnerEmail, setPartnerEmail] = useState(config.partnerEmail);
  const [startedAt, setStartedAt] = useState(config.startedAt);
  const [userCutoff, setUserCutoff] = useState(config.userCutoff);
  const [splitPct, setSplitPct] = useState(String(config.splitPct));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const dirty = useMemo(
    () =>
      partnerEmail !== config.partnerEmail ||
      startedAt !== config.startedAt ||
      userCutoff !== config.userCutoff ||
      String(splitPct) !== String(config.splitPct),
    [partnerEmail, startedAt, userCutoff, splitPct, config],
  );

  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/partnership/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerEmail, startedAt, userCutoff, splitPct: Number(splitPct) }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-primary-500/30 bg-primary-500/5 p-5 space-y-3">
      <div className="flex items-center gap-2">
        <SettingsIcon className="w-4 h-4 text-primary-400" />
        <h2 className="text-sm font-semibold text-zinc-200">Configuração da sociedade</h2>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">E-mail do sócio</label>
          <input
            type="email"
            value={partnerEmail}
            onChange={(e) => setPartnerEmail(e.target.value)}
            placeholder="socio@exemplo.com"
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-2 rounded-lg"
          />
        </div>
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">
            Split do sócio (%)
            <Percent className="inline w-3 h-3 ml-1" />
          </label>
          <input
            type="number"
            min="0"
            max="100"
            step="0.1"
            value={splitPct}
            onChange={(e) => setSplitPct(e.target.value)}
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-2 rounded-lg"
          />
        </div>
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">
            Início da sociedade (cutoff de despesas)
          </label>
          <input
            type="date"
            value={startedAt}
            onChange={(e) => setStartedAt(e.target.value)}
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-2 rounded-lg"
          />
        </div>
        <div>
          <label className="text-[10px] uppercase tracking-wide text-zinc-500 block mb-1">
            Cutoff de usuários elegíveis
          </label>
          <input
            type="date"
            value={userCutoff}
            onChange={(e) => setUserCutoff(e.target.value)}
            className="w-full bg-[#0B0F1A] border border-slate-700/60 text-xs text-zinc-200 px-2.5 py-2 rounded-lg"
          />
        </div>
      </div>
      {err && <p className="text-xs text-red-400">{err}</p>}
      <div className="flex items-center justify-end gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-3 h-3 text-zinc-500" />
          <Link href="/admin/costs" className="text-[11px] text-primary-400 hover:underline">
            /admin/costs
          </Link>
          <Filter className="w-3 h-3 text-zinc-500" />
          <Link href="/admin/revenue" className="text-[11px] text-primary-400 hover:underline">
            /admin/revenue
          </Link>
        </div>
        <button
          onClick={save}
          disabled={!dirty || saving}
          className="px-3 py-1.5 rounded-lg bg-primary-500 text-white text-xs font-medium hover:bg-primary-600 transition-colors disabled:opacity-50"
        >
          {saving ? "Salvando…" : "Salvar configurações"}
        </button>
      </div>
    </div>
  );
}
