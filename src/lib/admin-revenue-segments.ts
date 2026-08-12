import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { getCacheEntry, setCacheEntry } from "@/lib/admin-revenue-cache";
import { computeGlobal, resolveSince, type GlobalRevenue } from "@/lib/admin-revenue";
import { normalizeUserLocale, LOCALES, UNCLASSIFIED, type Locale } from "@/lib/meta-accounts";
import { getSegmentedSpend, totalsByLocale, totalsByAccount, dailySpend } from "@/lib/meta-segments";
import { getMetaAccounts } from "@/lib/meta-accounts";

// Receita segmentada por idioma (pt/en/es), reaproveitando o computeGlobal
// (cacheado) para os dados all-time. NÃO altera o cálculo do "Geral" — este
// módulo é aditivo e alimenta apenas as abas por idioma + o filtro por conta do
// /admin/revenue.
//
// Atribuição:
//  - Receita/usuários → User.locale (null/pt-BR → pt; a base pré-i18n é toda BR).
//  - Gasto/ROAS-Meta  → camada meta-segments (por conta + idioma da campanha),
//    respeitando o cutoff de cada conta. O filtro por conta afeta SÓ o gasto
//    (a receita não é atribuível a uma conta de anúncio).

const META_TAX_RATE = 0.13;
const STRIPE_FEE_PCT = 0.034;
const STRIPE_FEE_FIXED = 0.6;
const CURRENT_EQUIV: Record<string, number> = { monthly: 29.9, quarterly: 24.9, annual: 19.9 };

export interface LocaleRevenue {
  locale: Locale;
  // usuários
  totalActive: number;
  totalTrialing: number;
  planCounts: Record<string, number>;
  // recorrência
  mrr: number;
  arr: number;
  arpu: number;
  // período (financeiro)
  grossRevenue: number;
  stripeFees: number;
  refundAmount: number;
  netRevenue: number;
  // aquisição / mídia
  newPayersInPeriod: number;
  adSpendBrl: number; // sem imposto
  adSpendWithTax: number;
  metaConversionValueBrl: number;
  cac: number | null;
  payback: number | null; // meses (CAC ÷ ARPU)
  roas: number | null; // netRevenue período ÷ adSpendWithTax
  roasMeta: number | null; // conversionValue Meta ÷ spend
  // trial funnel (aproximado por período/coorte)
  trialStarted: number;
  trialConverted: number;
  trialConversionRate: number | null;
  // série diária
  daily: Array<{ date: string; gross: number; adSpend: number; newPayers: number }>;
}

export interface SegmentBreakdown {
  period: { since: string; until: string | null; days: number; isMax: boolean };
  accountsSelected: string[]; // ids das contas incluídas no gasto (todas = [])
  accounts: Array<{ id: string; label: string }>; // todas as contas configuradas
  byLocale: Record<Locale, LocaleRevenue>;
  // gasto de campanha que não casou com idioma (visível, nunca some em silêncio)
  unclassified: { spendBrl: number };
  spendByAccount: Array<{ accountId: string; label: string; spendBrl: number }>;
  // soma do gasto segmentado no período (p/ conferência com o Geral/AdSpend)
  segmentedSpendTotal: number;
}

interface LocaleAgg {
  totalActive: number;
  totalTrialing: number;
  planCounts: Record<string, number>;
  mrr: number;
  gross: number;
  fees: number;
  refundAmount: number;
  newPayers: number;
  adSpendBrl: number;
  metaConversionValueBrl: number;
  trialStarted: number;
  trialConverted: number;
  grossByDay: Map<string, number>;
  newPayersByDay: Map<string, number>;
}

function emptyAgg(): LocaleAgg {
  return {
    totalActive: 0, totalTrialing: 0, planCounts: {}, mrr: 0,
    gross: 0, fees: 0, refundAmount: 0, newPayers: 0,
    adSpendBrl: 0, metaConversionValueBrl: 0, trialStarted: 0, trialConverted: 0,
    grossByDay: new Map(), newPayersByDay: new Map(),
  };
}

async function paginate<T extends { id: string }>(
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

async function getCachedGlobal(): Promise<GlobalRevenue> {
  const hit = await getCacheEntry("global");
  if (hit) return hit.data as GlobalRevenue;
  const g = await computeGlobal();
  await setCacheEntry("global", g);
  return g;
}

const ymd = (d: Date): string => d.toISOString().slice(0, 10);

export async function computeSegmentBreakdown(searchParams: URLSearchParams): Promise<SegmentBreakdown> {
  const since = await resolveSince(searchParams);
  const untilParam = searchParams.get("until");
  const until = untilParam ? new Date(untilParam + "T23:59:59") : null;
  const isMax = searchParams.get("max") === "true";
  const days = Math.round(((until ?? new Date()).getTime() - since.getTime()) / 86_400_000) + 1;

  const accountsParam = searchParams.get("accounts");
  const accountIds = accountsParam
    ? accountsParam.split(",").map((s) => s.trim().replace(/^act_/, "")).filter(Boolean)
    : undefined;

  const adminEmails = (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  const EXCL_ADMIN = adminEmails.length > 0 ? { NOT: { email: { in: adminEmails } } } : {};

  const now = new Date();
  const sinceUnix = Math.floor(since.getTime() / 1000);
  const untilUnix = until ? Math.floor(until.getTime() / 1000) : Math.floor(now.getTime() / 1000);

  // ── 1. Usuários com Stripe (dataset pequeno) → locale map + counts + trial ──
  const users = await prisma.user.findMany({
    where: { stripeCustomerId: { not: null }, ...EXCL_ADMIN },
    select: { stripeCustomerId: true, locale: true, planStatus: true, plan: true, trialEnd: true, createdAt: true },
  });

  const localeByCustomer = new Map<string, Locale>();
  const agg: Record<Locale, LocaleAgg> = { pt: emptyAgg(), en: emptyAgg(), es: emptyAgg() };

  for (const u of users) {
    const loc = normalizeUserLocale(u.locale);
    localeByCustomer.set(u.stripeCustomerId!, loc);
    const a = agg[loc];

    if (u.planStatus === "active") {
      a.totalActive++;
      a.planCounts[u.plan || "monthly"] = (a.planCounts[u.plan || "monthly"] || 0) + 1;
    }
    const inTrial = u.planStatus === "trialing" || (u.planStatus === "active" && u.trialEnd != null && u.trialEnd > now);
    if (inTrial) a.totalTrialing++;

    // Trial funnel (coorte do período): quem começou trial dentro do período.
    if (u.trialEnd != null && u.createdAt >= since && (!until || u.createdAt <= until)) {
      a.trialStarted++;
      // converteu = trial já terminou e continua ativo (pagando)
      if (u.planStatus === "active" && u.trialEnd <= now) a.trialConverted++;
    }
  }

  // ── 2. MRR por idioma (subs ativas do Stripe → customer → locale) ──
  const activeSubs = await paginate<import("stripe").Stripe.Subscription>(
    (p) => stripe.subscriptions.list({ ...p, status: "active", expand: ["data.customer"] }) as Promise<{ data: import("stripe").Stripe.Subscription[]; has_more: boolean }>,
    { limit: 100 },
  ).catch(() => [] as import("stripe").Stripe.Subscription[]);

  for (const sub of activeSubs) {
    const custId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
    if (!custId) continue;
    const loc = localeByCustomer.get(custId) ?? "pt";
    const item = sub.items.data[0];
    if (!item?.price) continue;
    const unitAmount = item.price.unit_amount || 0;
    const interval = item.price.recurring?.interval || "month";
    const intervalCount = item.price.recurring?.interval_count || 1;
    const intervalMonths = interval === "year" ? 12 * intervalCount : intervalCount;
    agg[loc].mrr += (unitAmount / 100) / intervalMonths;
  }

  // ── 3. Receita do período (charges) + reembolsos, atribuídos por locale ──
  const chargesDateFilter = { created: { gte: sinceUnix, ...(until ? { lte: untilUnix } : {}) } };
  const [charges, refunds] = await Promise.all([
    paginate<import("stripe").Stripe.Charge>((p) => stripe.charges.list(p) as Promise<{ data: import("stripe").Stripe.Charge[]; has_more: boolean }>, { ...chargesDateFilter, limit: 100 })
      .catch(() => [] as import("stripe").Stripe.Charge[]),
    paginate<import("stripe").Stripe.Refund>((p) => stripe.refunds.list(p) as Promise<{ data: import("stripe").Stripe.Refund[]; has_more: boolean }>, { ...chargesDateFilter, limit: 100, expand: ["data.charge"] })
      .catch(() => [] as import("stripe").Stripe.Refund[]),
  ]);

  for (const c of charges) {
    if (c.status !== "succeeded") continue;
    const custId = (c.customer as string) || "";
    const loc = localeByCustomer.get(custId) ?? "pt";
    const a = agg[loc];
    const amountBrl = c.amount / 100;
    const dateKey = new Date(c.created * 1000).toISOString().slice(0, 10);
    a.gross += amountBrl;
    a.grossByDay.set(dateKey, (a.grossByDay.get(dateKey) || 0) + amountBrl);
    if (!c.refunded) a.fees += amountBrl * STRIPE_FEE_PCT + STRIPE_FEE_FIXED;
  }

  for (const r of refunds) {
    if (r.status !== "succeeded") continue;
    const charge = typeof r.charge === "string" ? null : r.charge;
    const custId = (charge?.customer as string) || "";
    const loc = localeByCustomer.get(custId) ?? "pt";
    agg[loc].refundAmount += r.amount / 100;
  }

  // ── 4. Novos pagantes no período (1ª charge all-time via computeGlobal) ──
  const global = await getCachedGlobal();
  for (const f of global._raw.firstChargeByCustomer) {
    if (f.created >= sinceUnix && f.created <= untilUnix && !f.refunded) {
      const loc = localeByCustomer.get(f.customer) ?? "pt";
      const a = agg[loc];
      a.newPayers++;
      const dateKey = new Date(f.created * 1000).toISOString().slice(0, 10);
      a.newPayersByDay.set(dateKey, (a.newPayersByDay.get(dateKey) || 0) + 1);
    }
  }

  // ── 5. Gasto/ROAS-Meta por idioma (camada segmentada) ──
  const spendRows = await getSegmentedSpend({ since, until, accountIds });
  const spendByLocale = totalsByLocale(spendRows);
  for (const l of LOCALES) {
    agg[l].adSpendBrl = spendByLocale[l].spendBrl;
    agg[l].metaConversionValueBrl = spendByLocale[l].conversionValueBrl;
  }
  const unclassifiedSpend = spendByLocale[UNCLASSIFIED]?.spendBrl || 0;
  const byAccount = totalsByAccount(spendRows);
  const spendByAccount = Object.entries(byAccount).map(([accountId, v]) => ({
    accountId, label: v.label, spendBrl: v.spendBrl,
  }));
  const segmentedSpendTotal = Math.round(spendRows.reduce((s, r) => s + r.spendBrl, 0) * 100) / 100;

  // ── 6. Consolida por idioma ──
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const byLocale = {} as Record<Locale, LocaleRevenue>;
  for (const l of LOCALES) {
    const a = agg[l];
    const netRevenue = a.gross - a.fees - a.refundAmount;
    const adSpendWithTax = a.adSpendBrl * (1 + META_TAX_RATE);
    const arpu = a.totalActive > 0 ? a.mrr / a.totalActive : 0;
    const cac = a.newPayers > 0 && adSpendWithTax > 0 ? adSpendWithTax / a.newPayers : null;

    const dailyGasto = new Map(dailySpend(spendRows, l).map((d) => [d.date, d.spendBrl]));
    const dayKeys = new Set<string>([...a.grossByDay.keys(), ...a.newPayersByDay.keys(), ...dailyGasto.keys()]);
    const daily = [...dayKeys].sort().map((date) => ({
      date,
      gross: r2(a.grossByDay.get(date) || 0),
      adSpend: r2(dailyGasto.get(date) || 0),
      newPayers: a.newPayersByDay.get(date) || 0,
    }));

    byLocale[l] = {
      locale: l,
      totalActive: a.totalActive,
      totalTrialing: a.totalTrialing,
      planCounts: a.planCounts,
      mrr: r2(a.mrr),
      arr: r2(a.mrr * 12),
      arpu: r2(arpu),
      grossRevenue: r2(a.gross),
      stripeFees: r2(a.fees),
      refundAmount: r2(a.refundAmount),
      netRevenue: r2(netRevenue),
      newPayersInPeriod: a.newPayers,
      adSpendBrl: r2(a.adSpendBrl),
      adSpendWithTax: r2(adSpendWithTax),
      metaConversionValueBrl: r2(a.metaConversionValueBrl),
      cac: cac != null ? r2(cac) : null,
      payback: cac != null && arpu > 0 ? Math.round((cac / arpu) * 10) / 10 : null,
      roas: adSpendWithTax > 0 ? Math.round((netRevenue / adSpendWithTax) * 100) / 100 : null,
      roasMeta: a.adSpendBrl > 0 ? Math.round((a.metaConversionValueBrl / a.adSpendBrl) * 100) / 100 : null,
      trialStarted: a.trialStarted,
      trialConverted: a.trialConverted,
      trialConversionRate: a.trialStarted > 0 ? Math.round((a.trialConverted / a.trialStarted) * 1000) / 10 : null,
      daily,
    };
  }

  return {
    period: { since: since.toISOString(), until: until ? until.toISOString() : null, days, isMax },
    accountsSelected: accountIds ?? [],
    accounts: getMetaAccounts().map((a) => ({ id: a.id, label: a.label })),
    byLocale,
    unclassified: { spendBrl: r2(unclassifiedSpend) },
    spendByAccount,
    segmentedSpendTotal,
  };
}
