import { prisma } from "@/lib/db";
import {
  diagnoseCreative,
  type AdMetrics,
  type CreativeDiagnosis,
  type Benchmarks,
} from "@/lib/creative-metrics-diagnosis";

// Camada de análise: lê MetaInsightDaily + hierarquia e devolve o dashboard já
// "mastigado" — KPIs, funil, tendência 7d vs 7d, recomendação (escalar/manter/
// cortar) por campanha e anúncio, diagnóstico hook/corpo/CTA por anúncio, CAC
// real (ponte com pagantes do Postgres) e o feed de Insights & Ações.

export const CAC_TARGET_BRL = Number(process.env.META_CAC_TARGET_BRL || 30);
// ARPU mensal médio (R$). Se definido, habilita o payback em meses (CAC-real/ARPU).
export const ARPU_BRL = Number(process.env.META_ARPU_BRL || 0);

export type Recommendation = "scale" | "keep" | "cut" | "insufficient";

interface RawInsightRow {
  entityId: string;
  spendBrl: number;
  impressions: number;
  reach: number;
  clicks: number;
  linkClicks: number;
  outboundClicks: number;
  video3s: number;
  videoPlays: number;
  videoP25: number;
  videoP50: number;
  videoP75: number;
  videoP95: number;
  videoP100: number;
  videoThruplay: number;
  videoAvgSec: number;
  landingViews: number;
  contentViews: number;
  initiateCheckout: number;
  purchases: number;
  leads: number;
  registrations: number;
  conversionValue: number;
  conversionValueBrl: number;
  qualityRanking: string | null;
  engagementRanking: string | null;
  conversionRanking: string | null;
}

export interface Aggregate extends RawInsightRow {
  // derivadas (dinheiro sempre em BRL)
  ctr: number;
  linkCtr: number;
  cpmBrl: number;
  cpcBrl: number;
  frequency: number;
  cacMeta: number | null; // spendBrl / purchases
  roas: number | null; // conversionValueBrl / spendBrl (pixel, estimado)
  cpaLanding: number | null; // custo por landing page view
  cpaCheckout: number | null; // custo por checkout iniciado
}

function emptyRow(entityId: string): RawInsightRow {
  return {
    entityId, spendBrl: 0, impressions: 0, reach: 0, clicks: 0, linkClicks: 0, outboundClicks: 0,
    video3s: 0, videoPlays: 0, videoP25: 0, videoP50: 0, videoP75: 0, videoP95: 0, videoP100: 0,
    videoThruplay: 0, videoAvgSec: 0, landingViews: 0, contentViews: 0, initiateCheckout: 0,
    purchases: 0, leads: 0, registrations: 0, conversionValue: 0, conversionValueBrl: 0,
    qualityRanking: null, engagementRanking: null, conversionRanking: null,
  };
}

function addInto(acc: RawInsightRow, r: RawInsightRow) {
  acc.spendBrl += r.spendBrl; acc.impressions += r.impressions; acc.reach += r.reach;
  acc.clicks += r.clicks; acc.linkClicks += r.linkClicks; acc.outboundClicks += r.outboundClicks;
  acc.video3s += r.video3s; acc.videoPlays += r.videoPlays; acc.videoP25 += r.videoP25;
  acc.videoP50 += r.videoP50; acc.videoP75 += r.videoP75; acc.videoP95 += r.videoP95;
  acc.videoP100 += r.videoP100; acc.videoThruplay += r.videoThruplay;
  acc.videoAvgSec = Math.max(acc.videoAvgSec, r.videoAvgSec);
  acc.landingViews += r.landingViews; acc.contentViews += r.contentViews;
  acc.initiateCheckout += r.initiateCheckout; acc.purchases += r.purchases; acc.leads += r.leads;
  acc.registrations += r.registrations; acc.conversionValue += r.conversionValue;
  acc.conversionValueBrl += r.conversionValueBrl;
  // rankings: mantém o último não-nulo (são por ad, variam pouco no período)
  if (r.qualityRanking) acc.qualityRanking = r.qualityRanking;
  if (r.engagementRanking) acc.engagementRanking = r.engagementRanking;
  if (r.conversionRanking) acc.conversionRanking = r.conversionRanking;
}

function derive(r: RawInsightRow): Aggregate {
  const ctr = r.impressions > 0 ? Math.round((r.clicks / r.impressions) * 10000) / 100 : 0;
  const linkCtr = r.impressions > 0 ? Math.round((r.linkClicks / r.impressions) * 10000) / 100 : 0;
  const cpmBrl = r.impressions > 0 ? Math.round((r.spendBrl / r.impressions) * 1000 * 100) / 100 : 0;
  const cpcBrl = r.linkClicks > 0 ? Math.round((r.spendBrl / r.linkClicks) * 100) / 100 : 0;
  const frequency = r.reach > 0 ? Math.round((r.impressions / r.reach) * 100) / 100 : 0;
  const cacMeta = r.purchases > 0 ? Math.round((r.spendBrl / r.purchases) * 100) / 100 : null;
  const roas = r.spendBrl > 0 && r.conversionValueBrl > 0 ? Math.round((r.conversionValueBrl / r.spendBrl) * 100) / 100 : null;
  const cpaLanding = r.landingViews > 0 ? Math.round((r.spendBrl / r.landingViews) * 100) / 100 : null;
  const cpaCheckout = r.initiateCheckout > 0 ? Math.round((r.spendBrl / r.initiateCheckout) * 100) / 100 : null;
  return { ...r, ctr, linkCtr, cpmBrl, cpcBrl, frequency, cacMeta, roas, cpaLanding, cpaCheckout };
}

function toAdMetrics(a: Aggregate): AdMetrics {
  return {
    impressions: a.impressions, spendBrl: a.spendBrl, video3s: a.video3s, videoPlays: a.videoPlays,
    videoP25: a.videoP25, videoP50: a.videoP50, videoP75: a.videoP75, videoP95: a.videoP95,
    videoP100: a.videoP100, videoThruplay: a.videoThruplay, videoAvgSec: a.videoAvgSec,
    linkClicks: a.linkClicks, outboundClicks: a.outboundClicks, ctr: a.ctr, linkCtr: a.linkCtr,
    landingViews: a.landingViews, initiateCheckout: a.initiateCheckout, purchases: a.purchases,
  };
}

function recommend(a: Aggregate): Recommendation {
  if (a.spendBrl < 50 || a.impressions < 1000) return "insufficient";
  if (a.purchases === 0 || (a.cacMeta != null && a.cacMeta > CAC_TARGET_BRL * 2)) return "cut";
  if (a.cacMeta != null && a.cacMeta <= CAC_TARGET_BRL && a.frequency < 3 && a.purchases >= 2) return "scale";
  return "keep";
}

function countriesForLocale(locale: string): string[] {
  const map: Record<string, string[]> = {
    pt: ["BR", "PT"],
    en: ["US", "GB", "CA", "AU", "IE"],
    es: ["ES", "MX", "AR", "CO", "CL", "PE", "UY"],
  };
  return map[locale] || [];
}

interface LoadOpts {
  since: Date;
  until: Date;
  country?: string | null;
  locale?: string | null;
}

function whereClause(level: string, opts: LoadOpts) {
  const countries = opts.country
    ? [opts.country]
    : opts.locale
      ? countriesForLocale(opts.locale)
      : null;
  return {
    level,
    date: { gte: opts.since, lte: opts.until },
    ...(countries ? { country: { in: countries } } : {}),
  };
}

const SELECT_FIELDS = {
  entityId: true, spendBrl: true, impressions: true, reach: true, clicks: true, linkClicks: true,
  outboundClicks: true, video3s: true, videoPlays: true, videoP25: true, videoP50: true,
  videoP75: true, videoP95: true, videoP100: true, videoThruplay: true, videoAvgSec: true,
  landingViews: true, contentViews: true, initiateCheckout: true, purchases: true, leads: true,
  registrations: true, conversionValue: true, conversionValueBrl: true,
  qualityRanking: true, engagementRanking: true, conversionRanking: true,
} as const;

async function loadGrouped(level: string, opts: LoadOpts): Promise<Map<string, RawInsightRow>> {
  const rows = (await prisma.metaInsightDaily.findMany({
    where: whereClause(level, opts),
    select: SELECT_FIELDS,
  })) as RawInsightRow[];
  const map = new Map<string, RawInsightRow>();
  for (const r of rows) {
    let acc = map.get(r.entityId);
    if (!acc) { acc = emptyRow(r.entityId); map.set(r.entityId, acc); }
    addInto(acc, r);
  }
  return map;
}

function median(nums: number[]): number | undefined {
  const arr = nums.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!arr.length) return undefined;
  const mid = Math.floor(arr.length / 2);
  return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
}

export interface Insight {
  id: string;
  severity: "info" | "warning" | "critical" | "opportunity";
  title: string;
  detail: string;
  action: string;
  entityName?: string;
}

export interface CampaignRow {
  id: string;
  name: string;
  status: string | null;
  locale: string | null;
  metrics: Aggregate;
  recommendation: Recommendation;
  cacReal: number | null;
  paybackMonths: number | null;
  payers: number;
  signups: number;
}

export interface AdRow {
  id: string;
  name: string;
  campaignId: string;
  status: string | null;
  isVideo: boolean;
  creative: { id: string | null; title: string | null; locale: string | null } | null;
  metrics: Aggregate;
  recommendation: Recommendation;
  diagnosis: CreativeDiagnosis;
  ctrTrendPct: number | null; // CTR-link da janela atual vs anterior (fadiga)
}

// Criativo consolidado: soma de TODOS os anúncios que usam o mesmo criativo
// (ex.: "AN 01" rodando em 10 anúncios = 1 linha aqui). É a visão certa para
// decidir sobre o criativo em si, independente de quantos anúncios o usam.
export interface CreativeRow {
  id: string;
  title: string | null;
  name: string | null;
  locale: string | null;
  thumbnailUrl: string | null;
  isVideo: boolean;
  adCount: number; // em quantos anúncios este criativo roda
  metrics: Aggregate;
  recommendation: Recommendation;
  diagnosis: CreativeDiagnosis;
}

export interface MetaDashboard {
  range: { since: string; until: string };
  filters: { country: string | null; locale: string | null; locales: string[]; countries: string[] };
  cacTarget: number;
  account: {
    metrics: Aggregate;
    funnel: { stage: string; value: number }[];
    cacReal: number | null;
    paybackMonths: number | null;
    payers: number;
    signups: number;
  };
  trend: {
    spendPct: number | null;
    cacPct: number | null;
    ctrPct: number | null;
    cpmPct: number | null;
  };
  insights: Insight[];
  campaigns: CampaignRow[];
  creatives: CreativeRow[];
  ads: AdRow[];
  alerts: {
    id: string; ruleId: string; severity: string; title: string; message: string;
    suggestedAction: string | null; entityName: string | null; createdAt: string;
  }[];
  balanceBrl: number | null;
  lastSyncAt: string | null;
}

function buildFunnel(a: Aggregate): { stage: string; value: number }[] {
  return [
    { stage: "Impressões", value: a.impressions },
    { stage: "Cliques no link", value: a.linkClicks },
    { stage: "Checkout iniciado", value: a.initiateCheckout },
    { stage: "Compras", value: a.purchases },
  ];
}

// CAC real: cruza pagantes do Postgres com o nome da campanha (UTM/atribuição).
async function loadPayersByCampaign(
  since: Date,
  until: Date,
): Promise<{ byName: Map<string, { payers: number; signups: number }>; totalPayers: number; totalSignups: number }> {
  const users = await prisma.user.findMany({
    // Exclui usuários de teste (família/cortesia): não vieram de ads e não
    // podem inflar signups/pagantes no cálculo de CAC real.
    where: { createdAt: { gte: since, lte: until }, isTestUser: false },
    select: { planStatus: true, attrCampaign: true, lpUtmCampaign: true },
  });
  const byName = new Map<string, { payers: number; signups: number }>();
  let totalPayers = 0;
  let totalSignups = 0;
  const paying = new Set(["active"]);
  for (const u of users) {
    const name = (u.attrCampaign || u.lpUtmCampaign || "").trim().toLowerCase();
    totalSignups++;
    const isPayer = u.planStatus ? paying.has(u.planStatus) : false;
    if (isPayer) totalPayers++;
    if (!name) continue;
    let slot = byName.get(name);
    if (!slot) { slot = { payers: 0, signups: 0 }; byName.set(name, slot); }
    slot.signups++;
    if (isPayer) slot.payers++;
  }
  return { byName, totalPayers, totalSignups };
}

export async function getMetaDashboard(opts: {
  since: string;
  until: string;
  country?: string | null;
  locale?: string | null;
}): Promise<MetaDashboard> {
  const since = new Date(opts.since.slice(0, 10) + "T00:00:00Z");
  const until = new Date(opts.until.slice(0, 10) + "T23:59:59Z");
  const loadOpts: LoadOpts = { since, until, country: opts.country ?? null, locale: opts.locale ?? null };

  // janela anterior de mesmo tamanho (tendência)
  const spanMs = until.getTime() - since.getTime();
  const prevUntil = new Date(since.getTime() - 1);
  const prevSince = new Date(prevUntil.getTime() - spanMs);

  const [campMap, adMap, prevCampMap, prevAdMap, campaignsMeta, adsMeta, creativesMeta, payerData, lastSync, balanceSnap] =
    await Promise.all([
      loadGrouped("campaign", loadOpts),
      loadGrouped("ad", loadOpts),
      loadGrouped("campaign", { ...loadOpts, since: prevSince, until: prevUntil }),
      loadGrouped("ad", { ...loadOpts, since: prevSince, until: prevUntil }),
      prisma.metaCampaign.findMany({ select: { id: true, name: true, status: true, locale: true } }),
      prisma.metaAd.findMany({ select: { id: true, name: true, campaignId: true, status: true, creativeId: true } }),
      prisma.metaCreative.findMany({ select: { id: true, name: true, title: true, locale: true, objectType: true, videoId: true, thumbnailUrl: true } }),
      loadPayersByCampaign(since, until),
      prisma.metaInsightDaily.findFirst({ orderBy: { syncedAt: "desc" }, select: { syncedAt: true } }),
      prisma.metaBalanceSnapshot.findFirst({ orderBy: { capturedAt: "desc" }, select: { balanceBrl: true } }),
    ]);

  // CTR-link da janela anterior por anúncio (detecção de fadiga emergente)
  const prevAdCtr = new Map<string, number>();
  for (const [id, r] of prevAdMap) {
    if (r.impressions > 0) prevAdCtr.set(id, (r.linkClicks / r.impressions) * 100);
  }

  const campaignName = new Map(campaignsMeta.map((c) => [c.id, c]));
  const creativeById = new Map(creativesMeta.map((c) => [c.id, c]));

  // totais da conta = soma das campanhas (respeita filtro de país/idioma)
  const accountRaw = emptyRow("account");
  for (const r of campMap.values()) addInto(accountRaw, r);
  const account = derive(accountRaw);

  const prevAccountRaw = emptyRow("account");
  for (const r of prevCampMap.values()) addInto(prevAccountRaw, r);
  const prevAccount = derive(prevAccountRaw);

  // benchmarks p/ calibrar o diagnóstico (medianas da conta no período)
  const sigAds = [...adMap.values()].map(derive).filter((a) => a.impressions >= 1000 && a.spendBrl >= 50);
  const benchmarks: Benchmarks = {
    hookRate: median(sigAds.filter((a) => a.video3s > 0).map((a) => a.video3s / a.impressions)),
    linkCtr: median(sigAds.map((a) => a.linkCtr)),
  };

  // ---- campanhas --------------------------------------------------------
  const campaigns: CampaignRow[] = [...campMap.values()]
    .map(derive)
    .map((m) => {
      const meta = campaignName.get(m.entityId);
      const name = meta?.name || m.entityId;
      const payerSlot = payerData.byName.get(name.trim().toLowerCase());
      const cacReal = payerSlot && payerSlot.payers > 0 ? Math.round((m.spendBrl / payerSlot.payers) * 100) / 100 : null;
      const paybackMonths = cacReal != null && ARPU_BRL > 0 ? Math.round((cacReal / ARPU_BRL) * 10) / 10 : null;
      return {
        id: m.entityId, name, status: meta?.status ?? null, locale: meta?.locale ?? null,
        metrics: m, recommendation: recommend(m), cacReal, paybackMonths,
        payers: payerSlot?.payers ?? 0, signups: payerSlot?.signups ?? 0,
      };
    })
    .sort((a, b) => b.metrics.spendBrl - a.metrics.spendBrl);

  // ---- anúncios ---------------------------------------------------------
  const adsList: AdRow[] = [...adMap.values()]
    .map(derive)
    .map((m) => {
      const meta = adsMeta.find((a) => a.id === m.entityId);
      const cr = meta?.creativeId ? creativeById.get(meta.creativeId) : null;
      const isVideo = Boolean(cr?.videoId) || m.videoPlays > 0 || m.video3s > 0;
      const diagnosis = diagnoseCreative(toAdMetrics(m), isVideo, benchmarks);
      const prevCtr = prevAdCtr.get(m.entityId);
      const ctrTrendPct = prevCtr && prevCtr > 0 ? Math.round(((m.linkCtr - prevCtr) / prevCtr) * 1000) / 10 : null;
      return {
        id: m.entityId, name: meta?.name || m.entityId, campaignId: meta?.campaignId || "",
        status: meta?.status ?? null, isVideo,
        creative: cr ? { id: cr.id, title: cr.title, locale: cr.locale } : null,
        metrics: m, recommendation: recommend(m), diagnosis, ctrTrendPct,
      };
    })
    .sort((a, b) => b.metrics.spendBrl - a.metrics.spendBrl);

  // ---- criativos (agrupa anúncios pelo mesmo creativeId) ----------------
  const adCreativeId = new Map(adsMeta.map((a) => [a.id, a.creativeId]));
  const creativeAgg = new Map<string, RawInsightRow>();
  const creativeAdCount = new Map<string, number>();
  for (const [adId, row] of adMap) {
    const cid = adCreativeId.get(adId);
    if (!cid) continue;
    let acc = creativeAgg.get(cid);
    if (!acc) { acc = emptyRow(cid); creativeAgg.set(cid, acc); }
    addInto(acc, row);
    creativeAdCount.set(cid, (creativeAdCount.get(cid) ?? 0) + 1);
  }
  const creativesList: CreativeRow[] = [...creativeAgg.values()]
    .map(derive)
    .map((m) => {
      const cr = creativeById.get(m.entityId);
      const isVideo = Boolean(cr?.videoId) || m.videoPlays > 0 || m.video3s > 0;
      return {
        id: m.entityId, title: cr?.title ?? null, name: cr?.name ?? null, locale: cr?.locale ?? null,
        thumbnailUrl: cr?.thumbnailUrl ?? null, isVideo, adCount: creativeAdCount.get(m.entityId) ?? 0,
        metrics: m, recommendation: recommend(m), diagnosis: diagnoseCreative(toAdMetrics(m), isVideo, benchmarks),
      };
    })
    .sort((a, b) => b.metrics.spendBrl - a.metrics.spendBrl);

  // ---- tendência 7d vs 7d ----------------------------------------------
  const trendPct = (cur: number, prev: number): number | null =>
    prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null;
  const trend = {
    spendPct: trendPct(account.spendBrl, prevAccount.spendBrl),
    cacPct: account.cacMeta != null && prevAccount.cacMeta != null ? trendPct(account.cacMeta, prevAccount.cacMeta) : null,
    ctrPct: trendPct(account.ctr, prevAccount.ctr),
    cpmPct: trendPct(account.cpmBrl, prevAccount.cpmBrl),
  };

  // ---- feed de Insights & Ações ----------------------------------------
  const insights = buildInsights({ account, prevAccount, trend, campaigns, creatives: creativesList, ads: adsList, balanceBrl: balanceSnap?.balanceBrl ?? null });

  // ---- alertas persistidos ----------------------------------------------
  const alertRows = await prisma.adAlert.findMany({
    where: { status: "open" },
    orderBy: [{ severity: "desc" }, { lastSeenAt: "desc" }],
    take: 20,
  });

  const accountCacReal =
    payerData.totalPayers > 0 ? Math.round((account.spendBrl / payerData.totalPayers) * 100) / 100 : null;
  const accountPayback =
    accountCacReal != null && ARPU_BRL > 0 ? Math.round((accountCacReal / ARPU_BRL) * 10) / 10 : null;

  const availableLocales = [...new Set(campaignsMeta.map((c) => c.locale).filter(Boolean) as string[])];
  const availableCountries = await prisma.metaInsightDaily
    .findMany({ where: { level: "campaign", country: { not: "ALL" } }, select: { country: true }, distinct: ["country"] })
    .then((rs) => rs.map((r) => r.country));

  return {
    range: { since: opts.since.slice(0, 10), until: opts.until.slice(0, 10) },
    filters: {
      country: opts.country ?? null, locale: opts.locale ?? null,
      locales: availableLocales, countries: availableCountries,
    },
    cacTarget: CAC_TARGET_BRL,
    account: {
      metrics: account, funnel: buildFunnel(account), cacReal: accountCacReal,
      paybackMonths: accountPayback,
      payers: payerData.totalPayers, signups: payerData.totalSignups,
    },
    trend,
    insights,
    campaigns,
    creatives: creativesList,
    ads: adsList,
    alerts: alertRows.map((a) => ({
      id: a.id, ruleId: a.ruleId, severity: a.severity, title: a.title, message: a.message,
      suggestedAction: a.suggestedAction, entityName: a.entityName, createdAt: a.createdAt.toISOString(),
    })),
    balanceBrl: balanceSnap?.balanceBrl ?? null,
    lastSyncAt: lastSync?.syncedAt?.toISOString() ?? null,
  };
}

function R(n: number): string {
  return `R$ ${n.toFixed(2).replace(".", ",")}`;
}

// nome do eixo só quando o ranking está abaixo da média
function a_label(rank: string | null, name: string): string | null {
  return rank?.startsWith("BELOW") ? name : null;
}

function buildInsights(ctx: {
  account: Aggregate;
  prevAccount: Aggregate;
  trend: MetaDashboard["trend"];
  campaigns: CampaignRow[];
  creatives: CreativeRow[];
  ads: AdRow[];
  balanceBrl: number | null;
}): Insight[] {
  const out: Insight[] = [];

  // saldo devedor
  if (ctx.balanceBrl != null && ctx.balanceBrl > 50) {
    out.push({
      id: "balance", severity: "critical",
      title: `Conta com saldo devedor de ${R(ctx.balanceBrl)}`,
      detail: "Pagamento pendente pode desativar a conta inteira e derrubar toda a veiculação.",
      action: "Regularize o cartão no Gerenciador antes de escalar.",
    });
  }

  // tendência de CAC
  if (ctx.trend.cacPct != null && ctx.trend.cacPct > 25) {
    out.push({
      id: "cac-rising", severity: "warning",
      title: `CAC subiu ${ctx.trend.cacPct.toFixed(0)}% vs período anterior`,
      detail: `Hoje em ${ctx.account.cacMeta != null ? R(ctx.account.cacMeta) : "—"} (alvo ${R(CAC_TARGET_BRL)}).`,
      action: "Revise os anúncios marcados como 'cortar' — provavelmente puxando a média.",
    });
  }

  // queda de entrega
  if (ctx.trend.spendPct != null && ctx.trend.spendPct < -40 && ctx.prevAccount.spendBrl > 50) {
    out.push({
      id: "delivery-drop", severity: "warning",
      title: `Entrega caiu ${Math.abs(ctx.trend.spendPct).toFixed(0)}%`,
      detail: "Gasto/impressões despencaram — pode ser fadiga, orçamento ou reprovação.",
      action: "Verifique status dos conjuntos e a frequência dos anúncios ativos.",
    });
  }

  // escalar vencedores
  for (const c of ctx.campaigns.filter((c) => c.recommendation === "scale").slice(0, 3)) {
    out.push({
      id: `scale-${c.id}`, severity: "opportunity",
      title: `Escalar: ${c.name}`,
      detail: `CAC ${c.metrics.cacMeta != null ? R(c.metrics.cacMeta) : "—"} (alvo ${R(CAC_TARGET_BRL)}), ${c.metrics.purchases} compras, freq ${c.metrics.frequency}.`,
      action: "Aumente o orçamento 20-30% (sem resetar o aprendizado).",
      entityName: c.name,
    });
  }

  // cortar perdedores
  for (const c of ctx.campaigns.filter((c) => c.recommendation === "cut").slice(0, 3)) {
    out.push({
      id: `cut-${c.id}`, severity: "warning",
      title: `Cortar/revisar: ${c.name}`,
      detail: `Gastou ${R(c.metrics.spendBrl)} com ${c.metrics.purchases} compra(s)${c.metrics.cacMeta != null ? `, CAC ${R(c.metrics.cacMeta)}` : ""}.`,
      action: "Pause ou troque o criativo — está drenando orçamento sem converter.",
      entityName: c.name,
    });
  }

  // fadiga emergente: CTR-link caindo forte vs período anterior
  for (const ad of ctx.ads
    .filter((a) => a.metrics.spendBrl >= 50 && a.ctrTrendPct != null && a.ctrTrendPct < -30)
    .slice(0, 3)) {
    out.push({
      id: `fatigue-${ad.id}`, severity: "warning",
      title: `Fadiga chegando: ${ad.name}`,
      detail: `CTR-link caiu ${Math.abs(ad.ctrTrendPct!).toFixed(0)}% vs período anterior — sinal de desgaste antes da frequência estourar.`,
      action: "Prepare uma variação ou renove o criativo antes do CPM subir.",
      entityName: ad.name,
    });
  }

  // a própria Meta sinalizando CRIATIVO abaixo da média (dedup por criativo)
  for (const cr of ctx.creatives
    .filter((c) => c.metrics.spendBrl >= 50 && [c.metrics.qualityRanking, c.metrics.engagementRanking, c.metrics.conversionRanking].some((r) => r?.startsWith("BELOW")))
    .slice(0, 3)) {
    const weak = [
      a_label(cr.metrics.qualityRanking, "qualidade"),
      a_label(cr.metrics.engagementRanking, "engajamento"),
      a_label(cr.metrics.conversionRanking, "conversão"),
    ].filter(Boolean).join(", ");
    const cname = cr.title || cr.name || cr.id;
    out.push({
      id: `rank-${cr.id}`, severity: "info",
      title: `Meta marcou abaixo da média: ${cname}`,
      detail: `Ranking fraco em ${weak}${cr.adCount > 1 ? ` (criativo usado em ${cr.adCount} anúncios)` : ""}. A Meta penaliza o alcance/custo desse criativo.`,
      action: "Troque/renove o criativo — ranking baixo encarece a entrega.",
      entityName: cname,
    });
  }

  // CRIATIVOS com elo fraco diagnosticado (dedup por criativo, não por anúncio)
  for (const cr of ctx.creatives.filter((c) => c.diagnosis.significant && c.diagnosis.adjustments.length > 0).slice(0, 4)) {
    const cname = cr.title || cr.name || cr.id;
    out.push({
      id: `diag-${cr.id}`, severity: "info",
      title: `Ajustar criativo: ${cname}`,
      detail: `${cr.diagnosis.headline}${cr.adCount > 1 ? ` (roda em ${cr.adCount} anúncios)` : ""}`,
      action: cr.diagnosis.adjustments[0],
      entityName: cname,
    });
  }

  const order = { critical: 0, opportunity: 1, warning: 2, info: 3 } as const;
  return out.sort((a, b) => order[a.severity] - order[b.severity]).slice(0, 12);
}
