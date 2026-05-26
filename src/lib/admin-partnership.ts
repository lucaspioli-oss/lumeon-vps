import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// ─────────────────────────────────────────────────────────────────────────────
// Partnership (Lucas 50-50):
//
// Premissas:
//   - Receita Stripe cai automaticamente na conta do dono.
//   - Despesas automáticas (infra/ads/IA) saem do cartão do dono (centralizado).
//   - Gastos pagos do cartão PESSOAL de cada sócio são registrados no ledger
//     como expense_owner (Lucas) / expense_partner (Tales). Suportam split
//     parcial: um gasto dividido vira um lançamento de cada tipo.
//   - Os sócios usam transferências (transfer_*) para acertar contas.
//
// Fórmulas (ownerPaid/partnerPaid = somas dos gastos pessoais de cada um):
//   ownerInHand   = revenue − autoExpenses − ownerPaid − transferOToP + transferPToO
//   partnerInHand = transferOToP − transferPToO − partnerPaid
//   profit        = revenue − autoExpenses − ownerPaid − partnerPaid
//   targetEach    = profit * splitPct  (parte do sócio)
//   ownerTarget   = profit − targetEach
//   ownerDebtToPartner = ownerInHand − ownerTarget
//     > 0 → owner deve transferir ao partner
//     < 0 → partner deve devolver ao owner
// ─────────────────────────────────────────────────────────────────────────────

const STRIPE_FEE_PCT = 0.034;
const STRIPE_FEE_FIXED = 0.6;
const META_TAX_RATE = 0.13;
const OPENAI_USD_TO_BRL = 5.8;

export const LEDGER_TYPES = [
  "transfer_o_to_p",
  "transfer_p_to_o",
  "expense_owner", // gasto pago do cartão pessoal do dono (Lucas)
  "expense_partner", // gasto pago do cartão pessoal do sócio (Tales)
] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];

export const PARTNERSHIP_DEFAULTS = {
  partner_email: "",
  partner_started_at: "2026-04-27",
  partner_user_cutoff: "2026-05-04",
  partner_split_pct: "50",
} as const;

export type PartnershipConfig = {
  partnerEmail: string;
  startedAt: string;
  userCutoff: string;
  splitPct: number;
};

export type LedgerEntryDTO = {
  id: string;
  type: LedgerType;
  amountBrl: number;
  date: string;
  description: string | null;
  category: string | null;
  paymentMethod: string | null;
  createdAt: string;
};

export type ExpenseGroup = "infra" | "service" | "other_auto" | "ads" | "ai";

export type ExpenseLine = {
  id: string;
  source: "manual_cost" | "ad_spend" | "ai_usage";
  group: ExpenseGroup;
  description: string;
  category: string | null;
  date: string;
  amountBrl: number;
  note: string | null;
};

const MANUAL_COST_GROUP: Record<string, ExpenseGroup> = {
  vps: "infra",
  domain: "infra",
  database: "infra",
  storage: "infra",
  service: "service",
  other: "other_auto",
};

export type PartnershipSummary = {
  config: PartnershipConfig;
  ownerEmail: string;
  eligibleUserCount: number;

  // Receita líquida elegível (Stripe, automático)
  revenue: {
    grossBrl: number;
    stripeFeesBrl: number;
    refundsBrl: number;
    netBrl: number;
  };

  // Despesas "auto" — debitadas do dono
  autoExpenses: {
    manualCostBrl: number;
    adSpendBrl: number;
    metaTaxBrl: number;
    aiCostBrl: number;
    totalBrl: number;
  };

  // Totais de transferências entre sócios
  ledger: {
    transferOToPBrl: number;
    transferPToOBrl: number;
  };

  // Gastos pagos do cartão pessoal de cada sócio (para o acerto)
  personalExpenses: {
    ownerPaidBrl: number;
    partnerPaidBrl: number;
    totalBrl: number;
  };

  // Posição de cada sócio
  profit: number;            // lucro total acumulado
  targetEach: number;        // 50% do lucro
  ownerInHand: number;       // o que o dono tem em mãos relacionado à empresa
  partnerInHand: number;     // o que o sócio tem em mãos relacionado à empresa
  ownerToReceive: number;    // saldo que o dono ainda tem direito a (= targetEach - ownerInHand quando negativo)
  partnerToReceive: number;  // saldo que o sócio ainda tem direito a (= targetEach - partnerInHand)

  // Saldo entre eles (acerto direto)
  ownerDebtToPartner: number; // positivo: dono deve transferir; negativo: sócio deve devolver

  entries: LedgerEntryDTO[];
  expenseLines: ExpenseLine[]; // todas as despesas individualizadas (infra, ads, AI, cartões)
};

const round2 = (n: number) => Math.round(n * 100) / 100;

function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function getOwnerEmail(): string {
  return getAdminEmails()[0] || "";
}

export async function loadPartnershipConfig(): Promise<PartnershipConfig> {
  const rows = await prisma.adminConfig.findMany({
    where: { key: { in: Object.keys(PARTNERSHIP_DEFAULTS) } },
  });
  const map = new Map(rows.map((r) => [r.key, r.value] as const));
  return {
    partnerEmail: (map.get("partner_email") ?? PARTNERSHIP_DEFAULTS.partner_email).toLowerCase(),
    startedAt: map.get("partner_started_at") ?? PARTNERSHIP_DEFAULTS.partner_started_at,
    userCutoff: map.get("partner_user_cutoff") ?? PARTNERSHIP_DEFAULTS.partner_user_cutoff,
    splitPct: Number(map.get("partner_split_pct") ?? PARTNERSHIP_DEFAULTS.partner_split_pct),
  };
}

export async function savePartnershipConfig(patch: Partial<PartnershipConfig>): Promise<PartnershipConfig> {
  const entries: Array<[string, string]> = [];
  if (patch.partnerEmail !== undefined) entries.push(["partner_email", patch.partnerEmail.trim().toLowerCase()]);
  if (patch.startedAt !== undefined) entries.push(["partner_started_at", patch.startedAt]);
  if (patch.userCutoff !== undefined) entries.push(["partner_user_cutoff", patch.userCutoff]);
  if (patch.splitPct !== undefined) entries.push(["partner_split_pct", String(patch.splitPct)]);

  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.adminConfig.upsert({ where: { key }, create: { key, value }, update: { value } }),
    ),
  );
  return loadPartnershipConfig();
}

async function paginateStripeList<T extends { id: string }>(
  fetchFn: (params: { starting_after?: string; limit: number; created?: { gte: number; lte?: number } }) => Promise<{
    data: T[];
    has_more: boolean;
  }>,
  baseParams: { limit: number; created?: { gte: number; lte?: number } },
): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 50; i++) {
    const page = await fetchFn({ ...baseParams, starting_after: cursor });
    out.push(...page.data);
    if (!page.has_more || page.data.length === 0) break;
    cursor = page.data[page.data.length - 1].id;
  }
  return out;
}

export type PartnershipPeriod = { since: Date | null; until: Date | null };

export async function computePartnershipSummary(period: PartnershipPeriod): Promise<PartnershipSummary> {
  const config = await loadPartnershipConfig();
  const ownerEmail = getOwnerEmail();

  const startedAtDate = new Date(`${config.startedAt}T00:00:00`);
  const userCutoffDate = new Date(`${config.userCutoff}T00:00:00`);

  const sinceBase = period.since ?? startedAtDate;
  const since = sinceBase.getTime() < startedAtDate.getTime() ? startedAtDate : sinceBase;
  const until = period.until;

  // ── Janela em string ISO (para tabelas com `date String`) ──
  const sinceISO = since.toISOString().slice(0, 10);
  const untilISO = until ? until.toISOString().slice(0, 10) : null;
  const dateStringFilter: { gte: string; lte?: string } = { gte: sinceISO };
  if (untilISO) dateStringFilter.lte = untilISO;

  const adSpendDateFilter: { gte: Date; lte?: Date } = { gte: since };
  if (until) adSpendDateFilter.lte = until;

  const aiDateFilter = until ? { gte: since, lte: until } : { gte: since };
  const untilEffective = until ?? new Date();
  const untilEffectiveISO = untilEffective.toISOString().slice(0, 10);
  const [manualOneTimeRows, manualRecurringRows, adSpendRows, aiCostAgg, aiByType, eligibleUsers, ledgerRows] = await Promise.all([
    prisma.manualCost.findMany({
      where: { recurring: false, date: dateStringFilter },
      orderBy: { date: "desc" },
    }),
    prisma.manualCost.findMany({
      where: { recurring: true, date: { lte: untilEffectiveISO } },
      orderBy: { date: "asc" },
    }),
    prisma.adSpend.findMany({ where: { date: adSpendDateFilter }, orderBy: { date: "desc" } }),
    prisma.aiUsageLog.aggregate({
      where: { createdAt: aiDateFilter },
      _sum: { costCents: true },
    }),
    prisma.aiUsageLog.groupBy({
      by: ["type"],
      where: { createdAt: aiDateFilter },
      _sum: { costCents: true },
      _count: { _all: true },
    }),
    prisma.user.findMany({
      where: { createdAt: { gte: userCutoffDate }, stripeCustomerId: { not: null } },
      select: { stripeCustomerId: true },
    }),
    prisma.partnershipLedger.findMany({ where: { date: dateStringFilter }, orderBy: { date: "desc" } }),
  ]);

  const eligibleCustomerIds = new Set(
    eligibleUsers.map((u) => u.stripeCustomerId).filter((id): id is string => !!id),
  );

  const proratedRecurring = prorateRecurringCosts(manualRecurringRows, since, untilEffective);

  const manualOneTimeBrl = manualOneTimeRows.reduce((a, r) => a + r.costCents / 100, 0);
  const manualRecurringBrl = proratedRecurring.reduce((a, r) => a + r.proratedBrl, 0);
  const manualCostBrl = manualOneTimeBrl + manualRecurringBrl;
  const adSpendBrl = adSpendRows.reduce((a, r) => a + r.amountBrl, 0);
  const metaTaxBrl = adSpendBrl * META_TAX_RATE;
  const aiCostBrl = ((aiCostAgg._sum.costCents ?? 0) / 100) * OPENAI_USD_TO_BRL;
  const autoExpensesTotal = manualCostBrl + adSpendBrl + metaTaxBrl + aiCostBrl;

  // ── Receita elegível (Stripe) ──
  const chargesDateFilter = {
    gte: Math.floor(since.getTime() / 1000),
    ...(until ? { lte: Math.floor(until.getTime() / 1000) } : {}),
  };

  let charges: import("stripe").Stripe.Charge[] = [];
  let refunds: import("stripe").Stripe.Refund[] = [];
  try {
    [charges, refunds] = await Promise.all([
      paginateStripeList((p) => stripe.charges.list(p), { limit: 100, created: chargesDateFilter }),
      paginateStripeList((p) => stripe.refunds.list(p), { limit: 100, created: chargesDateFilter }),
    ]);
  } catch (e) {
    console.error("[partnership] Stripe fetch failed:", e);
  }

  const isEligibleCustomer = (cid: string | null | undefined) => !!cid && eligibleCustomerIds.has(cid);

  let grossBrl = 0;
  let stripeFeesBrl = 0;
  for (const c of charges) {
    if (c.status !== "succeeded") continue;
    const customerId = typeof c.customer === "string" ? c.customer : c.customer?.id ?? null;
    if (!isEligibleCustomer(customerId)) continue;
    const amountBrl = c.amount / 100;
    grossBrl += amountBrl;
    stripeFeesBrl += amountBrl * STRIPE_FEE_PCT + STRIPE_FEE_FIXED;
  }

  const chargeToCustomer = new Map<string, string | null>();
  for (const c of charges) {
    chargeToCustomer.set(c.id, typeof c.customer === "string" ? c.customer : c.customer?.id ?? null);
  }

  let refundsBrl = 0;
  for (const r of refunds) {
    if (r.status !== "succeeded") continue;
    const chargeId = typeof r.charge === "string" ? r.charge : r.charge?.id ?? null;
    const cid = chargeId ? chargeToCustomer.get(chargeId) ?? null : null;
    if (!isEligibleCustomer(cid)) continue;
    refundsBrl += (r.amount ?? 0) / 100;
  }

  const netRevenue = grossBrl - stripeFeesBrl - refundsBrl;

  // ── Ledger (transferências + gastos pessoais dos sócios) ──
  let transferOToP = 0;
  let transferPToO = 0;
  let ownerPaid = 0;
  let partnerPaid = 0;
  for (const e of ledgerRows) {
    const v = e.amountCents / 100;
    if (e.type === "transfer_o_to_p") transferOToP += v;
    else if (e.type === "transfer_p_to_o") transferPToO += v;
    else if (e.type === "expense_owner") ownerPaid += v;
    else if (e.type === "expense_partner") partnerPaid += v;
  }

  // ── Fórmulas finais ──
  // autoExpenses saem do cartão do dono; ownerPaid/partnerPaid são gastos do
  // cartão pessoal de cada sócio (além dos automáticos).
  const ownerInHand = netRevenue - autoExpensesTotal - ownerPaid - transferOToP + transferPToO;
  const partnerInHand = transferOToP - transferPToO - partnerPaid;
  const profit = netRevenue - autoExpensesTotal - ownerPaid - partnerPaid;
  const targetEach = profit * (config.splitPct / 100);
  const ownerTarget = profit - targetEach;
  const ownerDebtToPartner = ownerInHand - ownerTarget;
  const ownerToReceive = Math.max(0, ownerTarget - ownerInHand);
  const partnerToReceive = Math.max(0, targetEach - partnerInHand);

  return {
    config,
    ownerEmail,
    eligibleUserCount: eligibleCustomerIds.size,
    revenue: {
      grossBrl: round2(grossBrl),
      stripeFeesBrl: round2(stripeFeesBrl),
      refundsBrl: round2(refundsBrl),
      netBrl: round2(netRevenue),
    },
    autoExpenses: {
      manualCostBrl: round2(manualCostBrl),
      adSpendBrl: round2(adSpendBrl),
      metaTaxBrl: round2(metaTaxBrl),
      aiCostBrl: round2(aiCostBrl),
      totalBrl: round2(autoExpensesTotal),
    },
    ledger: {
      transferOToPBrl: round2(transferOToP),
      transferPToOBrl: round2(transferPToO),
    },
    personalExpenses: {
      ownerPaidBrl: round2(ownerPaid),
      partnerPaidBrl: round2(partnerPaid),
      totalBrl: round2(ownerPaid + partnerPaid),
    },
    profit: round2(profit),
    targetEach: round2(targetEach),
    ownerInHand: round2(ownerInHand),
    partnerInHand: round2(partnerInHand),
    ownerToReceive: round2(ownerToReceive),
    partnerToReceive: round2(partnerToReceive),
    ownerDebtToPartner: round2(ownerDebtToPartner),
    entries: ledgerRows.map((e) => ({
      id: e.id,
      type: e.type as LedgerType,
      amountBrl: round2(e.amountCents / 100),
      date: e.date,
      description: e.description,
      category: e.category,
      paymentMethod: e.paymentMethod,
      createdAt: e.createdAt.toISOString(),
    })),
    expenseLines: buildExpenseLines(manualOneTimeRows, proratedRecurring, adSpendRows, aiByType, sinceISO),
  };
}

type AiGroupRow = {
  type: string;
  _sum: { costCents: number | null };
  _count: { _all: number };
};

type ProratedRecurring = {
  id: string;
  description: string;
  category: string;
  date: string;
  monthlyBrl: number;
  proratedBrl: number;
  days: number;
};

function prorateRecurringCosts(
  rows: { id: string; description: string; category: string; costCents: number; date: string }[],
  since: Date,
  untilEffective: Date,
): ProratedRecurring[] {
  const sinceMs = since.getTime();
  const untilMs = untilEffective.getTime();
  const out: ProratedRecurring[] = [];
  for (const r of rows) {
    const startMs = new Date(`${r.date}T00:00:00`).getTime();
    const rangeStart = Math.max(startMs, sinceMs);
    if (rangeStart > untilMs) continue;
    const days = Math.floor((untilMs - rangeStart) / 86400000) + 1;
    if (days <= 0) continue;
    const monthlyBrl = r.costCents / 100;
    const proratedBrl = monthlyBrl * (days / 30);
    out.push({
      id: r.id,
      description: r.description,
      category: r.category,
      date: r.date,
      monthlyBrl,
      proratedBrl,
      days,
    });
  }
  return out;
}

function buildExpenseLines(
  manualOneTime: { id: string; description: string; category: string; costCents: number; date: string }[],
  recurring: ProratedRecurring[],
  adSpends: { id: string; date: Date; platform: string; amountBrl: number; notes: string | null }[],
  aiByType: AiGroupRow[],
  fallbackDate: string,
): ExpenseLine[] {
  const lines: ExpenseLine[] = [];

  for (const m of manualOneTime) {
    lines.push({
      id: `manual:${m.id}`,
      source: "manual_cost",
      group: MANUAL_COST_GROUP[m.category] ?? "other_auto",
      description: m.description,
      category: m.category,
      date: m.date,
      amountBrl: round2(m.costCents / 100),
      note: null,
    });
  }

  for (const r of recurring) {
    lines.push({
      id: `manual:${r.id}`,
      source: "manual_cost",
      group: MANUAL_COST_GROUP[r.category] ?? "other_auto",
      description: r.description,
      category: r.category,
      date: r.date,
      amountBrl: round2(r.proratedBrl),
      note: `Recorrente: R$ ${round2(r.monthlyBrl).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}/mês · rateado ${r.days} dia${r.days === 1 ? "" : "s"}`,
    });
  }

  for (const a of adSpends) {
    const dateStr = a.date.toISOString().slice(0, 10);
    const amount = a.amountBrl;
    const taxed = amount * META_TAX_RATE;
    lines.push({
      id: `ad:${a.id}`,
      source: "ad_spend",
      group: "ads",
      description: `Ads · ${a.platform}`,
      category: a.platform,
      date: dateStr,
      amountBrl: round2(amount),
      note: `+ ${round2(taxed)} imposto (13%)${a.notes ? ` — ${a.notes}` : ""}`,
    });
  }

  for (const ai of aiByType) {
    const usdCents = ai._sum.costCents ?? 0;
    const brl = (usdCents / 100) * OPENAI_USD_TO_BRL;
    if (brl <= 0) continue;
    lines.push({
      id: `ai:${ai.type}`,
      source: "ai_usage",
      group: "ai",
      description: `OpenAI · ${ai.type}`,
      category: ai.type,
      date: fallbackDate,
      amountBrl: round2(brl),
      note: `${ai._count._all.toLocaleString("pt-BR")} chamadas`,
    });
  }

  return lines.sort((a, b) => b.date.localeCompare(a.date));
}

export async function isPartnershipMember(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const lower = email.toLowerCase();
  if (getAdminEmails().includes(lower)) return true;
  const config = await loadPartnershipConfig();
  return !!config.partnerEmail && config.partnerEmail === lower;
}
