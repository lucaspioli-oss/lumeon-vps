// Fetch puro da Meta Graph API: hierarquia (campanha → conjunto → anúncio →
// criativo) + insights diários com funil de vídeo e conversões. Sem efeitos no
// banco — quem persiste é meta-intelligence.ts. Isolado de meta-ads.ts (que
// continua sendo a fonte do AdSpend/revenue).

import { getMetaToken } from "@/lib/meta-accounts";

const GRAPH_API_VERSION = "v21.0";
const BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

export function getMetaCreds(): { accountId: string; token: string } {
  const accountId = process.env.META_ADS_ACCOUNT_ID;
  const token = process.env.META_ADS_ACCESS_TOKEN;
  if (!accountId || !token) {
    throw new Error("META_ADS_ACCOUNT_ID e META_ADS_ACCESS_TOKEN devem estar definidos no .env");
  }
  return { accountId, token };
}

type ActionItem = { action_type: string; value: string };

// ---- paginação por cursor ----------------------------------------------------

interface Paged<T> {
  data?: T[];
  paging?: { cursors?: { after?: string }; next?: string };
  error?: { message?: string; code?: number; error_subcode?: number };
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// Códigos transitórios da Meta (rate limit / "reduce amount of data" / unknown).
const TRANSIENT_CODES = new Set([1, 2, 4, 17, 32, 613]);

async function fetchAllPages<T>(path: string, params: Record<string, string>): Promise<T[]> {
  const token = getMetaToken();
  const out: T[] = [];
  let after: string | undefined;
  let guard = 0;
  let limit = Number(params.limit || "200");
  let fields = params.fields || "";
  let fieldFixes = 0;

  do {
    let attempt = 0;
    let page: Paged<T> | null = null;
    // retry com backoff; "reduce amount of data" diminui o page size; campo
    // inválido (erro 100) é removido e a request segue (auto-cura).
    while (attempt < 4) {
      const sp = new URLSearchParams({ ...params, access_token: token, limit: String(limit) });
      if (fields) sp.set("fields", fields);
      if (after) sp.set("after", after);
      const url = `${BASE}/${path}?${sp}`;
      try {
        const res = await fetch(url, { cache: "no-store" });
        const json = (await res.json()) as Paged<T>;
        const errCode = json.error?.code;
        const msg = json.error?.message || "";
        const reduce = /reduce the amount of data/i.test(msg);
        if (!res.ok || json.error) {
          // campo inválido: remove-o da lista e tenta de novo (não consome retry)
          const invalid = errCode === 100 ? msg.match(/(\S+) is not valid for fields param/) : null;
          if (invalid && fields.includes(invalid[1]) && fieldFixes < 15) {
            fields = fields.split(",").filter((f) => f.trim() !== invalid[1]).join(",");
            fieldFixes++;
            console.warn(`[meta-graph] removendo campo inválido "${invalid[1]}" de ${path}`);
            continue;
          }
          const transient = (errCode != null && TRANSIENT_CODES.has(errCode)) || res.status >= 500 || res.status === 429;
          if (transient && attempt < 3) {
            if (reduce && limit > 10) limit = Math.max(10, Math.floor(limit / 2));
            attempt++;
            await delay(1000 * attempt);
            continue;
          }
          throw new Error(`Meta API ${res.status}/${errCode ?? "-"} em ${path}: ${msg.slice(0, 200)}`);
        }
        page = json;
        break;
      } catch (e) {
        if (attempt < 3) {
          attempt++;
          await delay(1000 * attempt);
          continue;
        }
        throw e;
      }
    }
    if (!page) break;
    if (page.data?.length) out.push(...page.data);
    after = page.paging?.cursors?.after && page.paging?.next ? page.paging.cursors.after : undefined;
    guard++;
  } while (after && guard < 80);

  return out;
}

// ---- entidades ---------------------------------------------------------------

export interface GraphCampaign {
  id: string;
  name: string;
  status?: string;
  effective_status?: string;
  objective?: string;
  buying_type?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  start_time?: string;
  stop_time?: string;
}

export interface GraphAdSet {
  id: string;
  name: string;
  campaign_id: string;
  status?: string;
  effective_status?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  optimization_goal?: string;
  billing_event?: string;
  targeting?: unknown;
  start_time?: string;
  end_time?: string;
}

export interface GraphAd {
  id: string;
  name: string;
  adset_id: string;
  campaign_id: string;
  status?: string;
  effective_status?: string;
  creative?: { id?: string };
}

export interface GraphCreative {
  id: string;
  name?: string;
  title?: string;
  body?: string;
  object_type?: string;
  thumbnail_url?: string;
  image_url?: string;
  video_id?: string;
  call_to_action_type?: string;
  object_story_spec?: {
    video_data?: { call_to_action?: { type?: string }; title?: string; message?: string; link_description?: string };
    link_data?: { call_to_action?: { type?: string }; message?: string; name?: string; link?: string; description?: string };
  };
}

export function fetchCampaigns(accountId: string): Promise<GraphCampaign[]> {
  return fetchAllPages<GraphCampaign>(`act_${accountId}/campaigns`, {
    fields: "id,name,status,effective_status,objective,buying_type,daily_budget,lifetime_budget,start_time,stop_time",
    effective_status: '["ACTIVE","PAUSED","CAMPAIGN_PAUSED","ARCHIVED","ADSET_PAUSED","WITH_ISSUES"]',
    limit: "200",
  });
}

export function fetchAdSets(accountId: string): Promise<GraphAdSet[]> {
  return fetchAllPages<GraphAdSet>(`act_${accountId}/adsets`, {
    fields:
      "id,name,campaign_id,status,effective_status,daily_budget,lifetime_budget,optimization_goal,billing_event,targeting,start_time,end_time",
    limit: "200",
  });
}

export function fetchAds(accountId: string): Promise<GraphAd[]> {
  return fetchAllPages<GraphAd>(`act_${accountId}/ads`, {
    fields: "id,name,adset_id,campaign_id,status,effective_status,creative{id}",
    limit: "200",
  });
}

export async function fetchCreatives(accountId: string): Promise<GraphCreative[]> {
  const full =
    "id,name,title,body,object_type,thumbnail_url,image_url,video_id,call_to_action_type,object_story_spec";
  const lite = "id,name,title,body,object_type,thumbnail_url,image_url,video_id,call_to_action_type";
  // object_story_spec é pesado: lote pequeno. Se ainda assim falhar, cai p/ lite.
  try {
    return await fetchAllPages<GraphCreative>(`act_${accountId}/adcreatives`, { fields: full, limit: "40" });
  } catch (e) {
    console.warn("[meta-graph] adcreatives full falhou, usando campos lite:", e instanceof Error ? e.message : e);
    return await fetchAllPages<GraphCreative>(`act_${accountId}/adcreatives`, { fields: lite, limit: "100" });
  }
}

// ---- insights ----------------------------------------------------------------

export type InsightLevel = "account" | "campaign" | "adset" | "ad";

export interface GraphInsightRow {
  level: InsightLevel;
  entityId: string;
  date: string; // YYYY-MM-DD
  country: string; // "ALL" se sem breakdown
  currency: string;
  spend: number;
  impressions: number;
  reach: number;
  frequency: number;
  clicks: number;
  linkClicks: number;
  outboundClicks: number;
  ctr: number;
  cpm: number;
  cpc: number;
  videoPlays: number;
  video3s: number;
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
  qualityRanking: string | null;
  engagementRanking: string | null;
  conversionRanking: string | null;
  raw: unknown;
}

const BASE_INSIGHT_FIELDS =
  "impressions,reach,frequency,spend,clicks,inline_link_clicks,outbound_clicks,ctr,cpm,cpc,account_currency,actions,action_values,video_play_actions,video_continuous_2_sec_watched_actions,video_p25_watched_actions,video_p50_watched_actions,video_p75_watched_actions,video_p95_watched_actions,video_p100_watched_actions,video_thruplay_watched_actions,video_avg_time_watched_actions";

// É OBRIGATÓRIO pedir os campos de id (ad_id/campaign_id/...) senão a API não
// os devolve e todas as entidades colapsam no accountId. rankings só no nível ad.
function fieldsFor(level: InsightLevel): string {
  const extra =
    level === "ad"
      ? ",ad_id,ad_name,adset_id,campaign_id,quality_ranking,engagement_rate_ranking,conversion_rate_ranking"
      : level === "adset"
        ? ",adset_id,adset_name,campaign_id"
        : level === "campaign"
          ? ",campaign_id,campaign_name"
          : "";
  return BASE_INSIGHT_FIELDS + extra;
}

function cleanRank(v: string | undefined): string | null {
  if (!v || v === "UNKNOWN") return null;
  return v;
}

function num(v: unknown): number {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : 0;
  return Number.isFinite(n) ? n : 0;
}

function sumArr(arr: unknown): number {
  if (!Array.isArray(arr)) return 0;
  return (arr as ActionItem[]).reduce((s, a) => s + num(a?.value), 0);
}

// Primeiro action_type que casar vence (prioridade evita dupla contagem
// pixel vs omni vs conversions API).
function firstAction(actions: unknown, types: string[]): number {
  if (!Array.isArray(actions)) return 0;
  for (const t of types) {
    const found = (actions as ActionItem[]).find((a) => a?.action_type === t);
    if (found) return num(found.value);
  }
  return 0;
}

function idFieldFor(level: InsightLevel): string {
  return level === "campaign" ? "campaign_id" : level === "adset" ? "adset_id" : level === "ad" ? "ad_id" : "";
}

interface RawInsight {
  date_start?: string;
  campaign_id?: string;
  adset_id?: string;
  ad_id?: string;
  country?: string;
  account_currency?: string;
  impressions?: string;
  reach?: string;
  frequency?: string;
  spend?: string;
  clicks?: string;
  inline_link_clicks?: string;
  outbound_clicks?: ActionItem[];
  ctr?: string;
  cpm?: string;
  cpc?: string;
  actions?: ActionItem[];
  action_values?: ActionItem[];
  video_play_actions?: ActionItem[];
  video_continuous_2_sec_watched_actions?: ActionItem[];
  video_p25_watched_actions?: ActionItem[];
  video_p50_watched_actions?: ActionItem[];
  video_p75_watched_actions?: ActionItem[];
  video_p95_watched_actions?: ActionItem[];
  video_p100_watched_actions?: ActionItem[];
  video_thruplay_watched_actions?: ActionItem[];
  video_avg_time_watched_actions?: ActionItem[];
  quality_ranking?: string;
  engagement_rate_ranking?: string;
  conversion_rate_ranking?: string;
}

function normalizeInsight(level: InsightLevel, accountId: string, r: RawInsight): GraphInsightRow {
  const idField = idFieldFor(level);
  const entityId = level === "account" ? accountId : (r[idField as keyof RawInsight] as string) || accountId;
  const impressions = Math.round(num(r.impressions));
  const linkClicks = Math.round(num(r.inline_link_clicks));

  return {
    level,
    entityId,
    date: r.date_start as string,
    country: r.country || "ALL",
    currency: r.account_currency || "BRL",
    spend: num(r.spend),
    impressions,
    reach: Math.round(num(r.reach)),
    frequency: num(r.frequency),
    clicks: Math.round(num(r.clicks)),
    linkClicks,
    outboundClicks: Math.round(sumArr(r.outbound_clicks)),
    ctr: num(r.ctr),
    cpm: num(r.cpm),
    cpc: num(r.cpc),
    videoPlays: Math.round(sumArr(r.video_play_actions)),
    // hook = views contínuas de 2s (thumbstop); fallback p/ plays se ausente
    video3s: Math.round(sumArr(r.video_continuous_2_sec_watched_actions) || sumArr(r.video_play_actions)),
    videoP25: Math.round(sumArr(r.video_p25_watched_actions)),
    videoP50: Math.round(sumArr(r.video_p50_watched_actions)),
    videoP75: Math.round(sumArr(r.video_p75_watched_actions)),
    videoP95: Math.round(sumArr(r.video_p95_watched_actions)),
    videoP100: Math.round(sumArr(r.video_p100_watched_actions)),
    videoThruplay: Math.round(sumArr(r.video_thruplay_watched_actions)),
    videoAvgSec: sumArr(r.video_avg_time_watched_actions),
    landingViews: firstAction(r.actions, ["landing_page_view", "omni_landing_page_view"]),
    contentViews: firstAction(r.actions, [
      "offsite_conversion.fb_pixel_view_content",
      "omni_view_content",
      "view_content",
    ]),
    initiateCheckout: firstAction(r.actions, [
      "offsite_conversion.fb_pixel_initiate_checkout",
      "omni_initiated_checkout",
      "initiate_checkout",
    ]),
    purchases: firstAction(r.actions, [
      "offsite_conversion.fb_pixel_purchase",
      "omni_purchase",
      "purchase",
    ]),
    leads: firstAction(r.actions, ["offsite_conversion.fb_pixel_lead", "lead", "omni_lead"]),
    registrations: firstAction(r.actions, [
      "offsite_conversion.fb_pixel_complete_registration",
      "omni_complete_registration",
      "complete_registration",
    ]),
    conversionValue: firstAction(r.action_values, [
      "offsite_conversion.fb_pixel_purchase",
      "omni_purchase",
      "purchase",
    ]),
    qualityRanking: cleanRank(r.quality_ranking),
    engagementRanking: cleanRank(r.engagement_rate_ranking),
    conversionRanking: cleanRank(r.conversion_rate_ranking),
    raw: r,
  };
}

/**
 * Insights diários por nível. `withCountry` adiciona breakdown por país (para
 * análise por idioma); sem ele a linha agrega tudo em country='ALL'.
 */
export async function fetchInsights(
  accountId: string,
  level: InsightLevel,
  since: string,
  until: string,
  withCountry: boolean,
): Promise<GraphInsightRow[]> {
  const params: Record<string, string> = {
    level,
    fields: fieldsFor(level),
    time_increment: "1",
    time_range: JSON.stringify({ since, until }),
    limit: "250",
  };
  if (withCountry) params.breakdowns = "country";

  const rows = await fetchAllPages<RawInsight>(`act_${accountId}/insights`, params);
  return rows.filter((r) => r.date_start).map((r) => normalizeInsight(level, accountId, r));
}
