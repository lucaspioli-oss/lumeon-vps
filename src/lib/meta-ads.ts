import { prisma } from "@/lib/db";
import { invalidateCacheEntries } from "@/lib/admin-revenue-cache";

const GRAPH_API_VERSION = "v21.0";

export interface MetaSpendDay {
  date: string;
  spend: number;
}

export interface SyncResult {
  rangeStart: string;
  rangeEnd: string;
  daysFromMeta: number;
  inserted: number;
  updated: number;
  unchanged: number;
  totalBrl: number;
}

function getCreds() {
  const accountId = process.env.META_ADS_ACCOUNT_ID;
  const token = process.env.META_ADS_ACCESS_TOKEN;
  if (!accountId || !token) {
    throw new Error("META_ADS_ACCOUNT_ID e META_ADS_ACCESS_TOKEN devem estar definidos no .env");
  }
  return { accountId, token };
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function fetchMetaAdsSpend(since: string, until: string): Promise<MetaSpendDay[]> {
  const { accountId, token } = getCreds();
  const params = new URLSearchParams({
    fields: "spend,date_start,account_currency",
    time_increment: "1",
    time_range: JSON.stringify({ since, until }),
    limit: "500",
    access_token: token,
  });

  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/act_${accountId}/insights?${params}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Meta API ${res.status}: ${body.slice(0, 300)}`);
  }
  const json = (await res.json()) as {
    data?: Array<{ spend?: string; date_start?: string; account_currency?: string }>;
    error?: { message?: string; code?: number };
  };
  if (json.error) {
    throw new Error(`Meta API error ${json.error.code}: ${json.error.message}`);
  }
  const rows = json.data ?? [];

  for (const r of rows) {
    if (r.account_currency && r.account_currency !== "BRL") {
      throw new Error(`Conta retornou moeda ${r.account_currency}, esperado BRL — implementar conversão`);
    }
  }

  return rows
    .filter((r) => r.date_start && r.spend)
    .map((r) => ({ date: r.date_start as string, spend: parseFloat(r.spend as string) }))
    .filter((r) => r.spend > 0);
}

export async function syncMetaAdsSpend(daysBack = 7): Promise<SyncResult> {
  const today = new Date();
  const until = ymd(today);
  const sinceDate = new Date(today);
  sinceDate.setUTCDate(sinceDate.getUTCDate() - (daysBack - 1));
  const since = ymd(sinceDate);

  return syncMetaAdsRange(since, until);
}

export async function syncMetaAdsRange(since: string, until: string): Promise<SyncResult> {
  const days = await fetchMetaAdsSpend(since, until);

  let inserted = 0;
  let updated = 0;
  let unchanged = 0;

  for (const day of days) {
    const dateObj = new Date(day.date + "T12:00:00Z");
    const amountBrl = Math.round(day.spend * 100) / 100;

    const existing = await prisma.adSpend.findUnique({
      where: { date_platform: { date: dateObj, platform: "facebook" } },
    });

    if (!existing) {
      await prisma.adSpend.create({
        data: { date: dateObj, platform: "facebook", amountBrl, notes: "Auto-sync Meta API" },
      });
      inserted++;
    } else if (Math.abs(existing.amountBrl - amountBrl) > 0.005) {
      await prisma.adSpend.update({
        where: { id: existing.id },
        data: { amountBrl, notes: existing.notes?.startsWith("Auto-sync") ? "Auto-sync Meta API" : existing.notes },
      });
      updated++;
    } else {
      unchanged++;
    }
  }

  if (inserted > 0 || updated > 0) {
    await invalidateCacheEntries("period:*", "global");
  }

  const totalBrl = days.reduce((s, d) => s + d.spend, 0);

  return {
    rangeStart: since,
    rangeEnd: until,
    daysFromMeta: days.length,
    inserted,
    updated,
    unchanged,
    totalBrl: Math.round(totalBrl * 100) / 100,
  };
}
