import { createHash } from "crypto";
import { prisma } from "@/lib/db";
import { getFxToBrl } from "@/lib/fx";
import {
  fetchCampaigns,
  fetchAdSets,
  fetchAds,
  fetchCreatives,
  fetchInsights,
  type GraphCreative,
  type GraphInsightRow,
} from "@/lib/meta-ads-graph";
import {
  getMetaAccounts,
  resolveCampaignLocale,
  inferLocaleFromName,
  UNCLASSIFIED,
  type MetaAccount,
} from "@/lib/meta-accounts";

// Orquestra a ingestão: hierarquia + insights diários (com funil de vídeo),
// convertendo para BRL e gravando idempotentemente. Aditivo — não toca AdSpend.
// Multi-conta: itera todas as contas configuradas (getMetaAccounts), aplicando o
// cutoff por conta (ex.: conta 5 só a partir de 13/03/2026).

export interface IntelSyncResult {
  since: string;
  until: string;
  campaigns: number;
  adSets: number;
  ads: number;
  creatives: number;
  insightRows: number;
  spendBrl: number;
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function dateOnly(dateStr: string): Date {
  return new Date(dateStr.slice(0, 10) + "T00:00:00Z");
}

// País dominante (na Meta) -> idioma do criativo/campanha.
const COUNTRY_LOCALE: Record<string, string> = {
  BR: "pt", PT: "pt",
  US: "en", GB: "en", CA: "en", AU: "en", IE: "en",
  ES: "es", MX: "es", AR: "es", CO: "es", CL: "es", PE: "es", UY: "es",
};

export function countryToLocale(country: string | null | undefined): string | null {
  if (!country) return null;
  return COUNTRY_LOCALE[country.toUpperCase()] ?? null;
}

// Locale resolvido para gravar na coluna (auto, sem override). UNCLASSIFIED → null.
function localeToStore(v: string): string | null {
  return v === UNCLASSIFIED ? null : v;
}

// Extrai copy/cta do criativo (top-level OU object_story_spec).
function extractCreative(c: GraphCreative): {
  title: string | null;
  body: string | null;
  cta: string | null;
  linkUrl: string | null;
} {
  const spec = c.object_story_spec;
  const vd = spec?.video_data;
  const ld = spec?.link_data;
  const title = c.title || vd?.title || ld?.name || null;
  const body = c.body || vd?.message || ld?.message || null;
  const cta =
    c.call_to_action_type || vd?.call_to_action?.type || ld?.call_to_action?.type || null;
  const linkUrl = ld?.link || null;
  return { title, body, cta, linkUrl };
}

function contentHashOf(parts: (string | null | undefined)[]): string {
  return createHash("sha1").update(parts.filter(Boolean).join("|")).digest("hex").slice(0, 16);
}

async function chunked<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(fn));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Orquestrador multi-conta
// ─────────────────────────────────────────────────────────────────────────────
export async function syncMetaIntelligence(daysBack = 7): Promise<IntelSyncResult> {
  const today = new Date();
  const until = ymd(today);
  const baseSinceDate = new Date(today);
  baseSinceDate.setUTCDate(baseSinceDate.getUTCDate() - (daysBack - 1));
  const baseSince = ymd(baseSinceDate);

  const agg: IntelSyncResult = {
    since: baseSince, until,
    campaigns: 0, adSets: 0, ads: 0, creatives: 0, insightRows: 0, spendBrl: 0,
  };

  for (const account of getMetaAccounts()) {
    // Cutoff da conta: nunca puxa antes de sinceCutoff (ex.: conta 5 pré-13/03).
    const since = account.sinceCutoff && account.sinceCutoff > baseSince ? account.sinceCutoff : baseSince;
    if (since > until) continue; // janela inteira antes do cutoff → pula
    try {
      const r = await syncMetaIntelligenceAccount(account, since, until);
      agg.campaigns += r.campaigns;
      agg.adSets += r.adSets;
      agg.ads += r.ads;
      agg.creatives += r.creatives;
      agg.insightRows += r.insightRows;
      agg.spendBrl += r.spendBrl;
    } catch (e) {
      // Uma conta com problema não derruba as outras.
      console.error(`[meta-intel] sync falhou para conta ${account.id}:`, e);
    }
  }

  agg.spendBrl = Math.round(agg.spendBrl * 100) / 100;
  return agg;
}

// ─────────────────────────────────────────────────────────────────────────────
// Sync de UMA conta (janela [since, until] já com cutoff aplicado)
// ─────────────────────────────────────────────────────────────────────────────
async function syncMetaIntelligenceAccount(
  account: MetaAccount,
  since: string,
  until: string,
): Promise<IntelSyncResult> {
  const accountId = account.id;

  // 1. Hierarquia ----------------------------------------------------------
  const [campaigns, adSets, ads] = await Promise.all([
    fetchCampaigns(accountId),
    fetchAdSets(accountId),
    fetchAds(accountId),
  ]);

  let creatives: GraphCreative[] = [];
  try {
    creatives = await fetchCreatives(accountId);
  } catch (e) {
    console.error("[meta-intel] fetchCreatives falhou, seguindo sem criativos:", e);
  }

  await chunked(campaigns, 8, async (c) => {
    const locale = localeToStore(resolveCampaignLocale({ name: c.name, accountId }));
    await prisma.metaCampaign.upsert({
      where: { id: c.id },
      create: {
        id: c.id, accountId, name: c.name, status: c.status, effectiveStatus: c.effective_status,
        objective: c.objective, buyingType: c.buying_type,
        dailyBudget: c.daily_budget ? parseFloat(c.daily_budget) / 100 : null,
        lifetimeBudget: c.lifetime_budget ? parseFloat(c.lifetime_budget) / 100 : null,
        startTime: c.start_time ? new Date(c.start_time) : null,
        stopTime: c.stop_time ? new Date(c.stop_time) : null,
        locale, raw: c as object, syncedAt: new Date(),
      },
      update: {
        name: c.name, status: c.status, effectiveStatus: c.effective_status, objective: c.objective,
        dailyBudget: c.daily_budget ? parseFloat(c.daily_budget) / 100 : null,
        lifetimeBudget: c.lifetime_budget ? parseFloat(c.lifetime_budget) / 100 : null,
        stopTime: c.stop_time ? new Date(c.stop_time) : null,
        locale, raw: c as object, syncedAt: new Date(),
      },
    });
  });

  const knownCampaignIds = new Set(campaigns.map((c) => c.id));
  await chunked(adSets.filter((s) => knownCampaignIds.has(s.campaign_id)), 8, async (s) => {
    await prisma.metaAdSet.upsert({
      where: { id: s.id },
      create: {
        id: s.id, campaignId: s.campaign_id, accountId, name: s.name, status: s.status,
        effectiveStatus: s.effective_status,
        dailyBudget: s.daily_budget ? parseFloat(s.daily_budget) / 100 : null,
        lifetimeBudget: s.lifetime_budget ? parseFloat(s.lifetime_budget) / 100 : null,
        optimizationGoal: s.optimization_goal, billingEvent: s.billing_event,
        targeting: (s.targeting ?? undefined) as object | undefined,
        startTime: s.start_time ? new Date(s.start_time) : null,
        stopTime: s.end_time ? new Date(s.end_time) : null,
        raw: s as object, syncedAt: new Date(),
      },
      update: {
        name: s.name, status: s.status, effectiveStatus: s.effective_status,
        dailyBudget: s.daily_budget ? parseFloat(s.daily_budget) / 100 : null,
        optimizationGoal: s.optimization_goal, raw: s as object, syncedAt: new Date(),
      },
    });
  });

  // Criativos antes dos ads (FK opcional, mas mantém ordem lógica).
  await chunked(creatives, 8, async (cr) => {
    const ex = extractCreative(cr);
    const hash = contentHashOf([ex.title, ex.body, ex.cta, cr.image_url, cr.video_id]);
    await prisma.metaCreative.upsert({
      where: { id: cr.id },
      create: {
        id: cr.id, accountId, name: cr.name, title: ex.title, body: ex.body, cta: ex.cta,
        linkUrl: ex.linkUrl, imageUrl: cr.image_url, thumbnailUrl: cr.thumbnail_url,
        videoId: cr.video_id, objectType: cr.object_type, locale: inferLocaleFromName(cr.name || ex.title),
        contentHash: hash, raw: cr as object, syncedAt: new Date(),
      },
      update: {
        name: cr.name, title: ex.title, body: ex.body, cta: ex.cta, linkUrl: ex.linkUrl,
        imageUrl: cr.image_url, thumbnailUrl: cr.thumbnail_url, videoId: cr.video_id,
        objectType: cr.object_type, contentHash: hash, raw: cr as object, syncedAt: new Date(),
      },
    });
  });

  const knownAdSetIds = new Set(adSets.map((s) => s.id));
  const knownCreativeIds = new Set(creatives.map((c) => c.id));
  await chunked(ads.filter((a) => knownAdSetIds.has(a.adset_id) && knownCampaignIds.has(a.campaign_id)), 8, async (a) => {
    const creativeId = a.creative?.id && knownCreativeIds.has(a.creative.id) ? a.creative.id : null;
    await prisma.metaAd.upsert({
      where: { id: a.id },
      create: {
        id: a.id, adSetId: a.adset_id, campaignId: a.campaign_id, accountId, name: a.name,
        status: a.status, effectiveStatus: a.effective_status, creativeId, raw: a as object, syncedAt: new Date(),
      },
      update: {
        name: a.name, status: a.status, effectiveStatus: a.effective_status, creativeId,
        raw: a as object, syncedAt: new Date(),
      },
    });
  });

  // 2. Insights diários ----------------------------------------------------
  // ad/campaign com breakdown por país (análise por idioma); account agregado
  // (country='ALL') para reconciliar com AdSpend.
  const [adRows, campaignRows, accountRows] = await Promise.all([
    fetchInsights(accountId, "ad", since, until, true),
    fetchInsights(accountId, "campaign", since, until, true),
    fetchInsights(accountId, "account", since, until, false),
  ]);

  const allRows: GraphInsightRow[] = [...accountRows, ...campaignRows, ...adRows];
  let spendBrlTotal = 0;

  await chunked(allRows, 12, async (r) => {
    const fx = await getFxToBrl(r.currency, r.date);
    const spendBrl = Math.round(r.spend * fx * 100) / 100;
    if (r.level === "account") spendBrlTotal += spendBrl;
    const linkCtr = r.impressions > 0 ? Math.round((r.linkClicks / r.impressions) * 10000) / 100 : 0;

    const data = {
      accountId, currency: r.currency,
      spend: Math.round(r.spend * 100) / 100, spendBrl,
      impressions: r.impressions, reach: r.reach, frequency: Math.round(r.frequency * 100) / 100,
      clicks: r.clicks, linkClicks: r.linkClicks, outboundClicks: r.outboundClicks,
      ctr: Math.round(r.ctr * 100) / 100, linkCtr,
      cpm: Math.round(r.cpm * 100) / 100, cpc: Math.round(r.cpc * 100) / 100,
      videoPlays: r.videoPlays, video3s: r.video3s, videoP25: r.videoP25, videoP50: r.videoP50,
      videoP75: r.videoP75, videoP95: r.videoP95, videoP100: r.videoP100,
      videoThruplay: r.videoThruplay, videoAvgSec: Math.round(r.videoAvgSec * 100) / 100,
      landingViews: r.landingViews, contentViews: r.contentViews,
      initiateCheckout: r.initiateCheckout, purchases: r.purchases, leads: r.leads,
      registrations: r.registrations,
      conversionValue: Math.round(r.conversionValue * 100) / 100,
      conversionValueBrl: Math.round(r.conversionValue * fx * 100) / 100,
      qualityRanking: r.qualityRanking, engagementRanking: r.engagementRanking,
      conversionRanking: r.conversionRanking,
      raw: r.raw as object, syncedAt: new Date(),
    };

    await prisma.metaInsightDaily.upsert({
      where: {
        level_entityId_date_country: {
          level: r.level, entityId: r.entityId, date: dateOnly(r.date), country: r.country,
        },
      },
      create: { level: r.level, entityId: r.entityId, date: dateOnly(r.date), country: r.country, ...data },
      update: data,
    });
  });

  return {
    since, until,
    campaigns: campaigns.length, adSets: adSets.length, ads: ads.length, creatives: creatives.length,
    insightRows: allRows.length,
    spendBrl: Math.round(spendBrlTotal * 100) / 100,
  };
}
