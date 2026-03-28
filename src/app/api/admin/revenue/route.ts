import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

// Novos preços (vigentes para novos assinantes)
const PLAN_MONTHLY_BRL = { monthly: 29.9, quarterly: 24.9, annual: 19.9 };
const PLAN_INVOICE_BRL = { monthly: 29.9, quarterly: 74.9, annual: 238.8 };
const STRIPE_FEE_PCT = 0.034;
const STRIPE_FEE_FIXED = 0.6;

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);

  // Suporta ?since=YYYY-MM-DD&until=YYYY-MM-DD OU ?days=N (legado)
  const sinceParam = searchParams.get("since");
  const untilParam = searchParams.get("until");

  let since: Date;
  let until: Date | null = null;

  if (sinceParam) {
    since = new Date(sinceParam + "T00:00:00");
  } else {
    const days = Math.min(Number(searchParams.get("days") || 30), 90);
    since = new Date();
    since.setDate(since.getDate() - days);
    since.setHours(0, 0, 0, 0);
  }

  if (untilParam) {
    until = new Date(untilParam + "T23:59:59");
  }

  const isMax = searchParams.get("max") === "true";
  if (isMax) {
    // Buscar data do primeiro dado real (primeiro pagante ou primeiro ad spend)
    const [firstUser, firstAd] = await Promise.all([
      prisma.user.findFirst({
        where: { stripeCustomerId: { not: null } },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      }),
      prisma.adSpend.findFirst({
        orderBy: { date: "asc" },
        select: { date: true },
      }),
    ]);
    const candidates = [
      firstUser?.createdAt,
      firstAd?.date,
    ].filter(Boolean) as Date[];
    since = candidates.length > 0
      ? new Date(Math.min(...candidates.map(d => d.getTime())))
      : new Date();
    since.setHours(0, 0, 0, 0);
  }

  // +1 para incluir o dia de hoje (since=20/mar até hoje=20/mar = 1 dia, não 0)
  const days = Math.round((( until ?? new Date()).getTime() - since.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  const dateFilter = until
    ? { gte: since, lte: until }
    : { gte: since };

  // ── 1. Assinantes ativos por plano (DB) ─────────────────────────
  // Pagante REAL = planStatus="active" E trialEnd nulo ou no passado (exclui acesso free manual)
  // Trial = planStatus="trialing" OU (planStatus="active" E trialEnd no futuro)
  // Admins são excluídos de todas as métricas de receita
  const now = new Date();
  const adminEmails = (process.env.ADMIN_EMAILS || "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
  const EXCL_ADMIN = adminEmails.length > 0 ? { NOT: { email: { in: adminEmails } } } : {};

  // Pagante = planStatus "active" (trialEnd é só registro histórico, não define se pagou)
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

  const [activeByPlan, totalCanceled, totalRefunded, aiCosts, totalTrialing] = await Promise.all([
    prisma.user.groupBy({
      by: ["plan"],
      where: PAYING_FILTER,
      _count: { id: true },
    }),
    prisma.user.count({ where: { planStatus: "canceled", stripeCustomerId: { not: null }, ...EXCL_ADMIN } }),
    prisma.user.count({ where: { planStatus: "refunded", stripeCustomerId: { not: null }, ...EXCL_ADMIN } }),
    prisma.aiUsageLog.aggregate({
      where: { createdAt: dateFilter },
      _sum: { costCents: true },
    }),
    prisma.user.count({ where: TRIAL_FILTER }),
  ]);

  const planCounts: Record<string, number> = {};
  let totalActive = 0;
  for (const row of activeByPlan) {
    const plan = row.plan || "monthly";
    planCounts[plan] = (planCounts[plan] || 0) + row._count.id;
    totalActive += row._count.id;
  }

  // ── 2. MRR / ARR (calculado das assinaturas reais Stripe abaixo) ─────────
  let mrr = 0;
  let subscriptionBreakdown: Array<{
    plan: string; monthlyEquiv: number; unitAmount: number; count: number; isLegacy: boolean;
  }> = [];

  // ── 3. Charges + Refunds Stripe ─────────────────────────────────
  // Busca excluded_refund_ids ANTES do try para evitar ReferenceError dentro do catch
  const excludedConfig = await prisma.adminConfig.findUnique({ where: { key: "excluded_refund_ids" } });
  const excludedRefundIds = new Set((excludedConfig?.value || "").split(",").filter(Boolean));

  let stripeInvoices: Array<{ date: string; amountBrl: number; plan: string; fee: number }> = [];
  let grossAllChargesBrl = 0; // TODOS os charges sucedidos (para Receita Bruta correta)
  let refundAmountBrl = 0;
  let refundList: Array<{ date: string; amountBrl: number; reason: string; isTest?: boolean }> = [];
  // Clientes de teste — excluídos do churn (identificados via excluded_refund_ids → charge → customer)
  let excludedCustomerIds = new Set<string>();
  // Clientes reembolsados reais que podem não estar no banco (ex: refund antes do signup)
  let stripeRealRefundCustomerIds = new Set<string>();
  let stripeSubs: { data: import("stripe").Stripe.Subscription[] } = { data: [] };

  try {
    const [charges, refunds, stripeSubs_, allTimeRefunds] = await Promise.all([
      stripe.charges.list({
        created: {
          gte: Math.floor(since.getTime() / 1000),
          ...(until ? { lte: Math.floor(until.getTime() / 1000) } : {}),
        },
        limit: 100,
      }),
      stripe.refunds.list({
        created: {
          gte: Math.floor(since.getTime() / 1000),
          ...(until ? { lte: Math.floor(until.getTime() / 1000) } : {}),
        },
        limit: 100,
      }),
      // Apenas assinaturas "active" (não "trialing") para cálculo de MRR real
      stripe.subscriptions.list({ status: "active", limit: 100 }),
      // Todos os reembolsos (sem filtro de data) para churn all-time preciso
      stripe.refunds.list({ limit: 100 }),
    ]);
    stripeSubs = stripeSubs_;

    // Infere plano pelo valor cobrado
    const guessPlan = (amountBrl: number): string => {
      if (amountBrl >= 230) return "annual";
      if (amountBrl >= 80) return "quarterly";
      return "monthly";
    };

    stripeInvoices = charges.data
      .filter(c => c.status === "succeeded" && c.amount_refunded === 0)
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

    // Processa reembolsos — TODOS subtraídos da receita (inclusive os de teste)
    // Os excluídos por excluded_refund_ids afetam apenas o churn (não a receita)
    refundList = refunds.data
      .filter(r => r.status === "succeeded")
      .map(r => ({
        date: new Date((r.created || 0) * 1000).toISOString().slice(0, 10),
        amountBrl: r.amount / 100,
        reason: r.reason || "requested_by_customer",
        isTest: excludedRefundIds.has(r.id),
      }));
    refundAmountBrl = refundList.reduce((a, r) => a + r.amountBrl, 0);

    // Resolve excluded_refund_ids → charge → customer (para excluir do churn)
    if (excludedRefundIds.size > 0) {
      const chargeMap = new Map(charges.data.map(c => [c.id, c]));
      const excludedRefundObjects = await Promise.all(
        [...excludedRefundIds].map(id => stripe.refunds.retrieve(id).catch(() => null))
      );
      const missingChargeIds = excludedRefundObjects
        .filter(r => r && r.charge && !chargeMap.has(r.charge as string))
        .map(r => r!.charge as string);
      if (missingChargeIds.length > 0) {
        const extra = await Promise.all(
          missingChargeIds.map(id => stripe.charges.retrieve(id).catch(() => null))
        );
        extra.forEach(c => c && chargeMap.set(c.id, c));
      }
      for (const refund of excludedRefundObjects) {
        if (!refund?.charge) continue;
        const charge = chargeMap.get(refund.charge as string);
        if (charge?.customer) excludedCustomerIds.add(charge.customer as string);
      }
    }

    // Bruto real = todos os charges sucedidos (inclusive reembolsados)
    grossAllChargesBrl = charges.data
      .filter(c => c.status === "succeeded")
      .reduce((a, c) => a + c.amount / 100, 0);

    // Clientes com reembolso real (all-time, excluindo testes)
    // Captura clientes que podem não estar no banco (ex: leandrosilvestre)
    // Stripe.Refund não tem 'customer' diretamente — precisa ir via charge
    const realRefundChargeIds = allTimeRefunds.data
      .filter(r => r.status === "succeeded" && !excludedRefundIds.has(r.id) && r.charge)
      .map(r => r.charge as string);
    const chargeMapAll = new Map(charges.data.map(c => [c.id, c]));
    const missingRealChargeIds = realRefundChargeIds.filter(id => !chargeMapAll.has(id));
    if (missingRealChargeIds.length > 0) {
      const extraCharges = await Promise.all(
        missingRealChargeIds.map(id => stripe.charges.retrieve(id).catch(() => null))
      );
      extraCharges.forEach(c => c && chargeMapAll.set(c.id, c));
    }
    for (const chargeId of realRefundChargeIds) {
      const ch = chargeMapAll.get(chargeId);
      if (ch?.customer) stripeRealRefundCustomerIds.add(ch.customer as string);
    }

    // ── MRR das assinaturas Stripe (valores reais) ────────────────
    const CURRENT_EQUIV: Record<string, number> = { monthly: 29.9, quarterly: 24.9, annual: 19.9 };
    const priceGroups = new Map<number, { plan: string; monthlyEquiv: number; count: number }>();

    for (const sub of stripeSubs.data) {
      const item = sub.items.data[0];
      if (!item?.price) continue;
      const unitAmount = item.price.unit_amount || 0;
      const interval = item.price.recurring?.interval || "month";
      const intervalCount = item.price.recurring?.interval_count || 1;
      const intervalMonths = interval === "year" ? 12 * intervalCount : intervalCount;
      const monthlyEquiv = (unitAmount / 100) / intervalMonths;
      let plan: string;
      if (sub.metadata?.plan) {
        plan = sub.metadata.plan as string;
      } else if (interval === "year") {
        plan = "annual";
      } else if (intervalCount >= 3) {
        plan = "quarterly";
      } else {
        plan = "monthly";
      }
      mrr += monthlyEquiv;
      if (!priceGroups.has(unitAmount)) {
        priceGroups.set(unitAmount, { plan, monthlyEquiv, count: 0 });
      }
      priceGroups.get(unitAmount)!.count++;
    }
    for (const [unitAmount, { plan, monthlyEquiv, count }] of priceGroups) {
      const currentEquiv = CURRENT_EQUIV[plan] ?? monthlyEquiv;
      subscriptionBreakdown.push({ plan, unitAmount, monthlyEquiv, count, isLegacy: Math.abs(monthlyEquiv - currentEquiv) > 0.5 });
    }
  } catch (e) {
    console.error("[revenue] Stripe charges/refunds error:", e);
    // Fallback MRR do DB se Stripe falhar
    if (mrr === 0) {
      for (const [plan, count] of Object.entries(planCounts)) {
        mrr += count * (PLAN_MONTHLY_BRL[plan as keyof typeof PLAN_MONTHLY_BRL] || 29.9);
      }
    }
  }

  // Recalcula totais de churn excluindo contas de teste (identificadas via excluded_refund_ids)
  let effectiveTotalRefunded = totalRefunded;
  let effectiveTotalCanceled = totalCanceled;
  if (excludedCustomerIds.size > 0) {
    const excList = [...excludedCustomerIds];
    [effectiveTotalRefunded, effectiveTotalCanceled] = await Promise.all([
      prisma.user.count({ where: { planStatus: "refunded", stripeCustomerId: { not: null }, NOT: { stripeCustomerId: { in: excList } } } }),
      prisma.user.count({ where: { planStatus: "canceled", stripeCustomerId: { not: null }, NOT: { stripeCustomerId: { in: excList } } } }),
    ]);
  }

  // Adiciona reembolsados reais do Stripe que não estão no banco (ex: leandrosilvestre)
  // Evita dupla contagem: se o customerId já está no banco como "refunded", não soma de novo
  const dbRefundedCustomers = await prisma.user.findMany({
    where: { planStatus: "refunded", stripeCustomerId: { not: null } },
    select: { stripeCustomerId: true },
  });
  const dbRefundedSet = new Set(dbRefundedCustomers.map(u => u.stripeCustomerId!));
  const stripeOnlyChurned = [...stripeRealRefundCustomerIds].filter(id => !dbRefundedSet.has(id)).length;
  effectiveTotalRefunded += stripeOnlyChurned;

  const arr = mrr * 12;
  const arpu = totalActive > 0 ? mrr / totalActive : 0;

  // ── 4. Receita por dia ───────────────────────────────────────────
  const dailyMap = new Map<string, { gross: number; fees: number; count: number }>();
  for (const inv of stripeInvoices) {
    if (!dailyMap.has(inv.date)) dailyMap.set(inv.date, { gross: 0, fees: 0, count: 0 });
    const d = dailyMap.get(inv.date)!;
    d.gross += inv.amountBrl;
    d.fees += inv.fee;
    d.count++;
  }
  // Fill missing days with 0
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

  // ── 5. Receita por plano (período) ──────────────────────────────
  const planRevMap: Record<string, { gross: number; count: number }> = {};
  for (const inv of stripeInvoices) {
    if (!planRevMap[inv.plan]) planRevMap[inv.plan] = { gross: 0, count: 0 };
    planRevMap[inv.plan].gross += inv.amountBrl;
    planRevMap[inv.plan].count++;
  }

  // grossPeriod = TODOS os charges sucedidos (inclusive reembolsados — para exibir Receita Bruta real)
  // feesPeriod = só charges SEM reembolso (Stripe devolve taxa em reembolso total)
  // netRevenuePeriod = grossPeriod − fees − refunds
  const grossPeriod = grossAllChargesBrl || stripeInvoices.reduce((a, b) => a + b.amountBrl, 0);
  const feesPeriod = stripeInvoices.reduce((a, b) => a + b.fee, 0);
  const netRevenuePeriod = grossPeriod - feesPeriod - refundAmountBrl;

  // ── 6. Ad spend + config (DB) ────────────────────────────────────
  const [adSpends, configs, recurringCosts] = await Promise.all([
    prisma.adSpend.findMany({
      where: { date: dateFilter },
      orderBy: { date: "desc" },
    }),
    prisma.adminConfig.findMany({
      where: { key: { in: ["tax_rate", "excluded_refund_ids"] } },
    }),
    prisma.manualCost.findMany({
      where: { recurring: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const configMap: Record<string, string> = {};
  for (const c of configs) configMap[c.key] = c.value;
  const taxRate = parseFloat(configMap["tax_rate"] || "0") / 100;
  // Custos fixos mensais = soma dos ManualCost com recurring: true
  const otherCostsMonthly = recurringCosts.reduce((sum, c) => sum + c.costCents / 100, 0);
  const otherCostsPeriod = Math.round(otherCostsMonthly * (days / 30) * 100) / 100;

  const adSpendPeriod = adSpends.reduce((a, b) => a + b.amountBrl, 0);
  const metaTaxRate = 0.13;
  const metaTaxAmount = adSpendPeriod * metaTaxRate;
  const adSpendWithTax = adSpendPeriod + metaTaxAmount;
  const aiCostBrl = ((aiCosts._sum.costCents || 0) / 100) * 5.8; // cents USD → BRL (approx)
  const taxAmount = netRevenuePeriod * taxRate;
  const netProfit = netRevenuePeriod - adSpendWithTax - aiCostBrl - taxAmount - otherCostsPeriod;

  // ── 7. CAC & acquisition metrics ─────────────────────────────────
  // Pagante real = já efetuou pagamento (active sem trial ativo, canceled, refunded, disputed, past_due)
  // Exclui usuários em trial E contas de teste (excl. via excluded_refund_ids)
  const excListForFilter = [...excludedCustomerIds];
  const testExclFilter = excListForFilter.length > 0
    ? { NOT: { stripeCustomerId: { in: excListForFilter } } }
    : {};
  // Pagante real = efetivamente fez pelo menos 1 pagamento
  // - active com trialEnd null = pagou direto (nunca teve trial)
  // - active com trialEnd no passado = converteu de trial (trial acabou, cobrança passou)
  // - canceled/refunded com trialEnd null = pagou direto e depois cancelou
  // EXCLUI: past_due (cobrança falhou, nunca pagou), canceled com trialEnd (trial cancelado, nunca pagou)
  const PAID_EVER_FILTER = {
    stripeCustomerId: { not: null },
    ...testExclFilter,
    ...EXCL_ADMIN,
    OR: [
      // active = pagante real (trialEnd é só registro histórico)
      { planStatus: "active" },
      // canceled/refunded que pagaram direto (sem trial) e depois cancelaram
      { planStatus: { in: ["canceled", "refunded", "disputed"] }, trialEnd: null },
    ],
  };

  const [allTimePaid, allTimeAdSpendAgg] = await Promise.all([
    // Total de usuários que já pagaram alguma vez (excl. free manual e trial ativo)
    prisma.user.count({ where: PAID_EVER_FILTER }),
    // Total de gasto com ads de todos os tempos
    prisma.adSpend.aggregate({ _sum: { amountBrl: true } }),
  ]);
  // Pagantes no período = charges succeeded (sem reembolso) no Stripe
  const newSubsInPeriod = stripeInvoices.length;

  const allTimeAdSpendBrl = allTimeAdSpendAgg._sum.amountBrl || 0;
  const allTimeAdSpendWithTax = allTimeAdSpendBrl * (1 + metaTaxRate);

  // CAC do período: gasto ads do período (com imposto Meta) / novos pagantes do período
  const cacPeriod = newSubsInPeriod > 0 && adSpendWithTax > 0
    ? adSpendWithTax / newSubsInPeriod : null;

  // allTimePaidTotal: apenas pagantes reais do DB (stripeOnlyChurned excluído — são contas de teste/phantom)
  const allTimePaidTotal = allTimePaid;

  // Helper: converte UTC para BRT (UTC-3) ao agrupar por dia
  const toBRT = (d: Date) => new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // Novos trials por dia (data de criação do user)
  const newTrialUsers = await prisma.user.findMany({
    where: { createdAt: dateFilter, trialEnd: { not: null }, stripeCustomerId: { not: null }, ...EXCL_ADMIN },
    select: { createdAt: true },
  });
  const newTrialsByDay = new Map<string, number>();
  for (const u of newTrialUsers) {
    const date = toBRT(u.createdAt);
    newTrialsByDay.set(date, (newTrialsByDay.get(date) || 0) + 1);
  }

  // Ad spend por dia
  const adSpendByDay = new Map<string, number>();
  for (const a of adSpends) {
    const dateStr = a.date.toISOString().slice(0, 10);
    adSpendByDay.set(dateStr, (adSpendByDay.get(dateStr) || 0) + a.amountBrl);
  }

  // Trials convertidos por dia (data de conversão = trialEnd, quando cobrança passou)
  const convertedTrials = await prisma.user.findMany({
    where: {
      planStatus: "active",
      trialEnd: { not: null }, // inclui upgrades antecipados (trialEnd futuro mas já pagou)
      stripeCustomerId: { not: null },
      ...EXCL_ADMIN,
    },
    select: { trialEnd: true, createdAt: true },
  });
  // Convertidos agrupados pela data de CRIAÇÃO (dia que o trial iniciou)
  // Assim o CAC reflete o retorno real do investimento daquele dia
  const convertedByDay = new Map<string, number>();
  for (const u of convertedTrials) {
    if (u.createdAt) {
      const date = toBRT(u.createdAt);
      convertedByDay.set(date, (convertedByDay.get(date) || 0) + 1);
    }
  }

  // Excluir admins e amigos com acesso manual — usado em pagantes + funil
  const EXCL_FUNNEL_EMAILS = [...adminEmails, "marcoajpioli@gmail.com"];
  const customerCache = new Map<string, { name: string; email: string; deleted: boolean }>();
  async function getCust(custId: string) {
    if (customerCache.has(custId)) return customerCache.get(custId)!;
    try {
      const c = await stripe.customers.retrieve(custId) as { deleted?: boolean; name?: string; email?: string };
      const result = { name: c.name || "?", email: c.email || "?", deleted: !!c.deleted };
      customerCache.set(custId, result);
      return result;
    } catch { const r = { name: "?", email: "?", deleted: true }; customerCache.set(custId, r); return r; }
  }

  // Buscar todas as subs em PARALELO com customer expandido (zero chamadas extras)
  const [funnelActive, funnelTrialing, funnelPastDue, funnelCanceled] = await Promise.all([
    stripe.subscriptions.list({ status: "active", limit: 100, expand: ["data.customer"] }),
    stripe.subscriptions.list({ status: "trialing", limit: 100, expand: ["data.customer"] }),
    stripe.subscriptions.list({ status: "past_due", limit: 100, expand: ["data.customer"] }),
    stripe.subscriptions.list({ status: "canceled", limit: 100, expand: ["data.customer"] }),
  ]);

  // Pagantes e convertidos por dia — 100% baseado nas subs ATIVAS do Stripe
  const newSubsByDay = new Map<string, number>();
  const convertedByDayStripe = new Map<string, number>();

  // Usar funnelActive (já tem customer expandido — zero chamadas extras)
  for (const sub of funnelActive.data) {
    const cust = sub.customer as unknown as { id: string; deleted?: boolean; email?: string };
    if (!cust?.email || cust.deleted || EXCL_FUNNEL_EMAILS.includes(cust.email.toLowerCase())) continue;
    const date = toBRT(new Date(sub.created * 1000));
    newSubsByDay.set(date, (newSubsByDay.get(date) || 0) + 1);
    if (sub.trial_end || sub.metadata?.fromTrial === "true") {
      convertedByDayStripe.set(date, (convertedByDayStripe.get(date) || 0) + 1);
    }
  }

  // Enriquecer daily com dados de marketing (100% Stripe como fonte)
  // newSubs = TOTAL pagantes ativos cuja sub foi criada nesse dia (Stripe)
  // newTrials = users que iniciaram trial nesse dia (DB)
  // converted = subset dos pagantes que vieram de trial (Stripe: sub ativa com trial_end)
  const daily = dailyBase.map((d) => ({
    ...d,
    adSpend: Math.round((adSpendByDay.get(d.date) || 0) * 100) / 100,
    newSubs: newSubsByDay.get(d.date) || 0,
    newTrials: newTrialsByDay.get(d.date) || 0,
    converted: convertedByDayStripe.get(d.date) || 0,
  }));

  // CAC histórico: total gasto ads / total pagantes histórico (inclui churned fora do DB)
  const cacAllTime = allTimePaidTotal > 0 && allTimeAdSpendWithTax > 0
    ? allTimeAdSpendWithTax / allTimePaidTotal : null;
  const churned = effectiveTotalCanceled + effectiveTotalRefunded;
  const churnRateCumulative = allTimePaidTotal > 0 ? churned / allTimePaidTotal : 0;

  // Payback = CAC / ARPU (em meses)
  const paybackPeriod = cacPeriod != null && arpu > 0 ? cacPeriod / arpu : null;
  const paybackAllTime = cacAllTime != null && arpu > 0 ? cacAllTime / arpu : null;

  // Cenários de LTV — conservadores para B2C (não depende de dados históricos)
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
    const ltvCac = ltv != null && cacAllTime != null && cacAllTime > 0
      ? Math.round(ltv / cacAllTime * 10) / 10 : null;
    // CAC ideal para que LTV:CAC ≥ 3x nesse cenário
    const cacIdeal = ltv != null ? Math.round(ltv / 3 * 100) / 100 : null;
    // Payback com CAC ideal = CAC_ideal / ARPU (em meses)
    const paybackIdeal = cacIdeal != null && arpu > 0 ? Math.round(cacIdeal / arpu * 10) / 10 : null;
    return { ...s, ltv, avgMonths, ltvCac, cacIdeal, paybackIdeal };
  });

  // LTV estimado fixado em 20% churn (cenário "Realista" — mais honesto que dividir churn histórico por 12)
  const ltvEst = arpu > 0 ? Math.round(arpu / 0.20 * 100) / 100 : null;
  const ltvCacRatio = ltvEst != null && cacAllTime != null && cacAllTime > 0
    ? Math.round(ltvEst / cacAllTime * 10) / 10 : null;

  // CAC ideal para LTV:CAC ≥ 3x (baseado no LTV@20%)
  const cacIdeal = ltvEst != null ? Math.round(ltvEst / 3 * 100) / 100 : null;
  // Payback com CAC ideal
  const paybackIdeal = cacIdeal != null && arpu > 0 ? Math.round(cacIdeal / arpu * 10) / 10 : null;

  // ── 8. Trial funnel — 100% baseado no Stripe (dedup por email) ──
  // Excluir admins e amigos com acesso manual

  // Buscar todas as subs de todos os status no Stripe
  type TrialSub = { name: string; email: string; status: string; created: number; hadTrial: boolean; trialEnd: number | null; cancelAt: number | null; plan: string };
  const trialSubsByStatus: Record<string, TrialSub[]> = { active: [], trialing: [], past_due: [], canceled: [] };

  // Reutilizar subs já buscadas acima
  const funnelSubsAll = { active: funnelActive.data, trialing: funnelTrialing.data, past_due: funnelPastDue.data, canceled: funnelCanceled.data };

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
        plan: s.metadata?.plan || "monthly",
      });
    }
  }

  // Dedup por email (prioridade: active > trialing > past_due > canceled)
  const seenEmails = new Set<string>();
  const dedupSubs: TrialSub[] = [];
  for (const status of ["active", "trialing", "past_due", "canceled"]) {
    for (const s of trialSubsByStatus[status as keyof typeof trialSubsByStatus] || []) {
      if (seenEmails.has(s.email.toLowerCase())) continue;
      seenEmails.add(s.email.toLowerCase());
      dedupSubs.push(s);
    }
  }

  // Filtrar só quem passou por trial
  const allTrialSubs = dedupSubs.filter(s => s.hadTrial || s.status === "trialing" || s.status === "past_due");

  // Categorizar
  const trialActiveList = allTrialSubs.filter(s => s.status === "trialing" && !s.cancelAt);
  const trialCanceledRenewal = allTrialSubs.filter(s => s.status === "trialing" && !!s.cancelAt).length;
  const trialConverted = allTrialSubs.filter(s => s.status === "active").length;
  const trialPastDue = allTrialSubs.filter(s => s.status === "past_due").length;
  const trialCanceledCount = allTrialSubs.filter(s => s.status === "canceled").length;
  const trialNotConverted = trialPastDue + trialCanceledRenewal + trialCanceledCount;
  const effectiveTrialing = trialActiveList.length;

  const totalTrialStarted = allTrialSubs.length;
  const trialConversionRate = totalTrialStarted > 0
    ? Math.round((trialConverted / totalTrialStarted) * 1000) / 10 : null;
  const trialChurnRate = totalTrialStarted > 0
    ? Math.round((trialNotConverted / totalTrialStarted) * 1000) / 10 : null;

  // Receita potencial: só trials ativos sem cancelamento
  const trialPotentialRevenue = trialActiveList.reduce((sum, s) => {
    const plan = (s.plan || "monthly") as keyof typeof PLAN_INVOICE_BRL;
    return sum + (PLAN_INVOICE_BRL[plan] ?? PLAN_INVOICE_BRL.monthly);
  }, 0);

  // Distribuição dia a dia (1–7 dias restantes)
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

  // LP origin e cohort não disponíveis via Stripe — usar dados simplificados
  const trialByLpOrigin: { origin: string; started: number; inTrial: number; converted: number; canceled: number; conversionRate: number | null }[] = [];
  const trialCohortByWeek: { week: string; started: number; converted: number; inTrial: number; canceled: number; conversionRate: number | null }[] = [];

  return NextResponse.json({
    // MRR / ARR
    mrr: Math.round(mrr * 100) / 100,
    arr: Math.round(arr * 100) / 100,
    arpu: Math.round(arpu * 100) / 100,
    totalActive,
    totalTrialing: effectiveTrialing, // do Stripe (trials ativos sem cancelamento)
    totalCanceled: trialCanceledRenewal + trialPastDue + trialCanceledCount, // renovação + cobrança falhou + canceladas
    totalRefunded: effectiveTotalRefunded,
    // Planos ativos
    planCounts,
    subscriptionBreakdown,
    // Período
    period: { days, since: since.toISOString(), isMax: isMax || false },
    grossRevenue: Math.round(grossPeriod * 100) / 100,
    refundAmount: Math.round(refundAmountBrl * 100) / 100,
    refunds: refundList,
    stripeFees: Math.round(feesPeriod * 100) / 100,
    netRevenue: Math.round(netRevenuePeriod * 100) / 100,
    // Custos
    adSpendPeriod: Math.round(adSpendPeriod * 100) / 100,
    metaTaxAmount: Math.round(metaTaxAmount * 100) / 100,
    adSpendWithTax: Math.round(adSpendWithTax * 100) / 100,
    aiCostBrl: Math.round(aiCostBrl * 100) / 100,
    taxAmount: Math.round(taxAmount * 100) / 100,
    taxRate: parseFloat(configMap["tax_rate"] || "0"),
    otherCostsMonthly,
    otherCostsPeriod,
    netProfit: Math.round(netProfit * 100) / 100,
    margin: netRevenuePeriod > 0 ? Math.round((netProfit / netRevenuePeriod) * 1000) / 10 : 0,
    // Detalhes
    daily,
    planRevenue: planRevMap,
    adSpends: adSpends.map((a) => ({
      id: a.id,
      date: a.date.toISOString().slice(0, 10),
      platform: a.platform,
      amountBrl: a.amountBrl,
      notes: a.notes,
    })),
    configs: configMap,
    recurringCosts: recurringCosts.map(c => ({
      id: c.id, description: c.description, category: c.category,
      costCents: c.costCents, notes: c.notes,
    })),
    // CAC & acquisition (apenas pagantes reais — trials excluídos)
    cac: {
      newSubsInPeriod,
      allTimePaid: allTimePaidTotal,
      allTimeAdSpendBrl: Math.round(allTimeAdSpendWithTax * 100) / 100,
      cacPeriod: cacPeriod != null ? Math.round(cacPeriod * 100) / 100 : null,
      cacAllTime: cacAllTime != null ? Math.round(cacAllTime * 100) / 100 : null,
      paybackPeriod: paybackPeriod != null ? Math.round(paybackPeriod * 10) / 10 : null,
      paybackAllTime: paybackAllTime != null ? Math.round(paybackAllTime * 10) / 10 : null,
      churnRate: Math.round(churnRateCumulative * 1000) / 10,
      ltv: ltvEst,
      ltvCacRatio,
      cacIdeal,
      paybackIdeal,
      ltvScenarios,
    },
    // Trial funnel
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
      byLpOrigin: trialByLpOrigin,
      cohortByWeek: trialCohortByWeek,
    },
  });
}
