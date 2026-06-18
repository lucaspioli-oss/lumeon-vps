/**
 * Camada de labels i18n-ready.
 *
 * O GANHO de i18n do v2 está na CLASSIFICAÇÃO (que é language-agnostic via
 * tool-calling), não em regex de idioma. Aqui centralizamos os poucos textos
 * voltados ao usuário e os padrões de confirmação/cancelamento, já preparados
 * para PT/EN/ES. As respostas detalhadas dos executores começam em PT (default)
 * com um seam `t()` para tradução futura.
 */

import type { Lang } from "./types";

export const DEFAULT_LANG: Lang = "pt";

/** Confirmação (sim) — multi-idioma. Usado em fluxos de verificação/delete. */
export const CONFIRM_PATTERNS: Record<Lang, RegExp> = {
  pt: /^(sim|claro|confirma(r|do)?|isso|isso mesmo|pode|pode ser|bora|ok|okay|s|positivo|com certeza|exato|certo)\b/i,
  en: /^(yes|yeah|yep|sure|confirm(ed)?|ok|okay|y|do it|go ahead|correct|right)\b/i,
  es: /^(s[ií]|claro|confirmar?|vale|dale|ok|okay|correcto|exacto|hazlo)\b/i,
};

/** Cancelamento (não). */
export const CANCEL_PATTERNS: Record<Lang, RegExp> = {
  pt: /^(n[aã]o|nao|cancela(r)?|deixa|para|negativo|esquece|nada)\b/i,
  en: /^(no|nope|nah|cancel|stop|never\s?mind|forget it)\b/i,
  es: /^(no|cancela(r)?|para|olv[ií]dalo|nada)\b/i,
};

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export const MEAL_TYPE_LABELS: Record<Lang, Record<MealType, string>> = {
  pt: { breakfast: "café da manhã", lunch: "almoço", dinner: "jantar", snack: "lanche" },
  en: { breakfast: "breakfast", lunch: "lunch", dinner: "dinner", snack: "snack" },
  es: { breakfast: "desayuno", lunch: "almuerzo", dinner: "cena", snack: "merienda" },
};

export function mealTypeLabel(lang: Lang, type: string): string {
  const m = MEAL_TYPE_LABELS[lang] ?? MEAL_TYPE_LABELS.pt;
  return m[(type as MealType)] ?? type;
}

export function isConfirm(lang: Lang, text: string): boolean {
  return (CONFIRM_PATTERNS[lang] ?? CONFIRM_PATTERNS.pt).test(text.trim());
}

export function isCancel(lang: Lang, text: string): boolean {
  return (CANCEL_PATTERNS[lang] ?? CANCEL_PATTERNS.pt).test(text.trim());
}

/**
 * Catálogo mínimo de frases genéricas. Chaves estáveis; só PT preenchido por ora.
 * Executores específicos ainda compõem mensagens ricas em PT (v1), mas erros e
 * confirmações passam por aqui para tradução futura sem caçar strings.
 */
const CATALOG: Record<string, Record<Lang, string>> = {
  generic_error: {
    pt: "Ops, tive um probleminha processando isso. Pode repetir?",
    en: "Oops, I had a little trouble with that. Can you repeat?",
    es: "Ups, tuve un problemita con eso. ¿Puedes repetir?",
  },
  not_understood: {
    pt: "Não entendi muito bem. Pode reformular?",
    en: "I didn't quite get that. Can you rephrase?",
    es: "No entendí muy bien. ¿Puedes reformular?",
  },
  nothing_to_undo: {
    pt: "Não encontrei nada recente pra desfazer.",
    en: "I couldn't find anything recent to undo.",
    es: "No encontré nada reciente para deshacer.",
  },
};

export function t(lang: Lang, key: keyof typeof CATALOG): string {
  const entry = CATALOG[key];
  if (!entry) return key;
  return entry[lang] ?? entry.pt;
}
