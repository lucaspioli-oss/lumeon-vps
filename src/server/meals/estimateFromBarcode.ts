import type { MealPhotoEstimateResult } from "@/types/meal-estimate";
import { normalizeEstimateResult } from "./normalizeEstimateResult";
import { findBarcodeProduct } from "./barcodeProductDb";

const OFF_API_BASE = "https://world.openfoodfacts.org/api/v2/product";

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

export async function estimateFromBarcode(
  barcode: string
): Promise<MealPhotoEstimateResult> {
  // Check local DB first (fast, free)
  const localResult = await findBarcodeProduct(barcode);
  if (localResult) return localResult;

  const res = await fetch(`${OFF_API_BASE}/${barcode}.json`, {
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "Lumeon/1.0" },
  });

  if (!res.ok) {
    throw new Error("Erro ao consultar base de dados de alimentos");
  }

  const data = await res.json();

  if (data.status !== 1 || !data.product) {
    throw new Error("Produto não encontrado neste código de barras");
  }

  const product: OFFProduct = data.product;
  const nutriments = product.nutriments;

  if (!nutriments) {
    throw new Error("Produto encontrado mas sem dados nutricionais");
  }

  const hasPerServing =
    product.serving_size &&
    nutriments["energy-kcal_serving"] != null;

  const kcal = hasPerServing
    ? nutriments["energy-kcal_serving"]!
    : nutriments["energy-kcal_100g"] ?? 0;
  const protein = hasPerServing
    ? nutriments.proteins_serving ?? 0
    : nutriments.proteins_100g ?? 0;
  const carbs = hasPerServing
    ? nutriments.carbohydrates_serving ?? 0
    : nutriments.carbohydrates_100g ?? 0;
  const fat = hasPerServing
    ? nutriments.fat_serving ?? 0
    : nutriments.fat_100g ?? 0;

  if (kcal === 0 && protein === 0 && carbs === 0 && fat === 0) {
    throw new Error("Produto encontrado mas sem dados nutricionais");
  }

  const name =
    product.product_name_pt_br ||
    product.product_name_pt ||
    product.product_name ||
    "Produto";
  const brand = product.brands?.split(",")[0]?.trim();
  const displayName = brand ? `${name} (${brand})` : name;
  const portion = hasPerServing ? product.serving_size! : "100g";

  // Quality heuristic based on kcal per 100g
  const kcalPer100 = nutriments["energy-kcal_100g"] ?? kcal;
  let suggestedQuality: "healthy" | "ok" | "heavy" = "ok";
  if (kcalPer100 > 400) suggestedQuality = "heavy";
  else if (kcalPer100 < 200) suggestedQuality = "healthy";

  const raw = {
    items: [
      {
        name: displayName,
        estimatedPortion: portion,
        caloriesKcal: kcal,
        macros: {
          proteinG: protein,
          carbsG: carbs,
          fatG: fat,
        },
      },
    ],
    totals: {
      caloriesKcal: kcal,
      macros: {
        proteinG: protein,
        carbsG: carbs,
        fatG: fat,
      },
    },
    suggestedQuality,
  };

  return normalizeEstimateResult(raw);
}
