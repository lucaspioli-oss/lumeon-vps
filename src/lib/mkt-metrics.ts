import { prisma } from "@/lib/db";

/**
 * Métricas da central de operação de marketing (/mkt).
 *
 * Princípio que governa este módulo (ver docs do projeto de marketing):
 * toda métrica que envolve dinheiro é calculada contra o Postgres, nunca
 * contra painel de plataforma. O CAC do pixel reportava R$30 quando o real,
 * cruzado com esta base, era R$501 — 16x de diferença.
 *
 * Duas separações que NÃO podem ser desfeitas ao mexer aqui:
 *  1. "pagante" exclui plan='courtesy' (9 cortesias inflavam o número para 40).
 *  2. `User.plan` registra o plano PRETENDIDO no trial, não uma venda. Venda
 *     real = stripeSubId ou iapOriginalTransactionId presentes.
 */

const CACHE_TTL_MS = 5 * 60 * 1000;
let cache: { at: number; data: MktMetrics } | null = null;

// Preços praticados, em centavos/mês normalizado.
const MRR_BY_PLAN: Record<string, number> = {
  monthly: 2990,
  quarterly: 2497, // 74,90 / 3
  annual: 1908, // 229,00 / 12
};

export interface UsageBand {
  band: string;
  label: string;
  users: number;
  active: number;
  retention: number;
}

export interface CohortRow {
  month: string;
  signups: number;
  active: number;
  retention: number;
}

export interface ChannelRow {
  source: string;
  signups: number;
  active: number;
  retention: number;
}

export interface FunnelStep {
  label: string;
  value: number;
  pct: number;
}

export interface LpStep {
  event: string;
  label: string;
  sessions: number;
}

export interface WeeklyPoint {
  week: string;
  sessions: number;
}

export interface MktMetrics {
  generatedAt: string;
  overview: {
    totalUsers: number;
    payingUsers: number;
    courtesyUsers: number;
    trialing: number;
    canceled: number;
    pastDue: number;
    refunded: number;
    mrrCents: number;
    signups7d: number;
    signups30d: number;
    avgLifetimeDays: number | null;
    realSubscriptions: number;
    activeSubscriptions: number;
  };
  usageBands: UsageBand[];
  usageFunnel: FunnelStep[];
  cohorts: CohortRow[];
  channels: ChannelRow[];
  lpFunnel: LpStep[];
  weeklyTraffic: WeeklyPoint[];
  planMix: { plan: string; count: number }[];
}

function pct(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function n(v: unknown): number {
  if (v === null || v === undefined) return 0;
  return typeof v === "bigint" ? Number(v) : Number(v);
}

/**
 * Faixas de uso. "Uso" é medido por dias registrados (`Day`), que é o proxy
 * mais fiel de sessão real — hábitos sozinhos subestimam quem usa finanças
 * ou refeições.
 *
 * O limiar de 21 dias não é arbitrário: abaixo dele a retenção fica em 5-12%
 * e é praticamente indiferente ao esforço; acima, salta para ~82%. É um
 * degrau, não uma curva.
 */
async function getUsageBands(): Promise<UsageBand[]> {
  const rows = await prisma.$queryRaw<
    { band: string; users: bigint; active: bigint }[]
  >`
    WITH u AS (
      SELECT
        "User".id,
        "User"."planStatus",
        (SELECT count(*) FROM "Day" d WHERE d."userId" = "User".id) AS dias
      FROM "User"
      WHERE "User".plan IS NOT NULL AND "User".plan <> 'courtesy'
    )
    SELECT
      CASE
        WHEN dias = 0 THEN 'a_zero'
        WHEN dias < 3 THEN 'b_1_2'
        WHEN dias < 7 THEN 'c_3_6'
        WHEN dias < 21 THEN 'd_7_20'
        ELSE 'e_21plus'
      END AS band,
      count(*) AS users,
      count(*) FILTER (WHERE "planStatus" = 'active') AS active
    FROM u
    GROUP BY 1
    ORDER BY 1
  `;

  const labels: Record<string, string> = {
    a_zero: "Zero uso",
    b_1_2: "1–2 dias",
    c_3_6: "3–6 dias",
    d_7_20: "7–20 dias",
    e_21plus: "21+ dias",
  };

  return Object.keys(labels).map((band) => {
    const row = rows.find((r) => r.band === band);
    const users = n(row?.users);
    const active = n(row?.active);
    return { band, label: labels[band], users, active, retention: pct(active, users) };
  });
}

/** Funil de uso real: cadastro → trial → alguma ação → 3d → 7d → 21d. */
async function getUsageFunnel(): Promise<FunnelStep[]> {
  const [row] = await prisma.$queryRaw<
    {
      total: bigint;
      trial: bigint;
      any_use: bigint;
      d3: bigint;
      d7: bigint;
      d21: bigint;
    }[]
  >`
    WITH u AS (
      SELECT
        "User".id,
        "User"."trialEnd",
        (SELECT count(*) FROM "Day" d WHERE d."userId" = "User".id) AS dias,
        (SELECT count(*) FROM "Completion" c WHERE c."userId" = "User".id)
          + (SELECT count(*) FROM "Meal" m WHERE m."userId" = "User".id)
          + (SELECT count(*) FROM "Task" t WHERE t."userId" = "User".id)
          + (SELECT count(*) FROM "Transaction" tr WHERE tr."userId" = "User".id) AS acoes
      FROM "User"
    )
    SELECT
      count(*) AS total,
      count(*) FILTER (WHERE "trialEnd" IS NOT NULL) AS trial,
      count(*) FILTER (WHERE dias > 0 OR acoes > 0) AS any_use,
      count(*) FILTER (WHERE dias >= 3) AS d3,
      count(*) FILTER (WHERE dias >= 7) AS d7,
      count(*) FILTER (WHERE dias >= 21) AS d21
    FROM u
  `;

  const total = n(row?.total);
  const steps: [string, number][] = [
    ["Cadastros", total],
    ["Iniciaram trial", n(row?.trial)],
    ["Tiveram algum uso", n(row?.any_use)],
    ["Usaram 3+ dias", n(row?.d3)],
    ["Usaram 7+ dias", n(row?.d7)],
    ["Cruzaram 21 dias", n(row?.d21)],
  ];

  return steps.map(([label, value]) => ({ label, value, pct: pct(value, total) }));
}

async function getCohorts(): Promise<CohortRow[]> {
  const rows = await prisma.$queryRaw<
    { month: string; signups: bigint; active: bigint }[]
  >`
    SELECT
      to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS month,
      count(*) AS signups,
      count(*) FILTER (WHERE "planStatus" = 'active') AS active
    FROM "User"
    GROUP BY 1
    ORDER BY 1 DESC
    LIMIT 12
  `;
  return rows.map((r) => {
    const signups = n(r.signups);
    const active = n(r.active);
    return { month: r.month, signups, active, retention: pct(active, signups) };
  });
}

async function getChannels(): Promise<ChannelRow[]> {
  const rows = await prisma.$queryRaw<
    { source: string; signups: bigint; active: bigint }[]
  >`
    SELECT
      coalesce(nullif(lower("lpUtmSource"), ''), '(orgânico/direto)') AS source,
      count(*) AS signups,
      count(*) FILTER (WHERE "planStatus" = 'active') AS active
    FROM "User"
    GROUP BY 1
    ORDER BY 2 DESC
    LIMIT 10
  `;
  return rows.map((r) => {
    const signups = n(r.signups);
    const active = n(r.active);
    return { source: r.source, signups, active, retention: pct(active, signups) };
  });
}

async function getLpFunnel(): Promise<LpStep[]> {
  const rows = await prisma.$queryRaw<{ event: string; sessions: bigint }[]>`
    SELECT event, count(DISTINCT "sessionId") AS sessions
    FROM "LpEvent"
    WHERE "createdAt" > now() - interval '30 days'
      AND event IN ('page_view','scroll_depth','cta_click','checkout_open','plan_select','checkout_abandon')
    GROUP BY 1
  `;
  const order: [string, string][] = [
    ["page_view", "Visitaram a página"],
    ["scroll_depth", "Rolaram a página"],
    ["cta_click", "Clicaram no CTA"],
    ["checkout_open", "Abriram o checkout"],
    ["plan_select", "Selecionaram plano"],
    ["checkout_abandon", "Abandonaram o checkout"],
  ];
  return order.map(([event, label]) => ({
    event,
    label,
    sessions: n(rows.find((r) => r.event === event)?.sessions),
  }));
}

async function getWeeklyTraffic(): Promise<WeeklyPoint[]> {
  const rows = await prisma.$queryRaw<{ week: string; sessions: bigint }[]>`
    SELECT
      to_char(date_trunc('week', "createdAt"), 'DD/MM') AS week,
      count(DISTINCT "sessionId") AS sessions
    FROM "LpEvent"
    WHERE "createdAt" > now() - interval '10 weeks' AND event = 'page_view'
    GROUP BY date_trunc('week', "createdAt")
    ORDER BY date_trunc('week', "createdAt")
  `;
  return rows.map((r) => ({ week: r.week, sessions: n(r.sessions) }));
}

async function getOverview(): Promise<MktMetrics["overview"]> {
  const [row] = await prisma.$queryRaw<
    {
      total: bigint;
      paying: bigint;
      courtesy: bigint;
      trialing: bigint;
      canceled: bigint;
      past_due: bigint;
      refunded: bigint;
      signups7d: bigint;
      signups30d: bigint;
      real_subs: bigint;
      active_subs: bigint;
    }[]
  >`
    SELECT
      count(*) AS total,
      count(*) FILTER (WHERE "planStatus" = 'active' AND plan <> 'courtesy') AS paying,
      count(*) FILTER (WHERE plan = 'courtesy') AS courtesy,
      count(*) FILTER (WHERE "planStatus" = 'trialing') AS trialing,
      count(*) FILTER (WHERE "planStatus" = 'canceled') AS canceled,
      count(*) FILTER (WHERE "planStatus" = 'past_due') AS past_due,
      count(*) FILTER (WHERE "planStatus" = 'refunded') AS refunded,
      count(*) FILTER (WHERE "createdAt" > now() - interval '7 days') AS signups7d,
      count(*) FILTER (WHERE "createdAt" > now() - interval '30 days') AS signups30d,
      count(*) FILTER (WHERE "stripeSubId" IS NOT NULL OR "iapOriginalTransactionId" IS NOT NULL) AS real_subs,
      count(*) FILTER (WHERE ("stripeSubId" IS NOT NULL OR "iapOriginalTransactionId" IS NOT NULL) AND "planStatus" = 'active') AS active_subs
    FROM "User"
  `;

  const planRows = await prisma.$queryRaw<{ plan: string; count: bigint }[]>`
    SELECT plan, count(*) AS count
    FROM "User"
    WHERE "planStatus" = 'active' AND plan IS NOT NULL AND plan <> 'courtesy'
    GROUP BY 1
  `;
  const mrrCents = planRows.reduce(
    (acc, r) => acc + (MRR_BY_PLAN[r.plan] ?? 0) * n(r.count),
    0,
  );

  const [life] = await prisma.$queryRaw<{ avg_days: number | null }[]>`
    SELECT round(avg(EXTRACT(epoch FROM ("updatedAt" - "createdAt")) / 86400)::numeric, 1) AS avg_days
    FROM "User"
    WHERE "planStatus" = 'canceled'
  `;

  return {
    totalUsers: n(row?.total),
    payingUsers: n(row?.paying),
    courtesyUsers: n(row?.courtesy),
    trialing: n(row?.trialing),
    canceled: n(row?.canceled),
    pastDue: n(row?.past_due),
    refunded: n(row?.refunded),
    mrrCents,
    signups7d: n(row?.signups7d),
    signups30d: n(row?.signups30d),
    avgLifetimeDays: life?.avg_days != null ? Number(life.avg_days) : null,
    realSubscriptions: n(row?.real_subs),
    activeSubscriptions: n(row?.active_subs),
  };
}

async function getPlanMix(): Promise<{ plan: string; count: number }[]> {
  const rows = await prisma.$queryRaw<{ plan: string; count: bigint }[]>`
    SELECT plan, count(*) AS count
    FROM "User"
    WHERE "planStatus" = 'active' AND plan IS NOT NULL
    GROUP BY 1
    ORDER BY 2 DESC
  `;
  return rows.map((r) => ({ plan: r.plan, count: n(r.count) }));
}

export async function getMktMetrics(force = false): Promise<MktMetrics> {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.data;

  const [overview, usageBands, usageFunnel, cohorts, channels, lpFunnel, weeklyTraffic, planMix] =
    await Promise.all([
      getOverview(),
      getUsageBands(),
      getUsageFunnel(),
      getCohorts(),
      getChannels(),
      getLpFunnel(),
      getWeeklyTraffic(),
      getPlanMix(),
    ]);

  const data: MktMetrics = {
    generatedAt: new Date().toISOString(),
    overview,
    usageBands,
    usageFunnel,
    cohorts,
    channels,
    lpFunnel,
    weeklyTraffic,
    planMix,
  };

  cache = { at: Date.now(), data };
  return data;
}
