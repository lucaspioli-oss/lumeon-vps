// Config das contas de anúncio da Meta e resolução de idioma (locale) por
// campanha. Fonte única para: quais contas sincronizar, cutoff por conta e como
// atribuir cada campanha a um idioma (pt/en/es) para os painéis por idioma do
// /admin/revenue.
//
// Contexto (jun/2026):
//  - Conta "5" (BR): 100% Lumeon a partir de 13/03/2026 e 100% PT. Campanhas
//    NÃO têm prefixo de idioma → modo "single" força tudo em PT. Cutoff protege
//    contra gasto pré-Lumeon (campanhas de outros produtos, todas pré-13/03).
//  - Conta "CA 03" (Global): campanhas prefixadas por idioma ("EN - GLOBAL",
//    "ES - LATAM", "PT- BR") → modo "prefix" infere pelo nome.

export type Locale = "pt" | "en" | "es";
export const LOCALES: readonly Locale[] = ["pt", "en", "es"] as const;

// Balde para gasto de campanha que não casou com nenhum idioma (num modo
// "prefix" sem default). NUNCA some em silêncio — aparece visível no painel Geral
// para o usuário renomear a campanha ou classificar manualmente.
export const UNCLASSIFIED = "unclassified" as const;
export type SpendLocale = Locale | typeof UNCLASSIFIED;

export function isLocale(v: string | null | undefined): v is Locale {
  return v === "pt" || v === "en" || v === "es";
}

export interface MetaAccount {
  /** account_id nativo da Meta, SEM o prefixo "act_". */
  id: string;
  /** rótulo humano exibido no seletor de conta. */
  label: string;
  /** idioma-fallback quando a campanha não tem prefixo. null = vira UNCLASSIFIED. */
  defaultLocale: Locale | null;
  /** YYYY-MM-DD: ignora qualquer dado desta conta anterior a esta data. null = sem corte. */
  sinceCutoff: string | null;
  /** single = tudo no defaultLocale (ignora nome). prefix = infere do nome da campanha. */
  localeMode: "single" | "prefix";
}

// Config canônica das contas conhecidas. IDs de conta de anúncio não são
// segredo (aparecem na URL do Gerenciador), mas dá para sobrescrever tudo via
// env META_ADS_ACCOUNTS (JSON) sem redeploy de código.
const KNOWN_ACCOUNTS: MetaAccount[] = [
  {
    id: "1706083056588274",
    label: "Conta 5 (BR)",
    defaultLocale: "pt",
    sinceCutoff: "2026-03-13",
    localeMode: "single",
  },
  {
    id: "3970872756486967",
    label: "CA 03 (Global)",
    defaultLocale: null,
    sinceCutoff: null,
    localeMode: "prefix",
  },
];

let cachedAccounts: MetaAccount[] | null = null;

function parseAccountsEnv(raw: string): MetaAccount[] | null {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const out: MetaAccount[] = [];
    for (const a of parsed) {
      if (!a || typeof a.id !== "string") continue;
      out.push({
        id: String(a.id).replace(/^act_/, ""),
        label: typeof a.label === "string" ? a.label : `Conta ${a.id}`,
        defaultLocale: isLocale(a.defaultLocale) ? a.defaultLocale : null,
        sinceCutoff: typeof a.sinceCutoff === "string" ? a.sinceCutoff : null,
        localeMode: a.localeMode === "prefix" ? "prefix" : "single",
      });
    }
    return out.length > 0 ? out : null;
  } catch {
    return null;
  }
}

/**
 * Lista de contas de anúncio a sincronizar/exibir. Prioridade:
 *  1. env META_ADS_ACCOUNTS (JSON) — override total sem redeploy.
 *  2. KNOWN_ACCOUNTS (default de código).
 * Em ambos os casos, garante que o env legado META_ADS_ACCOUNT_ID esteja
 * presente (retrocompatibilidade com a config single-account original).
 */
export function getMetaAccounts(): MetaAccount[] {
  if (cachedAccounts) return cachedAccounts;

  const fromEnv = process.env.META_ADS_ACCOUNTS ? parseAccountsEnv(process.env.META_ADS_ACCOUNTS) : null;
  const base = fromEnv ?? KNOWN_ACCOUNTS;

  // Retrocompat: se o env single-account aponta para uma conta ausente da lista,
  // adiciona como PT single (comportamento equivalente ao antigo).
  const legacyId = process.env.META_ADS_ACCOUNT_ID?.replace(/^act_/, "");
  const list = [...base];
  if (legacyId && !list.some((a) => a.id === legacyId)) {
    list.push({
      id: legacyId,
      label: `Conta ${legacyId}`,
      defaultLocale: "pt",
      sinceCutoff: null,
      localeMode: "single",
    });
  }

  cachedAccounts = list;
  return list;
}

export function getMetaAccount(id: string): MetaAccount | undefined {
  const clean = id.replace(/^act_/, "");
  return getMetaAccounts().find((a) => a.id === clean);
}

export function getMetaToken(): string {
  const token = process.env.META_ADS_ACCESS_TOKEN;
  if (!token) throw new Error("META_ADS_ACCESS_TOKEN deve estar definido no .env");
  return token;
}

// Só para testes/reset em runtime longo (não usado em produção).
export function _resetAccountsCache(): void {
  cachedAccounts = null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Resolução de idioma
// ─────────────────────────────────────────────────────────────────────────────

function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Infere o idioma de um nome de campanha/criativo de forma TOLERANTE.
 * Pega o token de idioma no início da string OU delimitado por não-letra:
 *   "EN - GLOBAL", "ES - LATAM", "PT- BR", "[EN]", "(ES)", "campanha ES 2".
 * Usa fronteira de token (não substring) para evitar falso-positivo em palavras
 * como "PRESENTE" (en) ou "ESC" (es). Retorna null se nada casar.
 */
export function inferLocaleFromName(name: string | null | undefined): Locale | null {
  if (!name) return null;
  const n = stripAccents(name).toLowerCase();
  // token = [start | não-letra] TOKEN [não-letra | end]. Primeiro token vence
  // (o prefixo do nome), então basta o primeiro match.
  const m = /(?:^|[^a-z])(ptbr|pt|br|portugues|es|esp|espanol|latam|en|eng|english|global)(?:[^a-z]|$)/.exec(n);
  if (!m) return null;
  const t = m[1];
  if (t === "pt" || t === "ptbr" || t === "br" || t === "portugues") return "pt";
  if (t === "es" || t === "esp" || t === "espanol" || t === "latam") return "es";
  return "en"; // en | eng | english | global
}

/**
 * Resolve o idioma efetivo de uma campanha, na ordem:
 *   1. override manual (MetaCampaign.localeOverride) — decisão do usuário, manda.
 *   2. modo "single" → defaultLocale da conta (ignora o nome).
 *   3. modo "prefix" → infere do nome; senão defaultLocale; senão UNCLASSIFIED.
 * NUNCA joga fora em silêncio: sem match e sem default vira UNCLASSIFIED (visível).
 */
export function resolveCampaignLocale(opts: {
  name: string | null | undefined;
  accountId: string;
  localeOverride?: string | null;
}): SpendLocale {
  if (isLocale(opts.localeOverride)) return opts.localeOverride;

  const account = getMetaAccount(opts.accountId);
  const mode = account?.localeMode ?? "prefix";
  const fallback = account?.defaultLocale ?? null;

  if (mode === "single") {
    return fallback ?? inferLocaleFromName(opts.name) ?? UNCLASSIFIED;
  }
  // prefix
  return inferLocaleFromName(opts.name) ?? fallback ?? UNCLASSIFIED;
}

/**
 * Normaliza o User.locale (que pode ser null, "pt", "pt-BR", "en", "es",
 * "en-US"...) para um dos 3 idiomas. null/desconhecido → pt (a base pré-i18n é
 * toda brasileira).
 */
export function normalizeUserLocale(locale: string | null | undefined): Locale {
  if (!locale) return "pt";
  const l = locale.toLowerCase();
  if (l.startsWith("en")) return "en";
  if (l.startsWith("es")) return "es";
  return "pt";
}
