export type PlateSize = "small" | "medium" | "large";

export interface MealPhotoEstimateInput {
  imageBase64: string;
  description?: string;
  plateSize: PlateSize;
}

export interface MealPhotoEstimateItem {
  name: string;
  estimatedPortion?: string;
  caloriesKcal?: number;
  macros?: {
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
  };
}

export interface MealPhotoEstimateResult {
  items: MealPhotoEstimateItem[];
  totals: {
    caloriesKcal: number;
    macros: {
      proteinG: number;
      carbsG: number;
      fatG: number;
    };
  };
  suggestedQuality: "healthy" | "ok" | "heavy";
}
