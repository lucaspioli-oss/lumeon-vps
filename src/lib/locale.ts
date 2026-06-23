/**
 * i18n de backend — seleção de locale a partir do header Accept-Language e
 * helpers para localizar conteúdo (linhas do banco + diretivas de LLM).
 *
 * O app já manda o `Accept-Language` (pt-BR / en / es). Aqui resolvemos para
 * um dos três locales suportados (default pt) e aplicamos overrides quando
 * existirem. PT é sempre o fallback canônico — nunca há override pra pt.
 */

export type Locale = "pt" | "en" | "es";

const SUPPORTED: Locale[] = ["pt", "en", "es"];

/** Nome do idioma usado em diretivas de prompt pro LLM. */
export const LOCALE_NAME: Record<Locale, string> = {
  pt: "Portuguese (Brazil)",
  en: "English",
  es: "Spanish",
};

/**
 * Resolve o header Accept-Language para pt | en | es (default pt).
 * Respeita os pesos `q=` ("pt-BR,pt;q=0.9,en;q=0.8" → pt).
 */
export function pickLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return "pt";

  const ranked = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, ...rest] = part.trim().split(";");
      const qParam = rest.find((p) => p.trim().startsWith("q="));
      const q = qParam ? parseFloat(qParam.trim().slice(2)) : 1;
      return {
        base: tag.trim().toLowerCase().split("-")[0],
        q: Number.isFinite(q) ? q : 1,
      };
    })
    .sort((a, b) => b.q - a.q);

  for (const { base } of ranked) {
    if (SUPPORTED.includes(base as Locale)) return base as Locale;
  }
  return "pt";
}

/** Shape do campo `translations` (Json?) em RoomTemplate / Community. */
type TranslationOverride = { name?: string; description?: string };
type TranslationsField = Partial<Record<Exclude<Locale, "pt">, TranslationOverride>>;

/**
 * Aplica o override de locale sobre `name`/`description` de uma linha e
 * REMOVE o campo `translations` do objeto retornado (não vaza no payload).
 *
 * - pt (ou sem translations) → linha original sem o campo translations.
 * - en/es → name/description trocados pelo override quando presente; só
 *   sobrescreve chaves que já existem na linha (respeita o `select`).
 */
export function localizeRow<T extends object>(
  row: T,
  loc: Locale,
): Omit<T, "translations"> {
  const { translations, ...rest } = row as Record<string, unknown> & {
    translations?: unknown;
  };

  if (loc !== "pt" && translations) {
    const tr = (translations as TranslationsField)[loc];
    if (tr) {
      if (tr.name && "name" in rest) rest.name = tr.name;
      if (tr.description && "description" in rest) rest.description = tr.description;
    }
  }

  return rest as Omit<T, "translations">;
}

/**
 * Diretiva forte de idioma pra concatenar no system prompt de geradores LLM
 * (planos de treino/alimentação). Vazia pra pt (comportamento inalterado).
 *
 * Mantém chaves JSON e enums canônicos — só o texto voltado ao usuário muda.
 */
export function localeDirective(loc: Locale): string {
  if (loc === "pt") return "";
  const lang = LOCALE_NAME[loc];
  return `\n\n=== LANGUAGE (CRITICAL) ===\nWrite ALL user-facing TEXT VALUES in ${lang}: titles, names, descriptions, tips, labels, instructions, recipe steps, shopping-list item names. Do NOT translate JSON keys/field names, and do NOT translate enum or string-id values (e.g. type/category/slug fields) — keep those EXACTLY as specified. Only human-readable content values must be in ${lang}.`;
}
