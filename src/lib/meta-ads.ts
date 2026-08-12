import { prisma } from "@/lib/db";
import { invalidateCacheEntries } from "@/lib/admin-revenue-cache";
import { getFxToBrl } from "@/lib/fx";
import { getMetaAccounts, getMetaToken } from "@/lib/meta-accounts";

const GRAPH_API_VERSION = "v21.0";

export interface MetaSpendDay {
  date: string;
  spend: number; // valor na moeda da conta
  currency: string; // moeda da conta (ex.: BRL, USD, EUR)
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

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function fetchMetaAdsSpend(accountId: string, since: string, until: string): Promise<MetaSpendDay[]> {
  const token = getMetaToken();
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

  // Moeda ≠ BRL não é mais erro: preservamos o valor original + a moeda e
  // convertemos para BRL no momento de gravar (via FxRate). Destrava ES/EN.
  return rows
    .filter((r) => r.date_start && r.spend)
    .map((r) => ({
      date: r.date_start as string,
      spend: parseFloat(r.spend as string),
      currency: r.account_currency || "BRL",
    }))
    .filter((r) => r.spend > 0);
}

// Saldo devedor atual da conta: spend que já rodou mas ainda não foi cobrado.
// A Meta retorna `balance` e `amount_spent` em centavos (menor unidade da moeda).
export async function fetchMetaAccountBalance(): Promise<MetaAccountBalance> {
  const token = getMetaToken();

  // Saldo devedor total = soma das contas configuradas. Cada conta pode ter
  // moeda própria → converte cada uma p/ BRL antes de somar.
  let balanceBrl = 0;
  let amountSpentBrl = 0;
  let anySpent = false;
  const currencies = new Set<string>();

  for (const account of getMetaAccounts()) {
    const params = new URLSearchParams({ fields: "balance,amount_spent,currency", access_token: token });
    const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/act_${account.id}?${params}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      console.error(`[meta-ads] balance falhou p/ conta ${account.id}: ${res.status}`);
      continue;
    }
    const json = (await res.json()) as {
      balance?: string; amount_spent?: string; currency?: string;
      error?: { message?: string; code?: number };
    };
    if (json.error) {
      console.error(`[meta-ads] balance erro conta ${account.id}: ${json.error.message}`);
      continue;
    }
    const currency = json.currency || "BRL";
    currencies.add(currency);
    const fx = await getFxToBrl(currency, new Date());
    balanceBrl += (parseFloat(json.balance ?? "0") / 100) * fx;
    if (json.amount_spent != null) {
      amountSpentBrl += (parseFloat(json.amount_spent) / 100) * fx;
      anySpent = true;
    }
  }

  return {
    balanceBrl: Math.round(balanceBrl * 100) / 100,
    amountSpentBrl: anySpent ? Math.round(amountSpentBrl * 100) / 100 : null,
    currency: currencies.size === 1 ? [...currencies][0] : "MULTI",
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
  // AdSpend guarda o TOTAL diário por plataforma (uma linha/dia). Com múltiplas
  // contas, somamos o gasto de todas em BRL por dia, respeitando o cutoff de cada
  // conta (ex.: conta 5 só a partir de 13/03/2026).
  const byDayBrl = new Map<string, number>();
  for (const account of getMetaAccounts()) {
    const accSince = account.sinceCutoff && account.sinceCutoff > since ? account.sinceCutoff : since;
    if (accSince > until) continue;
    let days: MetaSpendDay[];
    try {
      days = await fetchMetaAdsSpend(account.id, accSince, until);
    } catch (e) {
      console.error(`[meta-ads] fetchSpend falhou p/ conta ${account.id}:`, e);
      continue;
    }
    for (const day of days) {
      const fx = await getFxToBrl(day.currency, day.date);
      const amountBrl = day.spend * fx;
      byDayBrl.set(day.date, (byDayBrl.get(day.date) || 0) + amountBrl);
    }
  }

  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  let totalBrl = 0;

  for (const [date, rawBrl] of byDayBrl) {
    const dateObj = new Date(date + "T12:00:00Z");
    const amountBrl = Math.round(rawBrl * 100) / 100;
    totalBrl += amountBrl;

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

  return {
    rangeStart: since,
    rangeEnd: until,
    daysFromMeta: byDayBrl.size,
    inserted,
    updated,
    unchanged,
    totalBrl: Math.round(totalBrl * 100) / 100,
    balanceBrl,
  };
}
