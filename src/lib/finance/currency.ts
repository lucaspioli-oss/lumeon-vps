/**
 * Multi-moeda — moeda como UNIDADE DE CONTA, sem câmbio.
 *
 * O usuário escolhe a moeda em que opera (Settings.currency) e TODOS os valores
 * ficam nessa moeda, sem conversão de taxa. Este módulo é a fonte única do
 * conjunto de moedas suportadas, do locale por moeda e da formatação.
 *
 * Pluggy/Open Finance é sempre BRL — por isso a integração é gated para BRL.
 */
import { prisma } from "@/lib/db";

/** Conjunto único de moedas suportadas. Reusado na validação e na formatação. */
export const SUPPORTED_CURRENCIES = [
  "BRL",
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "MXN",
  "ARS",
  "COP",
  "CLP",
  "PEN",
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const DEFAULT_CURRENCY: SupportedCurrency = "BRL";

export function isSupportedCurrency(value: unknown): value is SupportedCurrency {
  return (
    typeof value === "string" &&
    (SUPPORTED_CURRENCIES as readonly string[]).includes(value)
  );
}

/** Locale por moeda — usado para símbolo/separadores no Intl.NumberFormat. */
const CURRENCY_LOCALE: Record<SupportedCurrency, string> = {
  BRL: "pt-BR",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
  CAD: "en-CA",
  AUD: "en-AU",
  MXN: "es-MX",
  ARS: "es-AR",
  COP: "es-CO",
  CLP: "es-CL",
  PEN: "es-PE",
};

/**
 * Formata um valor monetário na moeda informada (símbolo/locale derivados dela).
 * Moeda inválida cai para BRL (defensivo).
 */
export function formatCurrency(value: number, currency: string): string {
  const cur = isSupportedCurrency(currency) ? currency : DEFAULT_CURRENCY;
  return new Intl.NumberFormat(CURRENCY_LOCALE[cur], {
    style: "currency",
    currency: cur,
    minimumFractionDigits: 2,
  }).format(value);
}

/**
 * Moeda de conta do usuário autenticado. Fonte de verdade: Settings.currency.
 * Default BRL quando não há Settings ou o valor é inválido. Use para CARIMBAR
 * o campo `currency` server-side na criação de transação/meta/conta.
 */
export async function getUserCurrency(
  userId: string,
): Promise<SupportedCurrency> {
  const settings = await prisma.settings.findUnique({
    where: { userId },
    select: { currency: true },
  });
  return isSupportedCurrency(settings?.currency)
    ? settings!.currency
    : DEFAULT_CURRENCY;
}
