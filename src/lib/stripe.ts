import Stripe from "stripe";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-02-25.clover",
});

export const PRICE_IDS = {
  monthly: process.env.STRIPE_PRICE_MONTHLY!,
  quarterly: process.env.STRIPE_PRICE_QUARTERLY!,
  annual: process.env.STRIPE_PRICE_ANNUAL!,
} as const;

export type PlanInterval = keyof typeof PRICE_IDS;

/** Days of access per plan (used for expiration tracking) */
export const PLAN_DAYS: Record<PlanInterval, number> = {
  monthly: 33,    // 30 + 3 grace
  quarterly: 95,  // 90 + 5 grace
  annual: 370,    // 365 + 5 grace
};
