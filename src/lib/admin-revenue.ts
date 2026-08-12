import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";

const PLAN_MONTHLY_BRL = { monthly: 29.9, quarterly: 24.9, annual: 19.9 };
const PLAN_INVOICE_BRL = { monthly: 29.9, quarterly: 74.9, annual: 238.8 };
const STRIPE_FEE_PCT = 0.034;
const STRIPE_FEE_FIXED = 0.6;
const META_TAX_RATE = 0.13;

const toBRT = (d: Date) => new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

/**
 * Pagina automaticamente uma listagem do Stripe via cursor `starting_after`.
 * Limite de segurança: 30 páginas (3000 registros) — evita runaway se algo der
 * errado, mas cobre históricos realistas. Aborta cedo se has_more=false.
 */
async function paginateStripeList<T extends { id: string }>(
  fetcher: (params: Record<string, unknown>) => Promise<{ data: T[]; has_more: boolean }>,
  baseParams: Record<string, unknown>,
  maxPages = 30,
): Promise<T[]> {
  const out: T[] = [];
  let starting_after: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const params = { ...baseParams, ...(starting_after ? { starting_after } : {}) };
    const batch = await fetcher(params);
    out.push(...batch.data);
    if (!batch.has_more || batch.data.length === 0) break;
    starting_after = batch.data[batch.data.length - 1].id;
  }
  return out;
}

type ActiveSubMini = { created: number; email: string; hadTrial: boolean };

export interface GlobalRevenue {
  mrr: number;
  arr: number;
  arpu: number;
  totalActive: number;
  totalTrialing: number;
  totalCanceled: number;
  totalRefunded: number;
  planCounts: Record<string, number>;
  subscriptionBreakdown: Array<{
    plan: string; monthlyEquiv: number; unitAmount: number; count: number; isLegacy: boolean;
  }>;
  recurringCosts: Array<{ id: string; description: string; category: string; costCents: number; notes: string | null }>;
  configs: Record<string, string>;
  taxRate: number;
  otherCostsMonthly: number;
  cac: {
    allTimePaid: number;
    allTimeAdSpendBrl: number;
    cacAllTime: number | null;
    paybackAllTime: number | null;
    churnRate: number;
    realChurn: {
      totalPaid: number; churned: number; refunded: number;
      canceledRenewal: number; disputes: number; rate: number;
      avgLifetimeMonths: number | null;
    };
    ltv: number | null;
    ltvChurnUsed: number;
    ltvCacRatio: number | null;
    cacIdeal: number | null;
    paybackIdeal: number | null;
    ltvScenarios: Array<{
      key: string; label: string; churnPct: number;
      ltv: number | null; avgMonths: number; ltvCac: number | null;
      cacIdeal: number | null; paybackIdeal: number | null;
    }>;
    history: Array<{ date: string; cumAds: number; cumSubs: number; cac: number | null }>;
    // Recorte fixo dos últimos 30 dias — independente do filtro de período da UI.
    // Útil pra decisões diárias de mídia, já que o histórico acumulado demora
    // a refletir melhorias recentes (média ponderada carrega o passado).
    last30Days: {
      newPayers: number;
      adSpendBrl: number;     // já inclui imposto Meta (13%)
      cac: number | null;
      payback: number | null; // CAC ÷ ARPU, em meses
    };
  };
  trialFunnel: {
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
    byLpOrigin: Array<{ origin: string; started: number; inTrial: number; converted: number; canceled: number; conversionRate: number | null }>;
    cohortByWeek: Array<{ week: string; started: number; converted: number; inTrial: number; canceled: number; conversionRate: number | null }>;
  };
  // Saídas agrupadas por mês — dá pra bater o olho e ver quantos refunds/chargebacks/cancelamentos
  // aconteceram em cada mês. Cobre todo o histórico (all-time).
  monthlyChurn: Array<{
    month: string;             // YYYY-MM
    refunds: number;           // count
    refundAmount: number;      // BRL
    disputes: number;          // count (lost + needs_response + under_review — não inclui won)
    disputeAmount: number;     // BRL
    canceledRenewal: number;   // users que ativaram cancelamento de renovação no mês
    churnedPaid: number;       // pagantes reais que saíram (refunded + disputed) no mês
  }>;
  // Histograma de retenção por meses cobrados.
  // Para cada cliente, soma os meses pagos efetivamente (descontando refunds proporcionalmente):
  //   monthly = 1 mês/cobrança, quarterly = 3 meses, annual = 12 meses
  //   meses efetivos = floor((amount − amount_refunded) / amount × meses_do_plano)
  // Permite ver "dos pagantes, quantos chegaram no mês 2, 3, ..., 12+".
  billingCycles: Array<{
    months: number;            // ciclos cobrados (1, 2, 3, ..., 12+ agrupa em 13)
    users: number;             // qtd de clientes únicos nesse bucket
  }>;
  // _raw: dados não-serializados para o consumidor cliente, mas necessários para computePeriod
  _raw: {
    activeSubs: ActiveSubMini[];
    excludedCustomerIds: string[];
    excludedRefundIds: string[];
    excludedFunnelEmails: string[];
    // 1ª charge succeeded de cada cliente (all-time). Usado em computePeriod
    // pra contar "novos pagantes" como aquisições reais (não renovações).
    firstChargeByCustomer: Array<{ customer: string; created: number; refunded: boolean }>;
  };
}

export interface PeriodRevenue {
  grossRevenue: number;
  refundAmount: number;
  refunds: Array<{ date: string; amountBrl: number; reason: string; isTest?: boolean }>;
  stripeFees: number;
  netRevenue: number;
  adSpendPeriod: number;
  metaTaxAmount: number;
  adSpendWithTax: number;
  aiCostBrl: number;
  taxAmount: number;
  otherCostsPeriod: number;
  netProfit: number;
  margin: number;
  daily: Array<{ date: string; gross: number; net: number; fees: number; count: number; adSpend: number; newSubs: number; newTrials: number; converted: number }>;
  planRevenue: Record<string, { gross: number; count: number }>;
  adSpends: Array<{ id: string; date: string; platform: string; amountBrl: number; notes: string | null }>;
  period: { days: number; since: string; isMax?: boolean };
  newSubsInPeriod: number;
  cacPeriod: number | null;
  paybackPeriod: number | null;
}

export type FullRevenue = Omit<GlobalRevenue, "_raw"> & PeriodRevenue & {
  cac: GlobalRevenue["cac"] & {
    newSubsInPeriod: number;
    cacPeriod: number | null;
    paybackPeriod: number | null;
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// computeGlobal: tudo que NÃO depende de período (mrr, arr, churn real, cac
// histórico, trial funnel, etc.). Cache key fixa, TTL longo.
// ─────────────────────────────────────────────────────────────────────────────
export async function computeGlobal(): Promise<GlobalRevenue> {
  const now = new Date();
  const adminEmails = (process.env.ADMIN_EMAILS || "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
  const EXCL_ADMIN = adminEmails.length > 0 ? { NOT: { email: { in: adminEmails } } } : {};
  const EXCL_FUNNEL_EMAILS = [...adminEmails, "marcoajpioli@gmail.com"];

  const PAYING_FILTER = {
    stripeCustomerId: { not: null },
    planStatus: "active",
    ...EXCL_ADMIN,
  };
  const TRIAL_FILTER = {
    stripeCustomerId: { not: null },
    ...EXCL_ADMIN,
    OR: [
      { planStatus: "trialing" },
      { planStatus: "active", trialEnd: { gt: now } },
    ],
  };
  const PAID_EVER_FILTER_BASE = {
    stripeCustomerId: { not: null },
    ...EXCL_ADMIN,
    OR: [
      { planStatus: "active" },
      { planStatus: { in: ["canceled", "refunded", "disputed"] }, trialEnd: null },
    ],
  };

  const excludedConfigPromise = prisma.adminConfig.findUnique({ where: { key: "excluded_refund_ids" } });

  const [
    activeByPlan, totalCanceled, totalRefunded, totalTrialing,
    funnelActive, funnelTrialing, funnelPastDue, funnelCanceled,
    excludedConfig, configs, recurringCosts,
    allTimeAdSpendAgg, allAdSpendAgg, allPaidUsersForHistory,
    allUsersWithStripe, churnedPaidUsers, canceledRenewalPaid,
  ] = await Promise.all([
    prisma.user.groupBy({ by: ["plan"], where: PAYING_FILTER, _count: { id: true } }),
    prisma.user.count({ where: { planStatus: "canceled", stripeCustomerId: { not: null }, ...EXCL_ADMIN } }),
    prisma.user.count({ where: { planStatus: "refunded", stripeCustomerId: { not: null }, ...EXCL_ADMIN } }),
    prisma.user.count({ where: TRIAL_FILTER }),
    stripe.subscriptions.list({ status: "active", limit: 100, expand: ["data.customer"] }),
    stripe.subscriptions.list({ status: "trialing", limit: 100, expand: ["data.customer"] }),
    stripe.subscriptions.list({ status: "past_due", limit: 100, expand: ["data.customer"] }),
    stripe.subscriptions.list({ status: "canceled", limit: 100, expand: ["data.customer"] }),
    excludedConfigPromise,
    prisma.adminConfig.findMany({ where: { key: { in: ["tax_rate", "excluded_refund_ids"] } } }),
    prisma.manualCost.findMany({ where: { recurring: true }, orderBy: { createdAt: "asc" } }),
    prisma.adSpend.aggregate({ _sum: { amountBrl: true } }),
    prisma.adSpend.groupBy({ by: ["date"], _sum: { amountBrl: true } }),
    prisma.user.findMany({ where: PAID_EVER_FILTER_BASE, select: { stripeCustomerId: true } }),
    prisma.user.findMany({ where: { stripeCustomerId: { not: null }, ...EXCL_ADMIN }, select: { stripeCustomerId: true } }),
    prisma.user.findMany({
      where: { stripeCustomerId: { not: null }, planStatus: { in: ["refunded", "disputed"] }, ...EXCL_ADMIN },
      select: { stripeCustomerId: true },
    }),
    prisma.user.findMany({
      where: { stripeCustomerId: { not: null }, canceledRenewal: true, planStatus: { not: "active" }, ...EXCL_ADMIN },
      select: { stripeCustomerId: true },
    }),
  ]);

  const excludedRefundIds = new Set((excludedConfig?.value || "").split(",").filter(Boolean));

  const planCounts: Record<string, number> = {};
  let totalActive = 0;
  for (const row of activeByPlan) {
    const plan = row.plan || "monthly";
    planCounts[plan] = (planCounts[plan] || 0) + row._count.id;
    totalActive += row._count.id;
  }

  // ── MRR / ARR / breakdown a partir de subs ATIVAS ──
  let mrr = 0;
  const subscriptionBreakdown: GlobalRevenue["subscriptionBreakdown"] = [];
  const CURRENT_EQUIV: Record<string, number> = { monthly: 29.9, quarterly: 24.9, annual: 19.9 };
  const priceGroups = new Map<number, { plan: string; monthlyEquiv: number; count: number }>();

  for (const sub of funnelActive.data) {
    const item = sub.items.data[0];
    if (!item?.price) continue;
    const unitAmount = item.price.unit_amount || 0;
    const interval = item.price.recurring?.interval || "month";
    const intervalCount = item.price.recurring?.interval_count || 1;
    const intervalMonths = interval === "year" ? 12 * intervalCount : intervalCount;
    const monthlyEquiv = (unitAmount / 100) / intervalMonths;
    let plan: string;
    if (sub.metadata?.plan) plan = sub.metadata.plan as string;
    else if (interval === "year") plan = "annual";
    else if (intervalCount >= 3) plan = "quarterly";
    else plan = "monthly";
    mrr += monthlyEquiv;
    if (!priceGroups.has(unitAmount)) priceGroups.set(unitAmount, { plan, monthlyEquiv, count: 0 });
    priceGroups.get(unitAmount)!.count++;
  }
  for (const [unitAmount, { plan, monthlyEquiv, count }] of priceGroups) {
    const currentEquiv = CURRENT_EQUIV[plan] ?? monthlyEquiv;
    subscriptionBreakdown.push({ plan, unitAmount, monthlyEquiv, count, isLegacy: Math.abs(monthlyEquiv - currentEquiv) > 0.5 });
  }

  // Fallback MRR do DB se Stripe não devolver subs
  if (mrr === 0) {
    for (const [plan, count] of Object.entries(planCounts)) {
      mrr += count * (PLAN_MONTHLY_BRL[plan as keyof typeof PLAN_MONTHLY_BRL] || 29.9);
    }
  }

  const arr = mrr * 12;
  const arpu = totalActive > 0 ? mrr / totalActive : 0;

  // ── Refund-test exclusions: resolve refundId → charge → customer (em paralelo, limite N+1) ──
  let excludedCustomerIds = new Set<string>();
  if (excludedRefundIds.size > 0) {
    const excludedRefundObjects = await Promise.all(
      [...excludedRefundIds].map(id => stripe.refunds.retrieve(id, { expand: ["charge"] }).catch(() => null))
    );
    for (const refund of excludedRefundObjects) {
      if (!refund) continue;
      const charge = typeof refund.charge === "string" ? null : refund.charge;
      if (charge?.customer) excludedCustomerIds.add(charge.customer as string);
    }
  }

  // Recalcula totais excluindo testes
  let effectiveTotalRefunded = totalRefunded;
  let effectiveTotalCanceled = totalCanceled;
  if (excludedCustomerIds.size > 0) {
    const excList = [...excludedCustomerIds];
    [effectiveTotalRefunded, effectiveTotalCanceled] = await Promise.all([
      prisma.user.count({ where: { planStatus: "refunded", stripeCustomerId: { not: null }, NOT: { stripeCustomerId: { in: excList } } } }),
      prisma.user.count({ where: { planStatus: "canceled", stripeCustomerId: { not: null }, NOT: { stripeCustomerId: { in: excList } } } }),
    ]);
  }

  // ── Charges all-time + refunds all-time + disputes (para realChurn e churn mensal) ──
  const allChargesPromise = paginateStripeList(
    p => stripe.charges.list(p),
    { limit: 100 },
  ).then(charges => charges
    .filter(c => c.status === "succeeded")
    .map(c => ({
      customer: c.customer as string | null,
      created: c.created,
      refunded: c.refunded,
      amount: c.amount,
      amountRefunded: c.amount_refunded,
    }))
  ).catch(() => [] as { customer: string | null; created: number; refunded: boolean; amount: number; amountRefunded: number }[]);

  const allRefundsPromise = paginateStripeList(
    p => stripe.refunds.list(p),
    { limit: 100 },
  ).catch(() => [] as import("stripe").Stripe.Refund[]);

  const allDisputesPromise = paginateStripeList(
    p => stripe.disputes.list(p),
    { limit: 100, expand: ["data.charge"] },
  ).catch(() => [] as import("stripe").Stripe.Dispute[]);

  const [allChargesForChurn, allTimeRefunds, allTimeDisputes] = await Promise.all([
    allChargesPromise, allRefundsPromise, allDisputesPromise,
  ]);

  const disputeCustomerIds = new Set<string>();
  for (const d of allTimeDisputes) {
    if (d.status === "won") continue;
    const charge = typeof d.charge === "string" ? null : d.charge;
    if (charge?.customer) disputeCustomerIds.add(charge.customer as string);
  }

  const paidCustomerIds = new Set(allChargesForChurn.map(c => c.customer).filter(Boolean) as string[]);

  // 1ª charge succeeded por customer (all-time, excluindo admins/test).
  // Usado em computePeriod pra distinguir "novo cliente" de "renovação".
  const firstChargeMap = new Map<string, { created: number; refunded: boolean }>();
  for (const c of allChargesForChurn) {
    if (!c.customer) continue;
    if (excludedCustomerIds.has(c.customer)) continue;
    const cur = firstChargeMap.get(c.customer);
    if (!cur || c.created < cur.created) {
      firstChargeMap.set(c.customer, { created: c.created, refunded: c.refunded });
    }
  }
  const firstChargeByCustomer = [...firstChargeMap.entries()].map(([customer, v]) => ({
    customer, created: v.created, refunded: v.refunded,
  }));

  // Reembolsados reais via charges (dedup contra DB)
  const dbRefundedSet = new Set(
    (await prisma.user.findMany({
      where: { planStatus: "refunded", stripeCustomerId: { not: null } },
      select: { stripeCustomerId: true },
    })).map(u => u.stripeCustomerId!)
  );
  const refundedCustomerIdsFromCharges = new Set(
    allChargesForChurn
      .filter(c => c.refunded && c.customer && !excludedCustomerIds.has(c.customer))
      .map(c => c.customer as string)
  );

  const realChurnedCount = churnedPaidUsers.filter(u => paidCustomerIds.has(u.stripeCustomerId!)).length;
  const canceledRenewalPaidCount = canceledRenewalPaid.filter(u => paidCustomerIds.has(u.stripeCustomerId!)).length;
  const dbChurnedCustomerSet = new Set(churnedPaidUsers.map(u => u.stripeCustomerId!));
  const canceledRenewalSet = new Set(canceledRenewalPaid.map(u => u.stripeCustomerId!));
  const stripeOnlyChurned = [...refundedCustomerIdsFromCharges].filter(id =>
    !dbRefundedSet.has(id) &&
    !dbChurnedCustomerSet.has(id) &&
    !canceledRenewalSet.has(id) &&
    !disputeCustomerIds.has(id)
  ).length;
  effectiveTotalRefunded += stripeOnlyChurned;
  const disputeOnlyCount = [...disputeCustomerIds].filter(id => !dbChurnedCustomerSet.has(id) && !canceledRenewalSet.has(id)).length;
  const totalRealPaid = allUsersWithStripe.filter(u => paidCustomerIds.has(u.stripeCustomerId!)).length;
  const totalRealChurn = realChurnedCount + canceledRenewalPaidCount + disputeOnlyCount;
  const realChurnRate = totalRealPaid > 0 ? totalRealChurn / totalRealPaid : 0;
  const realChurnPct = Math.round(realChurnRate * 1000) / 10;
  const avgLifetimeMonths = realChurnRate > 0 ? Math.round(1 / realChurnRate * 10) / 10 : null;

  // ── Histograma de retenção por meses cobrados ──
  // Para cada charge succeeded, calcula meses cobrados proporcionalmente ao refundado.
  // Soma por cliente e agrupa em histograma.
  const monthsPerInvoiceBrl = (amountBrl: number): number =>
    amountBrl >= 230 ? 12 : amountBrl >= 80 ? 3 : 1;
  const allowedCustomerIds = new Set(allUsersWithStripe.map(u => u.stripeCustomerId!));
  const monthsByCustomer = new Map<string, number>();
  for (const c of allChargesForChurn) {
    if (!c.customer) continue;
    if (excludedCustomerIds.has(c.customer)) continue;
    if (!allowedCustomerIds.has(c.customer)) continue;
    const amountBrl = c.amount / 100;
    const refundedBrl = c.amountRefunded / 100;
    if (amountBrl <= 0) continue;
    const fullMonths = monthsPerInvoiceBrl(amountBrl);
    const paidProportion = (amountBrl - refundedBrl) / amountBrl;
    const monthsBilled = Math.floor(paidProportion * fullMonths);
    if (monthsBilled <= 0) continue;
    monthsByCustomer.set(c.customer, (monthsByCustomer.get(c.customer) || 0) + monthsBilled);
  }
  const histogram = new Map<number, number>();
  for (const months of monthsByCustomer.values()) {
    const bucket = months >= 13 ? 13 : months; // agrupa 13+ no bucket "12+"
    histogram.set(bucket, (histogram.get(bucket) || 0) + 1);
  }
  const billingCycles = [...histogram.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([months, users]) => ({ months, users }));

  // ── Saídas por mês (refunds, disputes, cancelamentos) ──
  // Agrega tudo por mês em UTC (YYYY-MM) usando a data do evento no Stripe.
  // Cancelamento de renovação vem do DB (User.updatedAt) — proxy razoável já
  // que não há tabela de auditoria de mudanças de planStatus.
  type MonthlyChurnRow = {
    refunds: number; refundAmount: number;
    disputes: number; disputeAmount: number;
    canceledRenewal: number; churnedPaid: number;
  };
  const monthlyMap = new Map<string, MonthlyChurnRow>();
  const ensureMonth = (m: string): MonthlyChurnRow => {
    const cur = monthlyMap.get(m);
    if (cur) return cur;
    const fresh = { refunds: 0, refundAmount: 0, disputes: 0, disputeAmount: 0, canceledRenewal: 0, churnedPaid: 0 };
    monthlyMap.set(m, fresh);
    return fresh;
  };
  const monthKey = (unixSec: number) => new Date(unixSec * 1000).toISOString().slice(0, 7);

  for (const r of allTimeRefunds) {
    if (r.status !== "succeeded") continue;
    if (excludedRefundIds.has(r.id)) continue;
    const m = monthKey(r.created || 0);
    const row = ensureMonth(m);
    row.refunds++;
    row.refundAmount += r.amount / 100;
  }
  for (const d of allTimeDisputes) {
    if (d.status === "won") continue;
    const m = monthKey(d.created);
    const row = ensureMonth(m);
    row.disputes++;
    row.disputeAmount += (d.amount || 0) / 100;
  }
  // Pagantes reais que saíram (refunded/disputed no DB) — usa updatedAt como proxy
  // para o mês em que mudou de status. Filtra para só quem realmente pagou.
  const paidChurnedUsersWithDate = await prisma.user.findMany({
    where: {
      stripeCustomerId: { not: null },
      planStatus: { in: ["refunded", "disputed"] },
      ...EXCL_ADMIN,
    },
    select: { stripeCustomerId: true, updatedAt: true },
  });
  for (const u of paidChurnedUsersWithDate) {
    if (!u.stripeCustomerId || !paidCustomerIds.has(u.stripeCustomerId)) continue;
    const m = u.updatedAt.toISOString().slice(0, 7);
    ensureMonth(m).churnedPaid++;
  }
  // Cancelamentos de renovação (canceledRenewal=true) — também por updatedAt
  for (const u of canceledRenewalPaid) {
    if (!u.stripeCustomerId || !paidCustomerIds.has(u.stripeCustomerId)) continue;
    // canceledRenewalPaid não tem updatedAt no select atual — buscar em batch
  }
  const canceledRenewalWithDate = await prisma.user.findMany({
    where: { stripeCustomerId: { not: null }, canceledRenewal: true, planStatus: { not: "active" }, ...EXCL_ADMIN },
    select: { stripeCustomerId: true, updatedAt: true },
  });
  for (const u of canceledRenewalWithDate) {
    if (!u.stripeCustomerId || !paidCustomerIds.has(u.stripeCustomerId)) continue;
    const m = u.updatedAt.toISOString().slice(0, 7);
    ensureMonth(m).canceledRenewal++;
  }
  const monthlyChurn = [...monthlyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => ({
      month,
      refunds: v.refunds,
      refundAmount: Math.round(v.refundAmount * 100) / 100,
      disputes: v.disputes,
      disputeAmount: Math.round(v.disputeAmount * 100) / 100,
      canceledRenewal: v.canceledRenewal,
      churnedPaid: v.churnedPaid,
    }));

  // ── CAC histórico cumulativo all-time ──
  // Renomeado para evitar shadow do `firstChargeByCustomer` (array exportado em _raw)
  // declarado no mesmo escopo acima.
  const firstChargeMapForCac = new Map<string, number>();
  for (const ch of allChargesForChurn) {
    if (!ch.customer) continue;
    const prev = firstChargeMapForCac.get(ch.customer);
    if (prev == null || ch.created < prev) firstChargeMapForCac.set(ch.customer, ch.created);
  }

  const adByDayAll = new Map<string, number>();
  for (const row of allAdSpendAgg) {
    const key = row.date.toISOString().slice(0, 10);
    adByDayAll.set(key, (adByDayAll.get(key) || 0) + (row._sum.amountBrl || 0));
  }

  const newPayersByDay = new Map<string, number>();
  for (const u of allPaidUsersForHistory) {
    if (!u.stripeCustomerId) continue;
    const ts = firstChargeMapForCac.get(u.stripeCustomerId);
    if (ts == null) continue;
    const key = toBRT(new Date(ts * 1000));
    newPayersByDay.set(key, (newPayersByDay.get(key) || 0) + 1);
  }

  const cacHistory: GlobalRevenue["cac"]["history"] = [];
  const historyKeys = [...new Set([...adByDayAll.keys(), ...newPayersByDay.keys()])].sort();
  if (historyKeys.length > 0) {
    const firstKey = historyKeys[0];
    const todayKey = toBRT(new Date());
    let cAds = 0;
    let cSubs = 0;
    const cursor = new Date(firstKey + "T12:00:00Z");
    const endDate = new Date(todayKey + "T12:00:00Z");
    while (cursor.getTime() <= endDate.getTime()) {
      const key = cursor.toISOString().slice(0, 10);
      cAds += adByDayAll.get(key) || 0;
      cSubs += newPayersByDay.get(key) || 0;
      const cAdsWithTax = cAds * (1 + META_TAX_RATE);
      cacHistory.push({
        date: key,
        cumAds: Math.round(cAdsWithTax * 100) / 100,
        cumSubs: cSubs,
        cac: cAdsWithTax > 0 && cSubs > 0 ? Math.round((cAdsWithTax / cSubs) * 100) / 100 : null,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  const allTimePaid = allPaidUsersForHistory.length;
  const allTimeAdSpendBrl = allTimeAdSpendAgg._sum.amountBrl || 0;
  const allTimeAdSpendWithTax = allTimeAdSpendBrl * (1 + META_TAX_RATE);
  const cacAllTime = allTimePaid > 0 && allTimeAdSpendWithTax > 0 ? allTimeAdSpendWithTax / allTimePaid : null;

  // ── CAC dos últimos 30 dias (recorte fixo, independente do filtro da UI) ──
  const last30Since = new Date(now);
  last30Since.setUTCDate(last30Since.getUTCDate() - 30);
  last30Since.setUTCHours(0, 0, 0, 0);
  const last30SinceUnix = Math.floor(last30Since.getTime() / 1000);
  const newPayersLast30 = firstChargeByCustomer.filter(f =>
    f.created >= last30SinceUnix && !f.refunded
  ).length;
  let adSpendLast30Brl = 0;
  for (const [dateStr, amount] of adByDayAll) {
    const d = new Date(dateStr + "T00:00:00Z");
    if (d >= last30Since) adSpendLast30Brl += amount;
  }
  const adSpendLast30WithTax = adSpendLast30Brl * (1 + META_TAX_RATE);
  const cacLast30 = newPayersLast30 > 0 && adSpendLast30WithTax > 0
    ? adSpendLast30WithTax / newPayersLast30
    : null;
  const paybackAllTime = cacAllTime != null && arpu > 0 ? cacAllTime / arpu : null;

  // ── LTV scenarios ──
  const LTV_SCENARIOS = [
    { key: "voando",       label: "🚀 Estamos Voando", churnPct: 8  },
    { key: "superOtimist", label: "⭐ Super Otimista",  churnPct: 10 },
    { key: "otimista",     label: "😊 Otimista",        churnPct: 12 },
    { key: "realista",     label: "😐 Realista",        churnPct: 20 },
    { key: "pessimista",   label: "😬 Pessimista",      churnPct: 33 },
    { key: "tamoFudido",   label: "💀 Tamo Fudido",     churnPct: 45 },
  ];
  const ltvScenarios = LTV_SCENARIOS.map(s => {
    const churn = s.churnPct / 100;
    const ltv = arpu > 0 ? Math.round(arpu / churn * 100) / 100 : null;
    const avgMonths = Math.round(1 / churn * 10) / 10;
    const ltvCac = ltv != null && cacAllTime != null && cacAllTime > 0 ? Math.round(ltv / cacAllTime * 10) / 10 : null;
    const cacIdeal = ltv != null ? Math.round(ltv / 3 * 100) / 100 : null;
    const paybackIdeal = cacIdeal != null && arpu > 0 ? Math.round(cacIdeal / arpu * 10) / 10 : null;
    return { ...s, ltv, avgMonths, ltvCac, cacIdeal, paybackIdeal };
  });

  const effectiveChurnForLtv = realChurnRate > 0 ? realChurnRate : 0.20;
  const ltvEst = arpu > 0 ? Math.round(arpu / effectiveChurnForLtv * 100) / 100 : null;
  const ltvCacRatio = ltvEst != null && cacAllTime != null && cacAllTime > 0 ? Math.round(ltvEst / cacAllTime * 10) / 10 : null;
  const cacIdeal = ltvEst != null ? Math.round(ltvEst / 3 * 100) / 100 : null;
  const paybackIdeal = cacIdeal != null && arpu > 0 ? Math.round(cacIdeal / arpu * 10) / 10 : null;

  const churned = effectiveTotalCanceled + effectiveTotalRefunded;
  const churnRateCumulative = allTimePaid > 0 ? churned / allTimePaid : 0;

  // ── Trial funnel a partir das subs do Stripe (dedup por email) ──
  type TrialSub = { name: string; email: string; status: string; created: number; hadTrial: boolean; trialEnd: number | null; cancelAt: number | null; plan: string };
  const trialSubsByStatus: Record<string, TrialSub[]> = { active: [], trialing: [], past_due: [], canceled: [] };
  const funnelSubsAll = { active: funnelActive.data, trialing: funnelTrialing.data, past_due: funnelPastDue.data, canceled: funnelCanceled.data };

  const activeSubsRaw: ActiveSubMini[] = [];
  for (const status of ["active", "trialing", "past_due", "canceled"] as const) {
    for (const s of funnelSubsAll[status]) {
      const cust = s.customer as unknown as { id: string; deleted?: boolean; name?: string; email?: string };
      if (!cust?.email || cust.deleted) continue;
      const name = cust.name || "?", email = cust.email;
      if (EXCL_FUNNEL_EMAILS.includes(email.toLowerCase())) continue;
      trialSubsByStatus[status].push({
        name, email, status: s.status,
        created: s.created,
        hadTrial: !!s.trial_end || s.metadata?.fromTrial === "true",
        trialEnd: s.trial_end || null,
        cancelAt: s.cancel_at || null,
        plan: (s.metadata?.plan as string) || "monthly",
      });
      if (status === "active") {
        activeSubsRaw.push({ created: s.created, email, hadTrial: !!s.trial_end || s.metadata?.fromTrial === "true" });
      }
    }
  }

  const dedupByEmail = new Map<string, TrialSub>();
  for (const status of ["active", "trialing", "past_due", "canceled"] as const) {
    for (const s of trialSubsByStatus[status]) {
      const key = s.email.toLowerCase();
      if (!dedupByEmail.has(key)) dedupByEmail.set(key, s);
    }
  }
  const dedupSubs = [...dedupByEmail.values()];
  const allTrialSubs = dedupSubs.filter(s => s.hadTrial || s.status === "trialing" || s.status === "past_due");
  const trialActiveList = allTrialSubs.filter(s => s.status === "trialing" && !s.cancelAt);
  const trialCanceledRenewal = allTrialSubs.filter(s => s.status === "trialing" && !!s.cancelAt).length;
  const trialConverted = allTrialSubs.filter(s => s.status === "active").length;
  const trialPastDue = allTrialSubs.filter(s => s.status === "past_due").length;
  const trialCanceledCount = allTrialSubs.filter(s => s.status === "canceled").length;
  const trialNotConverted = trialPastDue + trialCanceledRenewal + trialCanceledCount;
  const effectiveTrialing = trialActiveList.length;
  const totalTrialStarted = allTrialSubs.length;
  const trialConversionRate = totalTrialStarted > 0 ? Math.round((trialConverted / totalTrialStarted) * 1000) / 10 : null;
  const trialChurnRate = totalTrialStarted > 0 ? Math.round((trialNotConverted / totalTrialStarted) * 1000) / 10 : null;
  const trialPotentialRevenue = trialActiveList.reduce((sum, s) => {
    const plan = (s.plan || "monthly") as keyof typeof PLAN_INVOICE_BRL;
    return sum + (PLAN_INVOICE_BRL[plan] ?? PLAN_INVOICE_BRL.monthly);
  }, 0);

  const BRT_OFFSET = 3 * 60 * 60 * 1000;
  const nowBRT = new Date(now.getTime() - BRT_OFFSET);
  const todayDateBRT = new Date(nowBRT.toISOString().slice(0, 10) + "T12:00:00Z");
  const trialByDay: { day: number; count: number }[] = Array.from({ length: 7 }, (_, i) => ({ day: i + 1, count: 0 }));
  for (const s of trialActiveList) {
    if (s.trialEnd) {
      const endBRT = new Date(s.trialEnd * 1000 - BRT_OFFSET);
      const endDateBRT = new Date(endBRT.toISOString().slice(0, 10) + "T12:00:00Z");
      const daysLeft = Math.round((endDateBRT.getTime() - todayDateBRT.getTime()) / 86400000);
      const bucket = Math.max(1, Math.min(7, daysLeft));
      trialByDay[bucket - 1].count++;
    }
  }

  const configMap: Record<string, string> = {};
  for (const c of configs) configMap[c.key] = c.value;
  const taxRate = parseFloat(configMap["tax_rate"] || "0") / 100;
  const otherCostsMonthly = recurringCosts.reduce((sum, c) => sum + c.costCents / 100, 0);

  return {
    mrr: Math.round(mrr * 100) / 100,
    arr: Math.round(arr * 100) / 100,
    arpu: Math.round(arpu * 100) / 100,
    totalActive,
    totalTrialing: effectiveTrialing,
    totalCanceled: trialCanceledRenewal + trialPastDue + trialCanceledCount,
    totalRefunded: effectiveTotalRefunded,
    planCounts,
    subscriptionBreakdown,
    recurringCosts: recurringCosts.map(c => ({
      id: c.id, description: c.description, category: c.category,
      costCents: c.costCents, notes: c.notes,
    })),
    configs: configMap,
    taxRate: parseFloat(configMap["tax_rate"] || "0"),
    otherCostsMonthly,
    cac: {
      allTimePaid,
      allTimeAdSpendBrl: Math.round(allTimeAdSpendWithTax * 100) / 100,
      cacAllTime: cacAllTime != null ? Math.round(cacAllTime * 100) / 100 : null,
      paybackAllTime: paybackAllTime != null ? Math.round(paybackAllTime * 10) / 10 : null,
      churnRate: Math.round(churnRateCumulative * 1000) / 10,
      realChurn: {
        totalPaid: totalRealPaid,
        churned: totalRealChurn,
        refunded: realChurnedCount,
        canceledRenewal: canceledRenewalPaidCount,
        disputes: disputeOnlyCount,
        rate: realChurnPct,
        avgLifetimeMonths,
      },
      ltv: ltvEst,
      ltvChurnUsed: Math.round(effectiveChurnForLtv * 1000) / 10,
      ltvCacRatio,
      cacIdeal,
      paybackIdeal,
      ltvScenarios,
      history: cacHistory,
      last30Days: {
        newPayers: newPayersLast30,
        adSpendBrl: Math.round(adSpendLast30WithTax * 100) / 100,
        cac: cacLast30 != null ? Math.round(cacLast30 * 100) / 100 : null,
        payback: cacLast30 != null && arpu > 0 ? Math.round((cacLast30 / arpu) * 10) / 10 : null,
      },
    },
    trialFunnel: {
      totalStarted: totalTrialStarted,
      inTrialNow: effectiveTrialing,
      canceledRenewal: trialCanceledRenewal,
      converted: trialConverted,
      notConverted: trialNotConverted,
      pastDue: trialPastDue,
      canceledWithoutPaying: trialCanceledCount,
      conversionRate: trialConversionRate,
      churnRate: trialChurnRate,
      potentialRevenue: Math.round(trialPotentialRevenue * 100) / 100,
      byDay: trialByDay,
      byLpOrigin: [],
      cohortByWeek: [],
    },
    monthlyChurn,
    billingCycles,
    _raw: {
      activeSubs: activeSubsRaw,
      excludedCustomerIds: [...excludedCustomerIds],
      excludedRefundIds: [...excludedRefundIds],
      excludedFunnelEmails: EXCL_FUNNEL_EMAILS,
      firstChargeByCustomer,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// computePeriod: tudo que depende de período (charges/refunds do intervalo,
// ad spends do intervalo, daily breakdown, etc.).
// ─────────────────────────────────────────────────────────────────────────────
export async function computePeriod(
  searchParams: URLSearchParams,
  raw: GlobalRevenue["_raw"],
  global: Pick<GlobalRevenue, "arpu" | "otherCostsMonthly" | "taxRate">,
): Promise<PeriodRevenue> {
  const untilParam = searchParams.get("until");
  const since = await resolveSince(searchParams);
  const until = untilParam ? new Date(untilParam + "T23:59:59") : null;
  const isMax = searchParams.get("max") === "true";

  const days = Math.round(((until ?? new Date()).getTime() - since.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  const dateFilter = until ? { gte: since, lte: until } : { gte: since };

  const adminEmails = (process.env.ADMIN_EMAILS || "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
  const EXCL_ADMIN = adminEmails.length > 0 ? { NOT: { email: { in: adminEmails } } } : {};

  const chargesDateFilter = {
    created: {
      gte: Math.floor(since.getTime() / 1000),
      ...(until ? { lte: Math.floor(until.getTime() / 1000) } : {}),
    },
  };

  const [chargesData, refundsData, adSpends, aiCosts, newTrialUsers] = await Promise.all([
    paginateStripeList(p => stripe.charges.list(p), { ...chargesDateFilter, limit: 100 })
      .catch(() => [] as import("stripe").Stripe.Charge[]),
    paginateStripeList(p => stripe.refunds.list(p), { ...chargesDateFilter, limit: 100 })
      .catch(() => [] as import("stripe").Stripe.Refund[]),
    prisma.adSpend.findMany({ where: { date: dateFilter }, orderBy: { date: "desc" } }),
    prisma.aiUsageLog.aggregate({ where: { createdAt: dateFilter }, _sum: { costCents: true } }),
    prisma.user.findMany({
      where: { createdAt: dateFilter, trialEnd: { not: null }, stripeCustomerId: { not: null }, ...EXCL_ADMIN },
      select: { createdAt: true },
    }),
  ]);
  const chargesRes = { data: chargesData };
  const refundsRes = { data: refundsData };

  const excludedRefundIds = new Set(raw.excludedRefundIds);
  // Thresholds baseados em PLAN_INVOICE_BRL: monthly=29.9, quarterly=74.9, annual=238.8.
  // Usa ponto médio entre planos pra absorver pequenas variações (taxas, descontos).
  const guessPlan = (amountBrl: number): string => amountBrl >= 150 ? "annual" : amountBrl >= 50 ? "quarterly" : "monthly";

  const stripeInvoices = chargesRes.data
    .filter(c => c.status === "succeeded" && !c.refunded)
    .map(c => {
      const amountBrl = c.amount / 100;
      const fee = amountBrl * STRIPE_FEE_PCT + STRIPE_FEE_FIXED;
      return {
        date: new Date(c.created * 1000).toISOString().slice(0, 10),
        amountBrl,
        plan: (c.metadata?.plan as string) || guessPlan(amountBrl),
        fee: Math.round(fee * 100) / 100,
      };
    });

  const refundList = refundsRes.data
    .filter(r => r.status === "succeeded")
    .map(r => ({
      date: new Date((r.created || 0) * 1000).toISOString().slice(0, 10),
      amountBrl: r.amount / 100,
      reason: r.reason || "requested_by_customer",
      isTest: excludedRefundIds.has(r.id),
    }));
  const refundAmountBrl = refundList.reduce((a, r) => a + r.amountBrl, 0);
  const grossAllChargesBrl = chargesRes.data
    .filter(c => c.status === "succeeded")
    .reduce((a, c) => a + c.amount / 100, 0);

  // ── Daily breakdown ──
  const dailyMap = new Map<string, { gross: number; fees: number; count: number }>();
  for (const inv of stripeInvoices) {
    if (!dailyMap.has(inv.date)) dailyMap.set(inv.date, { gross: 0, fees: 0, count: 0 });
    const d = dailyMap.get(inv.date)!;
    d.gross += inv.amountBrl;
    d.fees += inv.fee;
    d.count++;
  }
  for (let i = 0; i < days; i++) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    if (!dailyMap.has(key)) dailyMap.set(key, { gross: 0, fees: 0, count: 0 });
  }
  const dailyBase = [...dailyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, v]) => ({
      date,
      gross: Math.round(v.gross * 100) / 100,
      net: Math.round((v.gross - v.fees) * 100) / 100,
      fees: Math.round(v.fees * 100) / 100,
      count: v.count,
    }));

  const planRevMap: Record<string, { gross: number; count: number }> = {};
  for (const inv of stripeInvoices) {
    if (!planRevMap[inv.plan]) planRevMap[inv.plan] = { gross: 0, count: 0 };
    planRevMap[inv.plan].gross += inv.amountBrl;
    planRevMap[inv.plan].count++;
  }

  const grossPeriod = grossAllChargesBrl || stripeInvoices.reduce((a, b) => a + b.amountBrl, 0);
  const feesPeriod = stripeInvoices.reduce((a, b) => a + b.fee, 0);
  const netRevenuePeriod = grossPeriod - feesPeriod - refundAmountBrl;

  // ── Ad spend / outros custos do período ──
  const adSpendByDay = new Map<string, number>();
  for (const a of adSpends) {
    const dateStr = a.date.toISOString().slice(0, 10);
    adSpendByDay.set(dateStr, (adSpendByDay.get(dateStr) || 0) + a.amountBrl);
  }
  const adSpendPeriod = adSpends.reduce((a, b) => a + b.amountBrl, 0);
  const metaTaxAmount = adSpendPeriod * META_TAX_RATE;
  const adSpendWithTax = adSpendPeriod + metaTaxAmount;
  const aiCostBrl = ((aiCosts._sum.costCents || 0) / 100) * 5.8;
  const taxRate = global.taxRate / 100;
  const taxAmount = netRevenuePeriod * taxRate;
  const otherCostsPeriod = Math.round(global.otherCostsMonthly * (days / 30) * 100) / 100;
  const netProfit = netRevenuePeriod - adSpendWithTax - aiCostBrl - taxAmount - otherCostsPeriod;

  // ── Pagantes/convertidos por dia (das subs ATIVAS já carregadas no global) ──
  const newSubsByDay = new Map<string, number>();
  const convertedByDayStripe = new Map<string, number>();
  for (const sub of raw.activeSubs) {
    const subDate = new Date(sub.created * 1000);
    if (subDate < since) continue;
    if (until && subDate > until) continue;
    const dateKey = toBRT(subDate);
    newSubsByDay.set(dateKey, (newSubsByDay.get(dateKey) || 0) + 1);
    if (sub.hadTrial) convertedByDayStripe.set(dateKey, (convertedByDayStripe.get(dateKey) || 0) + 1);
  }

  const newTrialsByDay = new Map<string, number>();
  for (const u of newTrialUsers) {
    const date = toBRT(u.createdAt);
    newTrialsByDay.set(date, (newTrialsByDay.get(date) || 0) + 1);
  }

  const daily = dailyBase.map(d => ({
    ...d,
    adSpend: Math.round((adSpendByDay.get(d.date) || 0) * 100) / 100,
    newSubs: newSubsByDay.get(d.date) || 0,
    newTrials: newTrialsByDay.get(d.date) || 0,
    converted: convertedByDayStripe.get(d.date) || 0,
  }));

  // CAC só considera AQUISIÇÕES NOVAS: clientes cuja 1ª charge succeeded all-time
  // caiu dentro deste período. Charges de renovação de clientes antigos NÃO contam
  // aqui — senão o CAC fica artificialmente baixo. Refunds totais também são
  // excluídos (cliente que voltou atrás não é aquisição efetiva).
  const sinceUnix = Math.floor(since.getTime() / 1000);
  const untilUnix = until ? Math.floor(until.getTime() / 1000) : Math.floor(Date.now() / 1000);
  const newSubsInPeriod = raw.firstChargeByCustomer.filter(f =>
    f.created >= sinceUnix && f.created <= untilUnix && !f.refunded
  ).length;
  const cacPeriod = newSubsInPeriod > 0 && adSpendWithTax > 0 ? adSpendWithTax / newSubsInPeriod : null;
  const paybackPeriod = cacPeriod != null && global.arpu > 0 ? cacPeriod / global.arpu : null;

  return {
    grossRevenue: Math.round(grossPeriod * 100) / 100,
    refundAmount: Math.round(refundAmountBrl * 100) / 100,
    refunds: refundList,
    stripeFees: Math.round(feesPeriod * 100) / 100,
    netRevenue: Math.round(netRevenuePeriod * 100) / 100,
    adSpendPeriod: Math.round(adSpendPeriod * 100) / 100,
    metaTaxAmount: Math.round(metaTaxAmount * 100) / 100,
    adSpendWithTax: Math.round(adSpendWithTax * 100) / 100,
    aiCostBrl: Math.round(aiCostBrl * 100) / 100,
    taxAmount: Math.round(taxAmount * 100) / 100,
    otherCostsPeriod,
    netProfit: Math.round(netProfit * 100) / 100,
    margin: netRevenuePeriod > 0 ? Math.round((netProfit / netRevenuePeriod) * 1000) / 10 : 0,
    daily,
    planRevenue: planRevMap,
    adSpends: adSpends.map(a => ({
      id: a.id,
      date: a.date.toISOString().slice(0, 10),
      platform: a.platform,
      amountBrl: a.amountBrl,
      notes: a.notes,
    })),
    period: { days, since: since.toISOString(), isMax: isMax || false },
    newSubsInPeriod,
    cacPeriod: cacPeriod != null ? Math.round(cacPeriod * 100) / 100 : null,
    paybackPeriod: paybackPeriod != null ? Math.round(paybackPeriod * 10) / 10 : null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// merge: combina global + period no shape esperado pelo cliente.
// ─────────────────────────────────────────────────────────────────────────────
export function mergeRevenue(global: GlobalRevenue, period: PeriodRevenue): FullRevenue {
  // Remove o _raw antes de devolver pro cliente
  const { _raw, cac: globalCac, ...globalRest } = global;
  void _raw;
  return {
    ...globalRest,
    ...period,
    cac: {
      ...globalCac,
      newSubsInPeriod: period.newSubsInPeriod,
      cacPeriod: period.cacPeriod,
      paybackPeriod: period.paybackPeriod,
    },
  };
}

export async function resolveSince(searchParams: URLSearchParams): Promise<Date> {
  const sinceParam = searchParams.get("since");
  if (sinceParam) {
    const d = new Date(sinceParam + "T00:00:00");
    return d;
  }
  const isMax = searchParams.get("max") === "true";
  if (isMax) {
    const [firstUser, firstAd] = await Promise.all([
      prisma.user.findFirst({
        where: { stripeCustomerId: { not: null } },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      }),
      prisma.adSpend.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
    ]);
    const candidates = [firstUser?.createdAt, firstAd?.date].filter(Boolean) as Date[];
    const since = candidates.length > 0 ? new Date(Math.min(...candidates.map(d => d.getTime()))) : new Date();
    since.setHours(0, 0, 0, 0);
    return since;
  }
  const days = Math.min(Number(searchParams.get("days") || 30), 90);
  const since = new Date();
  since.setDate(since.getDate() - days);
  since.setHours(0, 0, 0, 0);
  return since;
}
