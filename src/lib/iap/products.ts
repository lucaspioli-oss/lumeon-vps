export const IAP_BUNDLE_ID = "com.lumeonapp";

export const IAP_PRODUCT_MONTHLY = "Lumeon_pro_mensal";
export const IAP_PRODUCT_QUARTERLY = "Lumeon_pro_trimestral";
export const IAP_PRODUCT_YEARLY = "Lumeon_pro_anual";

export const IAP_PRODUCT_IDS = [
  IAP_PRODUCT_MONTHLY,
  IAP_PRODUCT_QUARTERLY,
  IAP_PRODUCT_YEARLY,
] as const;

export type IapPlan = "monthly" | "quarterly" | "annual";

export function productIdToPlan(productId: string | null | undefined): IapPlan | null {
  if (productId === IAP_PRODUCT_MONTHLY) return "monthly";
  if (productId === IAP_PRODUCT_QUARTERLY) return "quarterly";
  if (productId === IAP_PRODUCT_YEARLY) return "annual";
  return null;
}
