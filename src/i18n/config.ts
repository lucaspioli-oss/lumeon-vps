/**
 * Configuração central de internacionalização (i18n) do Lumeon.
 *
 * Etapa 1: tradução completa da UI para EN + ES (PT-BR é o idioma original).
 * O locale é resolvido por cookie (sem segmento /[locale] na URL por enquanto).
 * URLs por idioma entram na fase de anúncios.
 */

export const locales = ["pt-BR", "en", "es"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "pt-BR";

/** Cookie onde a preferência de idioma do usuário fica persistida. */
export const LOCALE_COOKIE = "lumeon-locale";

/** Nome do idioma exibido no próprio idioma (autônimo). */
export const localeNames: Record<Locale, string> = {
  "pt-BR": "Português",
  en: "English",
  es: "Español",
};

/** Bandeira (emoji) representando o idioma — usada no seletor. */
export const localeFlags: Record<Locale, string> = {
  "pt-BR": "🇧🇷",
  en: "🇺🇸",
  es: "🇪🇸",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}
