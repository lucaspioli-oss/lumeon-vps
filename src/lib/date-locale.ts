import { ptBR, enUS, es } from "date-fns/locale";
import type { Locale as DateFnsLocale } from "date-fns";

/**
 * Mapeia o locale do app (next-intl) para o locale do date-fns.
 * Usado para que datas (dias da semana, meses, datas relativas) sigam
 * o idioma escolhido pelo usuário em vez de ficarem fixas em pt-BR.
 *
 * Server-safe (sem "use client"). Em client components, use o hook
 * `useDateLocale()` de `@/lib/hooks/use-date-locale`.
 */
const DATE_FNS_LOCALES: Record<string, DateFnsLocale> = {
  "pt-BR": ptBR,
  en: enUS,
  es,
};

export function getDateFnsLocale(locale: string | undefined | null): DateFnsLocale {
  return (locale && DATE_FNS_LOCALES[locale]) || ptBR;
}

/**
 * Locale BCP-47 para APIs nativas (toLocaleDateString/toLocaleString/Intl).
 * O locale do app já é compatível ("pt-BR" | "en" | "es"), então apenas
 * normaliza para um fallback seguro.
 */
export function getIntlLocale(locale: string | undefined | null): string {
  return locale || "pt-BR";
}
