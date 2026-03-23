import { prisma } from "@/lib/db";
import type { MealPhotoEstimateResult } from "@/types/meal-estimate";
import { normalizeEstimateResult } from "./normalizeEstimateResult";

export async function findBarcodeProduct(barcode: string): Promise<MealPhotoEstimateResult | null> {
  const product = await prisma.barcodeProduct.findUnique({
    where: { barcode },
  });

  if (!product) return null;

  const displayName = product.brand
    ? `${product.name} (${product.brand})`
    : product.name;

  const portion = product.servingSize || (product.per100g ? "100g" : "1 porção");

  const kcalRef = product.per100g ? product.caloriesKcal : product.caloriesKcal;
  let suggestedQuality: "healthy" | "ok" | "heavy" = "ok";
  if (kcalRef > 400) suggestedQuality = "heavy";
  else if (kcalRef < 200) suggestedQuality = "healthy";

  const raw = {
    items: [
      {
        name: displayName,
        estimatedPortion: portion,
        caloriesKcal: product.caloriesKcal,
        macros: {
          proteinG: product.proteinG,
          carbsG: product.carbsG,
          fatG: product.fatG,
        },
      },
    ],
    totals: {
      caloriesKcal: product.caloriesKcal,
      macros: {
        proteinG: product.proteinG,
        carbsG: product.carbsG,
        fatG: product.fatG,
      },
    },
    suggestedQuality,
  };

  return normalizeEstimateResult(raw);
}

export async function saveBarcodeProduct(params: {
  barcode: string;
  name: string;
  brand?: string;
  servingSize?: string;
  per100g: boolean;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  userId: string;
}): Promise<void> {
  await prisma.barcodeProduct.upsert({
    where: { barcode: params.barcode },
    update: {
      name: params.name,
      brand: params.brand,
      servingSize: params.servingSize,
      per100g: params.per100g,
      caloriesKcal: params.caloriesKcal,
      proteinG: params.proteinG,
      carbsG: params.carbsG,
      fatG: params.fatG,
    },
    create: {
      barcode: params.barcode,
      name: params.name,
      brand: params.brand,
      servingSize: params.servingSize,
      per100g: params.per100g,
      caloriesKcal: params.caloriesKcal,
      proteinG: params.proteinG,
      carbsG: params.carbsG,
      fatG: params.fatG,
      addedByUserId: params.userId,
      source: "label_photo",
    },
  });
}
