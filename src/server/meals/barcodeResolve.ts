import { prisma } from "@/lib/db";
import type { MealPhotoEstimateResult } from "@/types/meal-estimate";
import { normalizeEstimateResult } from "./normalizeEstimateResult";
import { fetchOffProductByBarcode, type NutritionCore } from "./openFoodFacts";

export type BarcodeProductDTO = {
  barcode: string;
  name: string;
  brand: string | null;
  servingSize: string | null;
  per100g: boolean;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: "openfoodfacts" | "catalog" | "user_override";
  verified: boolean;
  personalOverride: boolean;
};

/** Mapeia os valores crus do produto para o MealPhotoEstimateResult (mesma
 *  lógica de findBarcodeProduct, agora compartilhada). */
function buildEstimateResult(p: NutritionCore): MealPhotoEstimateResult {
  const displayName = p.brand ? `${p.name} (${p.brand})` : p.name;
  const portion = p.servingSize || (p.per100g ? "100g" : "1 porção");

  let suggestedQuality: "healthy" | "ok" | "heavy" = "ok";
  if (p.caloriesKcal > 400) suggestedQuality = "heavy";
  else if (p.caloriesKcal < 200) suggestedQuality = "healthy";

  return normalizeEstimateResult({
    items: [
      {
        name: displayName,
        estimatedPortion: portion,
        caloriesKcal: p.caloriesKcal,
        macros: { proteinG: p.proteinG, carbsG: p.carbsG, fatG: p.fatG },
      },
    ],
    totals: {
      caloriesKcal: p.caloriesKcal,
      macros: { proteinG: p.proteinG, carbsG: p.carbsG, fatG: p.fatG },
    },
    suggestedQuality,
  });
}

/**
 * Resolve um barcode aplicando precedência:
 *   1) override pessoal do usuário  → source "user_override", personalOverride true
 *   2) catálogo global (BarcodeProduct) → source "catalog"
 *   3) OpenFoodFacts → source "openfoodfacts"
 * Retorna o estimate pronto + o bloco product cru, ou null se não encontrado.
 */
export async function resolveBarcode(
  userId: string,
  barcode: string
): Promise<{ result: MealPhotoEstimateResult; product: BarcodeProductDTO } | null> {
  const override = await prisma.userBarcodeOverride.findUnique({
    where: { userId_barcode: { userId, barcode } },
  });
  if (override) {
    const core: NutritionCore = {
      name: override.name,
      brand: override.brand,
      servingSize: override.servingSize,
      per100g: override.per100g,
      caloriesKcal: override.caloriesKcal,
      proteinG: override.proteinG,
      carbsG: override.carbsG,
      fatG: override.fatG,
    };
    const product: BarcodeProductDTO = {
      barcode,
      ...core,
      source: "user_override",
      verified: false,
      personalOverride: true,
    };
    return { result: buildEstimateResult(core), product };
  }

  const catalog = await prisma.barcodeProduct.findUnique({ where: { barcode } });
  if (catalog) {
    const core: NutritionCore = {
      name: catalog.name,
      brand: catalog.brand,
      servingSize: catalog.servingSize,
      per100g: catalog.per100g,
      caloriesKcal: catalog.caloriesKcal,
      proteinG: catalog.proteinG,
      carbsG: catalog.carbsG,
      fatG: catalog.fatG,
    };
    const product: BarcodeProductDTO = {
      barcode,
      ...core,
      source: "catalog",
      verified: catalog.verified,
      personalOverride: false,
    };
    return { result: buildEstimateResult(core), product };
  }

  const off = await fetchOffProductByBarcode(barcode);
  if (off) {
    const product: BarcodeProductDTO = {
      barcode,
      ...off,
      source: "openfoodfacts",
      verified: false,
      personalOverride: false,
    };
    return { result: buildEstimateResult(off), product };
  }

  return null;
}
