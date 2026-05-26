"use client";

import { useLocale } from "next-intl";
import type { Locale as DateFnsLocale } from "date-fns";
import { getDateFnsLocale } from "@/lib/date-locale";

/**
 * Retorna o locale do date-fns correspondente ao idioma ativo do app.
 * Use no lugar do `ptBR` fixo: `format(date, "EEE", { locale: useDateLocale() })`.
 */
export function useDateLocale(): DateFnsLocale {
  return getDateFnsLocale(useLocale());
}

/**
 * Retorna a string de locale BCP-47 ativa para APIs nativas
 * (`date.toLocaleDateString(useIntlLocale())`).
 */
export function useIntlLocale(): string {
  return useLocale();
}
