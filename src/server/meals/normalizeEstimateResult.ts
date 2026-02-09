import type {
  MealPhotoEstimateResult,
  MealPhotoEstimateItem,
} from "@/types/meal-estimate";

export function normalizeEstimateResult(raw: unknown): MealPhotoEstimateResult {
  if (!raw || typeof raw !== "object") {
    throw new Error("Response is not an object");
  }

  const data = raw as Record<string, unknown>;

  if (!data.items || !Array.isArray(data.items)) {
    throw new Error("Missing items array");
  }
  if (!data.totals || typeof data.totals !== "object") {
    throw new Error("Missing totals");
  }

  const items: MealPhotoEstimateItem[] = (data.items as Array<Record<string, unknown>>).map((item) => {
    const macros = item.macros as Record<string, unknown> | undefined;
    return {
      name: String(item.name || "Alimento"),
      estimatedPortion: item.estimatedPortion ? String(item.estimatedPortion) : undefined,
      caloriesKcal: Math.round(Math.max(0, Number(item.caloriesKcal) || 0)),
      macros: macros
        ? {
            proteinG: Math.round(Math.max(0, Number(macros.proteinG) || 0) * 10) / 10,
            carbsG: Math.round(Math.max(0, Number(macros.carbsG) || 0) * 10) / 10,
            fatG: Math.round(Math.max(0, Number(macros.fatG) || 0) * 10) / 10,
          }
        : undefined,
    };
  });

  const totals = data.totals as Record<string, unknown>;
  const totalMacros = totals.macros as Record<string, unknown> | undefined;

  const validQualities = ["healthy", "ok", "heavy"];
  const suggestedQuality = validQualities.includes(String(data.suggestedQuality))
    ? (String(data.suggestedQuality) as "healthy" | "ok" | "heavy")
    : "ok";

  return {
    items,
    totals: {
      caloriesKcal: Math.round(Math.max(0, Number(totals.caloriesKcal) || 0)),
      macros: {
        proteinG: Math.round(Math.max(0, Number(totalMacros?.proteinG) || 0) * 10) / 10,
        carbsG: Math.round(Math.max(0, Number(totalMacros?.carbsG) || 0) * 10) / 10,
        fatG: Math.round(Math.max(0, Number(totalMacros?.fatG) || 0) * 10) / 10,
      },
    },
    suggestedQuality,
  };
}
