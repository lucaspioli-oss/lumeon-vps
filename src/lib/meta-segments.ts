import { prisma } from "@/lib/db";
import {
  getMetaAccounts,
  getMetaAccount,
  resolveCampaignLocale,
  LOCALES,
  UNCLASSIFIED,
  type SpendLocale,
} from "@/lib/meta-accounts";

// Camada de gasto (e conversões p/ ROAS) segmentado por (conta, idioma, dia),
// derivada de MetaInsightDaily nível 'campaign' + o idioma resolvido de cada
// campanha. NÃO requer schema novo: os overrides manuais de idioma vivem em
// AdminConfig (key-value). É a fonte dos números por idioma/conta do
// /admin/revenue (o "Geral" segue usando AdSpend, que é a verdade financeira).

const OVERRIDES_KEY = "meta_campaign_locale_overrides";

export interface SpendRow {
  accountId: string;
  locale: SpendLocale;
  date: string; // YYYY-MM-DD
  spendBrl: number;
  conversionValueBrl: number;
  purchases: number;
}

export interface SpendQuery {
  since?: Date | null;
  until?: Date | null;
  accountIds?: string[]; // default: todas as contas configuradas
}

/** Overrides manuais de idioma por campanha: { [campaignId]: "pt"|"en"|"es" }. */
export async function loadCampaignLocaleOverrides(): Promise<Record<string, string>> {
  const cfg = await prisma.adminConfig.findUnique({ where: { key: OVERRIDES_KEY } });
  if (!cfg?.value) return {};
  try {
    const parsed = JSON.parse(cfg.value);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Grava (merge) um override de idioma para uma campanha. locale null remove. */
export async function setCampaignLocaleOverride(campaignId: string, locale: string | null): Promise<void> {
  const current = await loadCampaignLocaleOverrides();
  if (locale) current[campaignId] = locale;
  else delete current[campaignId];
  await prisma.adminConfig.upsert({
    where: { key: OVERRIDES_KEY },
    create: { key: OVERRIDES_KEY, value: JSON.stringify(current) },
    update: { value: JSON.stringify(current) },
  });
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Linhas de gasto por (conta, idioma, dia) no período. Aplica o cutoff de cada
 * conta (ignora datas anteriores a account.sinceCutoff). O idioma de cada
 * campanha é resolvido por: override manual > modo da conta > prefixo do nome.
 */
export async function getSegmentedSpend(q: SpendQuery = {}): Promise<SpendRow[]> {
  const allAccounts = getMetaAccounts();
  const accountIds = q.accountIds && q.accountIds.length > 0
    ? q.accountIds.map((a) => a.replace(/^act_/, ""))
    : allAccounts.map((a) => a.id);

  const dateFilter: { gte?: Date; lte?: Date } = {};
  if (q.since) dateFilter.gte = q.since;
  if (q.until) dateFilter.lte = q.until;

  const [insights, campaigns, overrides] = await Promise.all([
    prisma.metaInsightDaily.findMany({
      where: {
        level: "campaign",
        accountId: { in: accountIds },
        ...(q.since || q.until ? { date: dateFilter } : {}),
      },
      select: { entityId: true, accountId: true, date: true, spendBrl: true, conversionValueBrl: true, purchases: true },
    }),
    prisma.metaCampaign.findMany({
      where: { accountId: { in: accountIds } },
      select: { id: true, name: true, accountId: true },
    }),
    loadCampaignLocaleOverrides(),
  ]);

  // campaignId -> locale resolvido
  const localeByCampaign = new Map<string, SpendLocale>();
  for (const c of campaigns) {
    localeByCampaign.set(c.id, resolveCampaignLocale({
      name: c.name, accountId: c.accountId, localeOverride: overrides[c.id],
    }));
  }

  // cutoff por conta (YYYY-MM-DD) para descartar dias anteriores
  const cutoffByAccount = new Map<string, string | null>();
  for (const a of allAccounts) cutoffByAccount.set(a.id, a.sinceCutoff);

  const agg = new Map<string, SpendRow>();
  for (const row of insights) {
    const dateStr = ymd(row.date);
    const cutoff = cutoffByAccount.get(row.accountId) ?? null;
    if (cutoff && dateStr < cutoff) continue; // respeita o cutoff da conta

    // Campanha desconhecida (ainda não sincronizada na hierarquia) → unclassified.
    const locale = localeByCampaign.get(row.entityId) ?? UNCLASSIFIED;
    const key = `${row.accountId}|${locale}|${dateStr}`;
    let cur = agg.get(key);
    if (!cur) {
      cur = { accountId: row.accountId, locale, date: dateStr, spendBrl: 0, conversionValueBrl: 0, purchases: 0 };
      agg.set(key, cur);
    }
    cur.spendBrl += row.spendBrl;
    cur.conversionValueBrl += row.conversionValueBrl;
    cur.purchases += row.purchases;
  }

  return [...agg.values()].map((r) => ({
    ...r,
    spendBrl: Math.round(r.spendBrl * 100) / 100,
    conversionValueBrl: Math.round(r.conversionValueBrl * 100) / 100,
  }));
}

export interface SpendTotals {
  spendBrl: number;
  conversionValueBrl: number;
  purchases: number;
}

const emptyTotals = (): SpendTotals => ({ spendBrl: 0, conversionValueBrl: 0, purchases: 0 });

function addInto(t: SpendTotals, r: SpendRow) {
  t.spendBrl += r.spendBrl;
  t.conversionValueBrl += r.conversionValueBrl;
  t.purchases += r.purchases;
}

const round2 = (t: SpendTotals): SpendTotals => ({
  spendBrl: Math.round(t.spendBrl * 100) / 100,
  conversionValueBrl: Math.round(t.conversionValueBrl * 100) / 100,
  purchases: t.purchases,
});

/** Totais por idioma (pt/en/es/unclassified). */
export function totalsByLocale(rows: SpendRow[]): Record<SpendLocale, SpendTotals> {
  const out: Record<string, SpendTotals> = {};
  for (const l of [...LOCALES, UNCLASSIFIED]) out[l] = emptyTotals();
  for (const r of rows) {
    if (!out[r.locale]) out[r.locale] = emptyTotals();
    addInto(out[r.locale], r);
  }
  for (const k of Object.keys(out)) out[k] = round2(out[k]);
  return out as Record<SpendLocale, SpendTotals>;
}

/** Totais por conta. */
export function totalsByAccount(rows: SpendRow[]): Record<string, SpendTotals & { label: string }> {
  const out: Record<string, SpendTotals & { label: string }> = {};
  for (const r of rows) {
    if (!out[r.accountId]) {
      out[r.accountId] = { ...emptyTotals(), label: getMetaAccount(r.accountId)?.label ?? `Conta ${r.accountId}` };
    }
    addInto(out[r.accountId], r);
  }
  for (const k of Object.keys(out)) {
    const { label } = out[k];
    out[k] = { ...round2(out[k]), label };
  }
  return out;
}

/** Total geral das linhas (soma tudo). */
export function totalAll(rows: SpendRow[]): SpendTotals {
  const t = emptyTotals();
  for (const r of rows) addInto(t, r);
  return round2(t);
}

/** Série diária de gasto (para gráfico), opcionalmente filtrada por idioma. */
export function dailySpend(rows: SpendRow[], locale?: SpendLocale): Array<{ date: string; spendBrl: number }> {
  const byDay = new Map<string, number>();
  for (const r of rows) {
    if (locale && r.locale !== locale) continue;
    byDay.set(r.date, (byDay.get(r.date) || 0) + r.spendBrl);
  }
  return [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, spendBrl]) => ({ date, spendBrl: Math.round(spendBrl * 100) / 100 }));
}
