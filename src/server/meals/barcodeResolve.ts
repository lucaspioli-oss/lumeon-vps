import { prisma } from "@/lib/db";
import type { MealPhotoEstimateResult } from "@/types/meal-estimate";
import { normalizeEstimateResult } from "./normalizeEstimateResult";

const OFF_API_BASE = "https://world.openfoodfacts.org/api/v2/product";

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

type NutritionCore = {
  name: string;
  brand: string | null;
  servingSize: string | null;
  per100g: boolean;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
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

interface OFFNutriments {
  "energy-kcal_100g"?: number;
  "energy-kcal_serving"?: number;
  proteins_100g?: number;
  proteins_serving?: number;
  carbohydrates_100g?: number;
  carbohydrates_serving?: number;
  fat_100g?: number;
  fat_serving?: number;
}
interface OFFProduct {
  product_name?: string;
  product_name_pt?: string;
  product_name_pt_br?: string;
  brands?: string;
  serving_size?: string;
  nutriments?: OFFNutriments;
}

/** Consulta OpenFoodFacts. Retorna o núcleo nutricional ou null (sem dados).
 *  Lança em falha de rede (o chamador trata como 500). */
async function fetchOffProductCore(barcode: string): Promise<NutritionCore | null> {
  const res = await fetch(`${OFF_API_BASE}/${barcode}.json`, {
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "Lumeon/1.0" },
  });
  if (!res.ok) throw new Error("Erro ao consultar base de dados de alimentos");

  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;

  const product: OFFProduct = data.product;
  const n = product.nutriments;
  if (!n) return null;

  const hasPerServing = !!product.serving_size && n["energy-kcal_serving"] != null;
  const caloriesKcal = hasPerServing ? n["energy-kcal_serving"]! : n["energy-kcal_100g"] ?? 0;
  const proteinG = hasPerServing ? n.proteins_serving ?? 0 : n.proteins_100g ?? 0;
  const carbsG = hasPerServing ? n.carbohydrates_serving ?? 0 : n.carbohydrates_100g ?? 0;
  const fatG = hasPerServing ? n.fat_serving ?? 0 : n.fat_100g ?? 0;

  if (caloriesKcal === 0 && proteinG === 0 && carbsG === 0 && fatG === 0) return null;

  const name =
    product.product_name_pt_br || product.product_name_pt || product.product_name || "Produto";
  const brand = product.brands?.split(",")[0]?.trim() || null;

  return {
    name,
    brand,
    servingSize: hasPerServing ? product.serving_size! : null,
    per100g: !hasPerServing,
    caloriesKcal,
    proteinG,
    carbsG,
    fatG,
  };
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

  const off = await fetchOffProductCore(barcode);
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
