import Stripe from "stripe";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-02-25.clover",
});

/** Preços em BRL (mercado nacional — LPs em pt-BR). */
export const PRICE_IDS = {
  monthly: process.env.STRIPE_PRICE_MONTHLY!,
  quarterly: process.env.STRIPE_PRICE_QUARTERLY!,
  annual: process.env.STRIPE_PRICE_ANNUAL!,
} as const;

/** Preços em USD (mercado internacional — LPs /en e /es). */
export const PRICE_IDS_USD = {
  monthly: process.env.STRIPE_PRICE_MONTHLY_USD!,
  quarterly: process.env.STRIPE_PRICE_QUARTERLY_USD!,
  annual: process.env.STRIPE_PRICE_ANNUAL_USD!,
} as const;

export type PlanInterval = keyof typeof PRICE_IDS;

/** Moeda do checkout. BRL é o padrão (mercado nacional). */
export type Currency = "brl" | "usd";

/**
 * Resolve o Stripe Price ID para um plano numa dada moeda.
 * Usado pelo checkout para escolher a tabela de preços certa (BRL vs USD).
 */
export function getPriceId(plan: PlanInterval, currency: Currency = "brl"): string | undefined {
  return currency === "usd" ? PRICE_IDS_USD[plan] : PRICE_IDS[plan];
}

export function isCurrency(value: unknown): value is Currency {
  return value === "brl" || value === "usd";
}

/** Days of access per plan (used for expiration tracking) */
export const PLAN_DAYS: Record<PlanInterval, number> = {
  monthly: 33,    // 30 + 3 grace
  quarterly: 95,  // 90 + 5 grace
  annual: 370,    // 365 + 5 grace
};
