import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// ─────────────────────────────────────────────────────────────────────────────
// Partnership (Lucas 50-50):
//
// Premissas:
//   - Receita Stripe cai automaticamente na conta do dono.
//   - Despesas automáticas (infra/ads/IA) saem do cartão do dono (centralizado).
//   - Gastos pagos do cartão PESSOAL de cada sócio são registrados no ledger
//     como expense_owner (Tales, dono) / expense_partner (Lucas, sócio). Suportam
//     split parcial: um gasto dividido vira um lançamento de cada tipo.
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
  "expense_owner", // gasto pago do cartão pessoal do dono (Tales — owner = ADMIN_EMAILS[0])
  "expense_partner", // gasto pago do cartão pessoal do sócio (Lucas — partner_email)
] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];

export const PARTNERSHIP_DEFAULTS = {
  partner_email: "",
  // Lucas entrou na sociedade em 25/abr. A partir daí: custos 50/50 e receita 50/50.
  partner_started_at: "2026-04-25",
  // CUTOFF DE RECEITA por DATA DE INÍCIO DO TRIAL (não por User.createdAt): cliente cujo
  // trial começou >= 25/abr entra no pool 50/50; quem começou até 24/abr é carteira
  // exclusiva do owner (Tales), inclusive renovações perpétuas enquanto seguir pagando.
  partner_user_cutoff: "2026-04-25",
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

export type AdPayStatus = "paid" | "partial" | "unpaid";

export type ExpenseLine = {
  id: string;
  source: "manual_cost" | "ad_spend" | "ai_usage";
  group: ExpenseGroup;
  description: string;
  category: string | null;
  date: string;
  amountBrl: number;
  note: string | null;
  // Apenas para source === "ad_spend": status de cobrança na Meta (derivado do balance, FIFO reverso).
  payStatus?: AdPayStatus;
  paidBrl?: number;
  unpaidBrl?: number;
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
    adSpendBrl: number;       // spend total (competência) — base do lucro/divisão
    adSpendPaidBrl: number;   // parte já cobrada pela Meta (saiu do cartão)
    adSpendUnpaidBrl: number; // parte ainda não cobrada (dívida com a Meta)
    metaTaxBrl: number;
    aiCostBrl: number;
    totalBrl: number;
  };

  // Saldo devedor com a Meta (separa ads pago vs. a pagar — dívida 50-50).
  // balanceBrl/capturedAt vêm do snapshot mais recente dentro do período (null se não houver).
  metaPayable: {
    balanceBrl: number | null;
    capturedAt: string | null;
    paidBrl: number;       // spend já cobrado
    unpaidBrl: number;     // spend a cobrar (clampado ao período)
    taxUnpaidBrl: number;  // imposto Meta (13%) sobre a parte a pagar
    totalUnpaidBrl: number; // unpaid + taxUnpaid (dívida total que ainda vai sair do caixa)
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

  // Quebra mês a mês (receita + custos + resultado) dentro do período
  monthly: MonthlyBreakdown[];
};

export type MonthlyBreakdown = {
  month: string; // 'YYYY-MM'
  // receita
  grossBrl: number;
  stripeFeesBrl: number;
  refundsBrl: number;
  revenueNetBrl: number;
  // custos por grupo (adsBrl já inclui o imposto Meta de 13%)
  infraBrl: number;
  adsBrl: number;
  aiBrl: number;
  serviceBrl: number;
  otherBrl: number;
  autoTotalBrl: number;
  // cartão pessoal de cada sócio
  ownerPaidBrl: number;
  partnerPaidBrl: number;
  costTotalBrl: number; // autoTotal + ownerPaid + partnerPaid
  // resultado
  profitBrl: number; // revenueNet − costTotal
};

// Visão "negócio completo" (all-time): toda a receita de todos os clientes e todos
// os custos, SEM o piso de início da sociedade e SEM o filtro de elegibilidade.
// As abas pessoais (Tales/Lucas) são derivadas da diferença entre esta visão e a
// da sociedade (divisível): exclusivo do Tales = negócio − divisível.
export type BusinessOverview = {
  since: string | null; // null = desde o início do negócio (all-time)
  until: string;
  payingCustomers: number;
  revenue: {
    grossBrl: number;
    stripeFeesBrl: number;
    refundsBrl: number;
    netBrl: number;
  };
  costs: {
    manualCostBrl: number;
    adSpendBrl: number;
    metaTaxBrl: number;
    aiCostBrl: number;
    autoBrl: number; // manual + ads + imposto Meta + IA (custos automáticos)
    personalBrl: number; // gastos do cartão pessoal de cada sócio (ledger)
    totalBrl: number; // auto + pessoal
  };
  profit: number; // receita líquida − custos totais
  monthly: MonthlyBreakdown[];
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
  fetchFn: (params: { starting_after?: string; limit: number; created?: { gte?: number; lte?: number }; status?: "all" }) => Promise<{
    data: T[];
    has_more: boolean;
  }>,
  baseParams: { limit: number; created?: { gte?: number; lte?: number }; status?: "all" },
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
  // Cutoff de elegibilidade por início de trial, fixado em BRT (UTC-3) p/ independer do TZ do servidor.
  const trialCutoffUnix = Math.floor(new Date(`${config.userCutoff}T00:00:00-03:00`).getTime() / 1000);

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
  const [manualOneTimeRows, manualRecurringRows, adSpendRows, aiCostAgg, aiByType, aiByMonthType, ledgerRows, balanceSnapshot] = await Promise.all([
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
    // AI por mês×tipo (para a quebra mensal — createdAt é DateTime)
    prisma.$queryRaw<{ month: string; type: string; cents: number; cnt: number }[]>(
      Prisma.sql`
        SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS month,
               "type"::text AS type,
               SUM("costCents")::float8 AS cents,
               COUNT(*)::int AS cnt
        FROM "AiUsageLog"
        WHERE "createdAt" >= ${since}
          ${until ? Prisma.sql`AND "createdAt" <= ${until}` : Prisma.empty}
        GROUP BY 1, 2
      `,
    ),
    prisma.partnershipLedger.findMany({ where: { date: dateStringFilter }, orderBy: { date: "desc" } }),
    // Snapshot de balance mais recente até o fim do período (saldo devedor com a Meta naquele momento)
    prisma.metaBalanceSnapshot.findFirst({
      where: { platform: "facebook", capturedAt: { lte: untilEffective } },
      orderBy: { capturedAt: "desc" },
    }),
  ]);

  const proratedRecurring = prorateRecurringCosts(manualRecurringRows, since, untilEffective);

  const manualOneTimeBrl = manualOneTimeRows.reduce((a, r) => a + r.costCents / 100, 0);
  const manualRecurringBrl = proratedRecurring.reduce((a, r) => a + r.proratedBrl, 0);
  const manualCostBrl = manualOneTimeBrl + manualRecurringBrl;
  const adSpendBrl = adSpendRows.reduce((a, r) => a + r.amountBrl, 0);
  const metaTaxBrl = adSpendBrl * META_TAX_RATE;
  const aiCostBrl = ((aiCostAgg._sum.costCents ?? 0) / 100) * OPENAI_USD_TO_BRL;
  const autoExpensesTotal = manualCostBrl + adSpendBrl + metaTaxBrl + aiCostBrl;

  // ── Ads: pago vs. a pagar (regime de caixa) ──
  // O `balance` da Meta é o spend que já rodou mas ainda não foi cobrado. Como a
  // Meta cobra do mais antigo pro mais novo, o "a pagar" são os dias mais recentes.
  // Clampamos ao total do período para o caso de o balance incluir spend anterior ao filtro.
  const adSpendUnpaidBrl = balanceSnapshot
    ? Math.min(balanceSnapshot.balanceBrl, adSpendBrl)
    : 0;
  const adSpendPaidBrl = adSpendBrl - adSpendUnpaidBrl;
  const metaTaxUnpaidBrl = adSpendUnpaidBrl * META_TAX_RATE;
  // Status por dia (FIFO reverso): consome o "a pagar" das linhas mais recentes.
  const adPayStatus = balanceSnapshot
    ? computeAdPayStatus(adSpendRows, adSpendUnpaidBrl)
    : new Map<string, { status: AdPayStatus; paidBrl: number; unpaidBrl: number }>();

  // ── Receita elegível (Stripe) ──
  const chargesDateFilter = {
    gte: Math.floor(since.getTime() / 1000),
    ...(until ? { lte: Math.floor(until.getTime() / 1000) } : {}),
  };

  let charges: import("stripe").Stripe.Charge[] = [];
  let refunds: import("stripe").Stripe.Refund[] = [];
  let subs: import("stripe").Stripe.Subscription[] = [];
  try {
    [charges, refunds, subs] = await Promise.all([
      paginateStripeList((p) => stripe.charges.list(p), { limit: 100, created: chargesDateFilter }),
      paginateStripeList((p) => stripe.refunds.list(p), { limit: 100, created: chargesDateFilter }),
      // status:"all" inclui canceladas/expiradas — precisamos do trial mais antigo de CADA cliente.
      paginateStripeList((p) => stripe.subscriptions.list(p), { limit: 100, status: "all" }),
    ]);
  } catch (e) {
    console.error("[partnership] Stripe fetch failed:", e);
  }

  // ── Elegibilidade ancorada na DATA DE INÍCIO DO TRIAL (combinado: Lucas entrou 25/abr) ──
  // Para cada cliente, pega o trial mais antigo (trial_start, ou created da sub sem trial).
  // Cliente com trial >= trialCutoff entra no pool 50/50; quem começou antes (trial até 24/abr)
  // é carteira exclusiva do owner (Tales) — inclusive renovações, pois somamos TODAS as charges
  // do cliente no bucket dele (a charge de renovação carrega o mesmo customerId).
  const firstStartByCust = new Map<string, number>();
  for (const s of subs) {
    const cid = typeof s.customer === "string" ? s.customer : s.customer?.id ?? null;
    if (!cid) continue;
    const start = s.trial_start ?? s.created;
    const prev = firstStartByCust.get(cid);
    if (prev == null || start < prev) firstStartByCust.set(cid, start);
  }
  // Fallback p/ pagantes sem subscription (compra avulsa): usa a 1ª charge succeeded.
  const subCustIds = new Set(firstStartByCust.keys());
  for (const c of charges) {
    if (c.status !== "succeeded") continue;
    const cid = typeof c.customer === "string" ? c.customer : c.customer?.id ?? null;
    if (!cid || subCustIds.has(cid)) continue;
    const prev = firstStartByCust.get(cid);
    if (prev == null || c.created < prev) firstStartByCust.set(cid, c.created);
  }
  const eligibleCustomerIds = new Set<string>();
  for (const [cid, start] of firstStartByCust) {
    if (start >= trialCutoffUnix) eligibleCustomerIds.add(cid);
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

  // ── Quebra mês a mês (receita + custos + resultado) ──
  const months = monthsInRange(since, untilEffective);
  const monthMap = new Map<string, MonthlyBreakdown>();
  const ensureMonth = (month: string): MonthlyBreakdown => {
    let mb = monthMap.get(month);
    if (!mb) {
      mb = {
        month,
        grossBrl: 0, stripeFeesBrl: 0, refundsBrl: 0, revenueNetBrl: 0,
        infraBrl: 0, adsBrl: 0, aiBrl: 0, serviceBrl: 0, otherBrl: 0, autoTotalBrl: 0,
        ownerPaidBrl: 0, partnerPaidBrl: 0, costTotalBrl: 0, profitBrl: 0,
      };
      monthMap.set(month, mb);
    }
    return mb;
  };
  for (const month of months) ensureMonth(month);

  const addManualGroup = (mb: MonthlyBreakdown, category: string, brlv: number) => {
    const grp = MANUAL_COST_GROUP[category] ?? "other_auto";
    if (grp === "infra") mb.infraBrl += brlv;
    else if (grp === "service") mb.serviceBrl += brlv;
    else mb.otherBrl += brlv;
  };

  // Receita (Stripe) por mês do `created`
  for (const c of charges) {
    if (c.status !== "succeeded") continue;
    const cid = typeof c.customer === "string" ? c.customer : c.customer?.id ?? null;
    if (!isEligibleCustomer(cid)) continue;
    const mb = ensureMonth(new Date(c.created * 1000).toISOString().slice(0, 7));
    const amt = c.amount / 100;
    mb.grossBrl += amt;
    mb.stripeFeesBrl += amt * STRIPE_FEE_PCT + STRIPE_FEE_FIXED;
  }
  for (const r of refunds) {
    if (r.status !== "succeeded") continue;
    const chargeId = typeof r.charge === "string" ? r.charge : r.charge?.id ?? null;
    const cid = chargeId ? chargeToCustomer.get(chargeId) ?? null : null;
    if (!isEligibleCustomer(cid)) continue;
    ensureMonth(new Date((r.created ?? 0) * 1000).toISOString().slice(0, 7)).refundsBrl += (r.amount ?? 0) / 100;
  }

  // Custos automáticos por mês
  for (const m of manualOneTimeRows) addManualGroup(ensureMonth(m.date.slice(0, 7)), m.category, m.costCents / 100);
  for (const row of manualRecurringRows) {
    for (const month of months) {
      const v = recurringForMonth(row.date, row.costCents / 100, month, since, untilEffective);
      if (v > 0) addManualGroup(ensureMonth(month), row.category, v);
    }
  }
  for (const a of adSpendRows) ensureMonth(a.date.toISOString().slice(0, 7)).adsBrl += a.amountBrl * (1 + META_TAX_RATE);
  for (const ai of aiByMonthType) ensureMonth(ai.month).aiBrl += (ai.cents / 100) * OPENAI_USD_TO_BRL;

  // Gastos do cartão pessoal de cada sócio por mês
  for (const e of ledgerRows) {
    if (e.type !== "expense_owner" && e.type !== "expense_partner") continue;
    const mb = ensureMonth(e.date.slice(0, 7));
    if (e.type === "expense_owner") mb.ownerPaidBrl += e.amountCents / 100;
    else mb.partnerPaidBrl += e.amountCents / 100;
  }

  const monthly: MonthlyBreakdown[] = [...monthMap.values()]
    .map((mb) => {
      const autoTotal = mb.infraBrl + mb.adsBrl + mb.aiBrl + mb.serviceBrl + mb.otherBrl;
      const costTotal = autoTotal + mb.ownerPaidBrl + mb.partnerPaidBrl;
      const revenueNet = mb.grossBrl - mb.stripeFeesBrl - mb.refundsBrl;
      return {
        month: mb.month,
        grossBrl: round2(mb.grossBrl),
        stripeFeesBrl: round2(mb.stripeFeesBrl),
        refundsBrl: round2(mb.refundsBrl),
        revenueNetBrl: round2(revenueNet),
        infraBrl: round2(mb.infraBrl),
        adsBrl: round2(mb.adsBrl),
        aiBrl: round2(mb.aiBrl),
        serviceBrl: round2(mb.serviceBrl),
        otherBrl: round2(mb.otherBrl),
        autoTotalBrl: round2(autoTotal),
        ownerPaidBrl: round2(mb.ownerPaidBrl),
        partnerPaidBrl: round2(mb.partnerPaidBrl),
        costTotalBrl: round2(costTotal),
        profitBrl: round2(revenueNet - costTotal),
      };
    })
    .sort((a, b) => b.month.localeCompare(a.month));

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
      adSpendPaidBrl: round2(adSpendPaidBrl),
      adSpendUnpaidBrl: round2(adSpendUnpaidBrl),
      metaTaxBrl: round2(metaTaxBrl),
      aiCostBrl: round2(aiCostBrl),
      totalBrl: round2(autoExpensesTotal),
    },
    metaPayable: {
      balanceBrl: balanceSnapshot ? round2(balanceSnapshot.balanceBrl) : null,
      capturedAt: balanceSnapshot ? balanceSnapshot.capturedAt.toISOString() : null,
      paidBrl: round2(adSpendPaidBrl),
      unpaidBrl: round2(adSpendUnpaidBrl),
      taxUnpaidBrl: round2(metaTaxUnpaidBrl),
      totalUnpaidBrl: round2(adSpendUnpaidBrl + metaTaxUnpaidBrl),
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
    expenseLines: buildExpenseLines(manualOneTimeRows, proratedRecurring, adSpendRows, aiByType, sinceISO, adPayStatus),
    monthly,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Negócio completo (all-time) — superconjunto da sociedade.
//
// Diferente de computePartnershipSummary, aqui NÃO há piso em startedAt nem filtro
// de elegibilidade: conta TODA a receita (todos os clientes, inclusive a carteira
// pré-cutoff do Tales) e TODOS os custos. O resultado é o P&L real do negócio.
//
// Como a sociedade é um subconjunto exato desta visão (mesma janela, porém com piso
// + elegibilidade), as abas pessoais derivam por subtração no client:
//   exclusivo (Tales 100%)   = negócio.receita − sociedade.receita
//   custos pré-cutoff (Tales) = negócio.custoAuto − sociedade.custoAuto
//   negócio.lucro = Tales.lucro + Lucas.lucro
// ─────────────────────────────────────────────────────────────────────────────
export async function computeBusinessOverview(period: PartnershipPeriod): Promise<BusinessOverview> {
  const since = period.since; // null = all-time
  const until = period.until;
  const untilEffective = until ?? new Date();
  const untilEffectiveISO = untilEffective.toISOString().slice(0, 10);
  const sinceISO = since ? since.toISOString().slice(0, 10) : null;

  // Para custos recorrentes em janela all-time, o piso de rateio é a própria data
  // de início do custo (epoch faz Math.max(start, 0) = start).
  const prorateSince = since ?? new Date(0);

  const manualDateFilter = sinceISO ? { gte: sinceISO, lte: untilEffectiveISO } : { lte: untilEffectiveISO };
  const adDateFilter = since ? { gte: since, lte: untilEffective } : { lte: untilEffective };
  const ledgerDateFilter = sinceISO ? { gte: sinceISO, lte: untilEffectiveISO } : { lte: untilEffectiveISO };

  const [manualOneTimeRows, manualRecurringRows, adSpendRows, aiByMonth, ledgerRows] = await Promise.all([
    prisma.manualCost.findMany({ where: { recurring: false, date: manualDateFilter }, orderBy: { date: "desc" } }),
    prisma.manualCost.findMany({ where: { recurring: true, date: { lte: untilEffectiveISO } }, orderBy: { date: "asc" } }),
    prisma.adSpend.findMany({ where: { date: adDateFilter }, orderBy: { date: "desc" } }),
    prisma.$queryRaw<{ month: string; cents: number }[]>(
      Prisma.sql`
        SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS month,
               SUM("costCents")::float8 AS cents
        FROM "AiUsageLog"
        WHERE "createdAt" <= ${untilEffective}
          ${since ? Prisma.sql`AND "createdAt" >= ${since}` : Prisma.empty}
        GROUP BY 1
      `,
    ),
    prisma.partnershipLedger.findMany({
      where: { type: { in: ["expense_owner", "expense_partner"] }, date: ledgerDateFilter },
      orderBy: { date: "desc" },
    }),
  ]);

  const proratedRecurring = prorateRecurringCosts(manualRecurringRows, prorateSince, untilEffective);

  const manualOneTimeBrl = manualOneTimeRows.reduce((a, r) => a + r.costCents / 100, 0);
  const manualRecurringBrl = proratedRecurring.reduce((a, r) => a + r.proratedBrl, 0);
  const manualCostBrl = manualOneTimeBrl + manualRecurringBrl;
  const adSpendBrl = adSpendRows.reduce((a, r) => a + r.amountBrl, 0);
  const metaTaxBrl = adSpendBrl * META_TAX_RATE;
  const aiCostBrl = (aiByMonth.reduce((a, r) => a + r.cents, 0) / 100) * OPENAI_USD_TO_BRL;
  const autoBrl = manualCostBrl + adSpendBrl + metaTaxBrl + aiCostBrl;

  let ownerPaid = 0;
  let partnerPaid = 0;
  for (const e of ledgerRows) {
    const v = e.amountCents / 100;
    if (e.type === "expense_owner") ownerPaid += v;
    else partnerPaid += v;
  }
  const personalBrl = ownerPaid + partnerPaid;
  const totalCosts = autoBrl + personalBrl;

  // ── Receita: TODAS as charges succeeded, sem filtro de elegibilidade ──
  const chargesDateFilter: { gte?: number; lte?: number } = {};
  if (since) chargesDateFilter.gte = Math.floor(since.getTime() / 1000);
  if (until) chargesDateFilter.lte = Math.floor(until.getTime() / 1000);
  const createdParam = Object.keys(chargesDateFilter).length ? chargesDateFilter : undefined;

  let charges: import("stripe").Stripe.Charge[] = [];
  let refunds: import("stripe").Stripe.Refund[] = [];
  try {
    [charges, refunds] = await Promise.all([
      paginateStripeList((p) => stripe.charges.list(p), { limit: 100, created: createdParam }),
      paginateStripeList((p) => stripe.refunds.list(p), { limit: 100, created: createdParam }),
    ]);
  } catch (e) {
    console.error("[business-overview] Stripe fetch failed:", e);
  }

  let grossBrl = 0;
  let stripeFeesBrl = 0;
  const payingCustomers = new Set<string>();
  for (const c of charges) {
    if (c.status !== "succeeded") continue;
    const amt = c.amount / 100;
    grossBrl += amt;
    stripeFeesBrl += amt * STRIPE_FEE_PCT + STRIPE_FEE_FIXED;
    const cid = typeof c.customer === "string" ? c.customer : c.customer?.id ?? null;
    if (cid) payingCustomers.add(cid);
  }
  let refundsBrl = 0;
  for (const r of refunds) {
    if (r.status !== "succeeded") continue;
    refundsBrl += (r.amount ?? 0) / 100;
  }
  const netRevenue = grossBrl - stripeFeesBrl - refundsBrl;
  const profit = netRevenue - totalCosts;

  // ── Quebra mês a mês (P&L completo) ──
  let earliestMs = untilEffective.getTime();
  for (const c of charges) if (c.status === "succeeded") earliestMs = Math.min(earliestMs, c.created * 1000);
  for (const m of manualOneTimeRows) earliestMs = Math.min(earliestMs, Date.parse(`${m.date}T00:00:00Z`));
  for (const r of manualRecurringRows) earliestMs = Math.min(earliestMs, Date.parse(`${r.date}T00:00:00Z`));
  for (const a of adSpendRows) earliestMs = Math.min(earliestMs, a.date.getTime());
  const monthsStart = since ?? new Date(earliestMs);
  const months = monthsInRange(monthsStart, untilEffective);

  const monthMap = new Map<string, MonthlyBreakdown>();
  const ensureMonth = (month: string): MonthlyBreakdown => {
    let mb = monthMap.get(month);
    if (!mb) {
      mb = {
        month,
        grossBrl: 0, stripeFeesBrl: 0, refundsBrl: 0, revenueNetBrl: 0,
        infraBrl: 0, adsBrl: 0, aiBrl: 0, serviceBrl: 0, otherBrl: 0, autoTotalBrl: 0,
        ownerPaidBrl: 0, partnerPaidBrl: 0, costTotalBrl: 0, profitBrl: 0,
      };
      monthMap.set(month, mb);
    }
    return mb;
  };
  for (const month of months) ensureMonth(month);

  const addManualGroup = (mb: MonthlyBreakdown, category: string, brlv: number) => {
    const grp = MANUAL_COST_GROUP[category] ?? "other_auto";
    if (grp === "infra") mb.infraBrl += brlv;
    else if (grp === "service") mb.serviceBrl += brlv;
    else mb.otherBrl += brlv;
  };

  for (const c of charges) {
    if (c.status !== "succeeded") continue;
    const mb = ensureMonth(new Date(c.created * 1000).toISOString().slice(0, 7));
    const amt = c.amount / 100;
    mb.grossBrl += amt;
    mb.stripeFeesBrl += amt * STRIPE_FEE_PCT + STRIPE_FEE_FIXED;
  }
  for (const r of refunds) {
    if (r.status !== "succeeded") continue;
    ensureMonth(new Date((r.created ?? 0) * 1000).toISOString().slice(0, 7)).refundsBrl += (r.amount ?? 0) / 100;
  }
  for (const m of manualOneTimeRows) addManualGroup(ensureMonth(m.date.slice(0, 7)), m.category, m.costCents / 100);
  for (const row of manualRecurringRows) {
    for (const month of months) {
      const v = recurringForMonth(row.date, row.costCents / 100, month, prorateSince, untilEffective);
      if (v > 0) addManualGroup(ensureMonth(month), row.category, v);
    }
  }
  for (const a of adSpendRows) ensureMonth(a.date.toISOString().slice(0, 7)).adsBrl += a.amountBrl * (1 + META_TAX_RATE);
  for (const ai of aiByMonth) ensureMonth(ai.month).aiBrl += (ai.cents / 100) * OPENAI_USD_TO_BRL;
  for (const e of ledgerRows) {
    const mb = ensureMonth(e.date.slice(0, 7));
    if (e.type === "expense_owner") mb.ownerPaidBrl += e.amountCents / 100;
    else mb.partnerPaidBrl += e.amountCents / 100;
  }

  const monthly: MonthlyBreakdown[] = [...monthMap.values()]
    .map((mb) => {
      const autoTotal = mb.infraBrl + mb.adsBrl + mb.aiBrl + mb.serviceBrl + mb.otherBrl;
      const costTotal = autoTotal + mb.ownerPaidBrl + mb.partnerPaidBrl;
      const revenueNet = mb.grossBrl - mb.stripeFeesBrl - mb.refundsBrl;
      return {
        month: mb.month,
        grossBrl: round2(mb.grossBrl),
        stripeFeesBrl: round2(mb.stripeFeesBrl),
        refundsBrl: round2(mb.refundsBrl),
        revenueNetBrl: round2(revenueNet),
        infraBrl: round2(mb.infraBrl),
        adsBrl: round2(mb.adsBrl),
        aiBrl: round2(mb.aiBrl),
        serviceBrl: round2(mb.serviceBrl),
        otherBrl: round2(mb.otherBrl),
        autoTotalBrl: round2(autoTotal),
        ownerPaidBrl: round2(mb.ownerPaidBrl),
        partnerPaidBrl: round2(mb.partnerPaidBrl),
        costTotalBrl: round2(costTotal),
        profitBrl: round2(revenueNet - costTotal),
      };
    })
    .sort((a, b) => b.month.localeCompare(a.month));

  return {
    since: sinceISO,
    until: untilEffectiveISO,
    payingCustomers: payingCustomers.size,
    revenue: {
      grossBrl: round2(grossBrl),
      stripeFeesBrl: round2(stripeFeesBrl),
      refundsBrl: round2(refundsBrl),
      netBrl: round2(netRevenue),
    },
    costs: {
      manualCostBrl: round2(manualCostBrl),
      adSpendBrl: round2(adSpendBrl),
      metaTaxBrl: round2(metaTaxBrl),
      aiCostBrl: round2(aiCostBrl),
      autoBrl: round2(autoBrl),
      personalBrl: round2(personalBrl),
      totalBrl: round2(totalCosts),
    },
    profit: round2(profit),
    monthly,
  };
}

// Lista de meses 'YYYY-MM' entre since e untilEffective (inclusive)
function monthsInRange(since: Date, untilEffective: Date): string[] {
  const out: string[] = [];
  let y = since.getUTCFullYear();
  let m = since.getUTCMonth(); // 0-based
  const endY = untilEffective.getUTCFullYear();
  const endM = untilEffective.getUTCMonth();
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m + 1).padStart(2, "0")}`);
    if (++m > 11) { m = 0; y++; }
  }
  return out;
}

// Valor de um custo recorrente rateado dentro de um mês específico (dias no range / 30)
function recurringForMonth(
  costDate: string,
  monthlyBrl: number,
  monthKey: string,
  since: Date,
  untilEffective: Date,
): number {
  const [y, m] = monthKey.split("-").map(Number);
  const monthStart = Date.UTC(y, m - 1, 1, 0, 0, 0);
  const monthEnd = Date.UTC(y, m, 0, 23, 59, 59); // último dia do mês
  const costStart = new Date(`${costDate}T00:00:00Z`).getTime();
  const lo = Math.max(monthStart, costStart, since.getTime());
  const hi = Math.min(monthEnd, untilEffective.getTime());
  if (hi < lo) return 0;
  const days = Math.floor((hi - lo) / 86400000) + 1;
  if (days <= 0) return 0;
  return monthlyBrl * (days / 30);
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

// FIFO reverso: dado o total "a pagar", marca cada dia de spend como pago/parcial/a pagar.
// `rows` deve vir ordenado do mais recente pro mais antigo (a Meta cobra os mais antigos primeiro).
function computeAdPayStatus(
  rows: { id: string; amountBrl: number }[],
  unpaidTotal: number,
): Map<string, { status: AdPayStatus; paidBrl: number; unpaidBrl: number }> {
  const out = new Map<string, { status: AdPayStatus; paidBrl: number; unpaidBrl: number }>();
  let remaining = unpaidTotal;
  for (const r of rows) {
    if (remaining <= 0.005) {
      out.set(r.id, { status: "paid", paidBrl: round2(r.amountBrl), unpaidBrl: 0 });
    } else if (r.amountBrl <= remaining + 0.005) {
      out.set(r.id, { status: "unpaid", paidBrl: 0, unpaidBrl: round2(r.amountBrl) });
      remaining -= r.amountBrl;
    } else {
      out.set(r.id, {
        status: "partial",
        paidBrl: round2(r.amountBrl - remaining),
        unpaidBrl: round2(remaining),
      });
      remaining = 0;
    }
  }
  return out;
}

function buildExpenseLines(
  manualOneTime: { id: string; description: string; category: string; costCents: number; date: string }[],
  recurring: ProratedRecurring[],
  adSpends: { id: string; date: Date; platform: string; amountBrl: number; notes: string | null }[],
  aiByType: AiGroupRow[],
  fallbackDate: string,
  adPayStatus: Map<string, { status: AdPayStatus; paidBrl: number; unpaidBrl: number }>,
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
    const pay = adPayStatus.get(a.id);
    lines.push({
      id: `ad:${a.id}`,
      source: "ad_spend",
      group: "ads",
      description: `Ads · ${a.platform}`,
      category: a.platform,
      date: dateStr,
      amountBrl: round2(amount),
      note: `+ ${round2(taxed)} imposto (13%)${a.notes ? ` — ${a.notes}` : ""}`,
      payStatus: pay?.status,
      paidBrl: pay ? pay.paidBrl : undefined,
      unpaidBrl: pay ? pay.unpaidBrl : undefined,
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
