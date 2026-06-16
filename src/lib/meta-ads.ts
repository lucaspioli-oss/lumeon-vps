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
  // Saldo devedor com a Meta capturado neste sync (null se a leitura falhou).
  balanceBrl: number | null;
}

export interface MetaAccountBalance {
  balanceBrl: number;
  amountSpentBrl: number | null;
  currency: string | null;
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

// Saldo devedor atual da conta: spend que já rodou mas ainda não foi cobrado.
// A Meta retorna `balance` e `amount_spent` em centavos (menor unidade da moeda).
export async function fetchMetaAccountBalance(): Promise<MetaAccountBalance> {
  const { accountId, token } = getCreds();
  const params = new URLSearchParams({
    fields: "balance,amount_spent,currency",
    access_token: token,
  });

  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/act_${accountId}?${params}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Meta API ${res.status}: ${body.slice(0, 300)}`);
  }
  const json = (await res.json()) as {
    balance?: string;
    amount_spent?: string;
    currency?: string;
    error?: { message?: string; code?: number };
  };
  if (json.error) {
    throw new Error(`Meta API error ${json.error.code}: ${json.error.message}`);
  }
  if (json.currency && json.currency !== "BRL") {
    throw new Error(`Conta retornou moeda ${json.currency}, esperado BRL — implementar conversão`);
  }

  return {
    balanceBrl: Math.round((parseFloat(json.balance ?? "0") / 100) * 100) / 100,
    amountSpentBrl:
      json.amount_spent != null ? Math.round((parseFloat(json.amount_spent) / 100) * 100) / 100 : null,
    currency: json.currency ?? null,
  };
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

  // Snapshot do saldo devedor (a pagar). Falha aqui não invalida o sync de spend.
  let balanceBrl: number | null = null;
  try {
    const bal = await fetchMetaAccountBalance();
    balanceBrl = bal.balanceBrl;
    await prisma.metaBalanceSnapshot.create({
      data: {
        platform: "facebook",
        balanceBrl: bal.balanceBrl,
        amountSpentBrl: bal.amountSpentBrl,
        currency: bal.currency,
      },
    });
  } catch (err) {
    console.error("[meta-ads] falha ao capturar balance:", err);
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
    balanceBrl,
  };
}
