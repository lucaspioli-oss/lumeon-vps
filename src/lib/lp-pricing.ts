import { getFxRate } from "@/lib/fx";

/**
 * Localização de preço das landing pages.
 *
 * Mostra o preço dos planos na moeda local do visitante (valor aproximado), em
 * cima da moeda-base da LP (BRL no `/`, USD em `/es` e `/en`). O valor exato é
 * sempre cobrado pela Stripe no checkout via Adaptive Pricing — aqui é só
 * estimativa de vitrine, por isso o aviso "cobrado na sua moeda no checkout".
 *
 * Regra de ouro: só converte quando a moeda local difere da base. Visitante na
 * moeda-base (brasileiro no `/`, americano no `/en`) recebe `approx=false` e o
 * componente mantém os literais originais — zero regressão pro público principal.
 */

/**
 * País (ISO-3166 alpha-2) → moeda (ISO-4217) dos mercados que importam.
 *
 * REGRA: só entram aqui países que o Stripe Adaptive Pricing SUPORTA converter —
 * a vitrine promete "cobrado em X no checkout" e isso precisa ser verdade.
 * AR/UY/BO/PY foram REMOVIDOS (1 jul 2026): a Meta lista esses países como NÃO
 * suportados pelo Adaptive Pricing → o checkout cobra USD, então a vitrine
 * mantém USD (fallback default) pra não prometer moeda errada.
 */
const COUNTRY_CURRENCY: Record<string, string> = {
  BR: "BRL",
  US: "USD",
  // LatAm hispânica (suportada pelo Adaptive Pricing)
  MX: "MXN",
  CO: "COP",
  CL: "CLP",
  PE: "PEN",
  CR: "CRC",
  GT: "GTQ",
  DO: "DOP",
  HN: "HNL",
  // EC, SV, PA usam dólar — mantêm USD (default abaixo)
  // Anglo
  GB: "GBP",
  CA: "CAD",
  AU: "AUD",
  NZ: "NZD",
  // Zona do euro
  PT: "EUR", ES: "EUR", FR: "EUR", DE: "EUR", IT: "EUR", IE: "EUR",
  NL: "EUR", BE: "EUR", AT: "EUR", FI: "EUR", GR: "EUR", LU: "EUR",
  EE: "EUR", LV: "EUR", LT: "EUR", SK: "EUR", SI: "EUR", HR: "EUR",
  CY: "EUR", MT: "EUR", MC: "EUR", AD: "EUR",
  // Europa fora do euro
  NO: "NOK", SE: "SEK", DK: "DKK", CH: "CHF", PL: "PLN", CZ: "CZK",
  HU: "HUF", RO: "RON", TR: "TRY", UA: "UAH",
  // Ásia / Oriente Médio
  IN: "INR", ID: "IDR", PH: "PHP", TH: "THB", VN: "VND", MY: "MYR",
  SG: "SGD", HK: "HKD", TW: "TWD", KR: "KRW", JP: "JPY", IL: "ILS",
  AE: "AED", SA: "SAR", BD: "BDT",
  // África
  ZA: "ZAR", MA: "MAD", KE: "KES",
};

/** Locale por moeda — usado pelo Intl.NumberFormat para símbolo/separadores. */
const CURRENCY_LOCALE: Record<string, string> = {
  BRL: "pt-BR", USD: "en-US", EUR: "de-DE", GBP: "en-GB", CAD: "en-CA",
  AUD: "en-AU", NZD: "en-NZ", MXN: "es-MX", COP: "es-CO",
  CLP: "es-CL", PEN: "es-PE",
  CRC: "es-CR", GTQ: "es-GT", DOP: "es-DO", HNL: "es-HN",
  NOK: "nb-NO", SEK: "sv-SE", DKK: "da-DK", CHF: "de-CH", PLN: "pl-PL",
  CZK: "cs-CZ", HUF: "hu-HU", RON: "ro-RO", TRY: "tr-TR", UAH: "uk-UA",
  INR: "en-IN", IDR: "id-ID", PHP: "en-PH", THB: "th-TH", VND: "vi-VN",
  MYR: "ms-MY", SGD: "en-SG", HKD: "zh-HK", TWD: "zh-TW", KRW: "ko-KR",
  JPY: "ja-JP", ILS: "he-IL", AED: "ar-AE", SAR: "ar-SA", BDT: "bn-BD",
  ZAR: "en-ZA", MAD: "fr-MA", KES: "en-KE",
};

/** Moedas de valor nominal alto — arredondamos pra centena pra ficar "redondo". */
const BIG_NOMINAL = new Set(["COP", "CLP", "CRC", "IDR", "VND", "KRW", "HUF"]);

/** Resolve a moeda local a partir do código de país (default USD p/ desconhecidos). */
export function currencyForCountry(country: string | null): string {
  if (!country) return "USD";
  return COUNTRY_CURRENCY[country.toUpperCase()] || "USD";
}

/** Bandeira emoji a partir do código de país ISO alpha-2. */
export function countryToFlag(country: string | null): string {
  if (!country || country.length !== 2) return "";
  const cc = country.toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return "";
  const A = 0x1f1e6;
  return String.fromCodePoint(A + (cc.charCodeAt(0) - 65), A + (cc.charCodeAt(1) - 65));
}

/** Arredondamento "de vitrine": tira casas e deixa o número redondo. */
function prettyRound(amount: number, currency: string): number {
  if (BIG_NOMINAL.has(currency)) return Math.round(amount / 100) * 100;
  return Math.round(amount);
}

/**
 * Formata um valor já arredondado na moeda informada, 0 casas decimais.
 *
 * Usa `currencyDisplay: "code"` (ex.: "MXN 105") em vez do símbolo. Muitas moedas
 * latino-americanas usam "$" (MXN, ARS, CLP, COP…), o que confundiria o usuário
 * que viu o preço-base em US$ — "$105" pareceria 105 dólares. O código ISO é
 * inequívoco e casa com o aviso "cobrado em MXN". O locale nativo é mantido só
 * para os separadores de milhar (ex.: "COP 410.000").
 */
function fmt(amount: number, currency: string): string {
  const locale = CURRENCY_LOCALE[currency] || "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: "code",
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount)}`;
  }
}

/** Valores-base de um conjunto de planos, na moeda-base da LP. */
export type PlanAmounts = {
  monthlyPerMonth: number;
  quarterlyPerMonth: number;
  quarterlyTotal: number;
  annualPerMonth: number;
  annualTotal: number;
};

/** Pacote de strings já formatadas (serializável p/ passar server→client). */
export type LpPricing = {
  /** true quando houve conversão (moeda local ≠ base) → usar valores localizados e aviso. */
  approx: boolean;
  country: string | null;
  currency: string;
  flag: string;
  /** Aviso curto p/ exibir perto do preço (i18n por `lang`). */
  notice: string;
  // valores por período (na moeda local quando approx)
  monthlyPerMonth: string;
  quarterlyPerMonth: string;
  annualPerMonth: string;
  monthlyTotal: string;
  quarterlyTotal: string;
  annualTotal: string;
  monthlyPerDay: string;
  quarterlyPerDay: string;
  annualPerDay: string;
  /** Economia do trimestral vs mensal (valor curto p/ badge). */
  quarterlySavings: string;
};

const NOTICE: Record<string, (cur: string) => string> = {
  "pt-BR": (c) => `valor aproximado — cobrado em ${c} no checkout`,
  es: (c) => `valor aproximado — cobrado en ${c} al pagar`,
  en: (c) => `approx. — charged in ${c} at checkout`,
};

const NATIVE_NOTICE: Record<string, (c: string) => string> = {
  "pt-BR": (c) => `preço para o seu país — cobrado em ${c}`,
  es: (c) => `precio para tu país — cobrado en ${c}`,
  en: (c) => `pricing for your country — charged in ${c}`,
};

/**
 * Pacote de preços "nativo": valores já na moeda local exata, SEM conversão de
 * câmbio. Usado quando o visitante está no mercado doméstico da conta Stripe
 * (Brasil) numa LP internacional (/en, /es) — o Adaptive Pricing não converte
 * pro mercado doméstico, então mostramos e cobramos o preço BRL nativo (exato,
 * com centavos, símbolo da moeda). Não é aproximado, por isso não usa o "valor
 * aproximado" — o aviso explica que é o preço do país do visitante.
 *
 * @param country  código ISO do país (p/ a bandeira)
 * @param currency moeda nativa (ex.: "BRL")
 * @param amounts  valores nativos já na moeda local
 * @param lang     idioma da LP p/ o aviso ("pt-BR" | "es" | "en")
 */
export function nativePricing(
  country: string | null,
  currency: string,
  amounts: PlanAmounts,
  lang: "pt-BR" | "es" | "en",
): LpPricing {
  const locale = CURRENCY_LOCALE[currency] || "pt-BR";
  const f = (v: number) =>
    new Intl.NumberFormat(locale, { style: "currency", currency }).format(v);
  const perDay = (perMonth: number) => f(perMonth / 30);
  return {
    approx: true,
    country,
    currency,
    flag: countryToFlag(country),
    notice: (NATIVE_NOTICE[lang] || NATIVE_NOTICE.en)(currency),
    monthlyPerMonth: f(amounts.monthlyPerMonth),
    quarterlyPerMonth: f(amounts.quarterlyPerMonth),
    annualPerMonth: f(amounts.annualPerMonth),
    monthlyTotal: f(amounts.monthlyPerMonth),
    quarterlyTotal: f(amounts.quarterlyTotal),
    annualTotal: f(amounts.annualTotal),
    monthlyPerDay: perDay(amounts.monthlyPerMonth),
    quarterlyPerDay: perDay(amounts.quarterlyPerMonth),
    annualPerDay: perDay(amounts.annualPerMonth),
    quarterlySavings: f((amounts.monthlyPerMonth - amounts.quarterlyPerMonth) * 3),
  };
}

/**
 * Calcula o pacote de preços localizado.
 *
 * @param country  código ISO do país (ou null → sem conversão)
 * @param base     moeda-base da LP ("BRL" | "USD")
 * @param amounts  valores-base dos planos
 * @param lang     idioma da LP p/ o aviso ("pt-BR" | "es" | "en")
 */
export async function resolveLpPricing(
  country: string | null,
  base: string,
  amounts: PlanAmounts,
  lang: "pt-BR" | "es" | "en",
): Promise<LpPricing | null> {
  const currency = currencyForCountry(country);
  const flag = countryToFlag(country);

  // Mesma moeda da base → não converte; componente usa os literais originais.
  if (currency === base) return null;

  let rate: number;
  try {
    rate = await getFxRate(base, currency);
  } catch {
    return null; // falha de câmbio → degrada pros literais originais
  }
  if (!rate || rate <= 0 || rate === 1) return null;

  const money = (v: number) => fmt(prettyRound(v * rate, currency), currency);
  const perDay = (perMonth: number) =>
    fmt(prettyRound((perMonth * rate) / 30, currency), currency);

  return {
    approx: true,
    country,
    currency,
    flag,
    notice: (NOTICE[lang] || NOTICE.en)(currency),
    monthlyPerMonth: money(amounts.monthlyPerMonth),
    quarterlyPerMonth: money(amounts.quarterlyPerMonth),
    annualPerMonth: money(amounts.annualPerMonth),
    monthlyTotal: money(amounts.monthlyPerMonth),
    quarterlyTotal: money(amounts.quarterlyTotal),
    annualTotal: money(amounts.annualTotal),
    monthlyPerDay: perDay(amounts.monthlyPerMonth),
    quarterlyPerDay: perDay(amounts.quarterlyPerMonth),
    annualPerDay: perDay(amounts.annualPerMonth),
    quarterlySavings: fmt(
      prettyRound((amounts.monthlyPerMonth - amounts.quarterlyPerMonth) * 3 * rate, currency),
      currency,
    ),
  };
}
