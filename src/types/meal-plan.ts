// ==================== PLANEJAMENTO ALIMENTAR INTELIGENTE ====================

export type MealPlanObjective =
  | "emagrecer"
  | "manter"
  | "ganhar_massa"
  | "energia"
  | "equilibrar";

export type MealPlanMealsPerDay = 3 | 4 | 5;

export type DietaryStyleOption =
  | "simples"
  | "rapida"
  | "barata"
  | "variada";

export type RestrictionOption =
  | "nenhuma"
  | "vegetariano"
  | "vegano"
  | "lactose"
  | "gluten"
  | "outra";

export interface MealPlanOnboarding {
  objective: MealPlanObjective;
  mealsPerDay: MealPlanMealsPerDay;
  heightCm?: number;
  weightKg?: number;
  age?: number;
  goalWeightKg?: number;
  deadlineWeeks?: number;
  dietaryStyle: DietaryStyleOption[];
  restrictions: RestrictionOption[];
  notes?: string;
  locale?: "pt-BR";
}

export interface MealPlanOption {
  title: string;
  items: string[];
  portionNotes?: string;
  estimatedCalories?: number;
  estimatedProteinG?: number;
  estimatedCarbsG?: number;
  estimatedFatG?: number;
}

export interface MealPlanMeal {
  type: "breakfast" | "lunch" | "dinner" | "snack";
  label: string;
  options: MealPlanOption[];
}

export interface MealPlanMeta {
  objectiveLabel: string;
  mealsPerDay: number;
  generatedAtISO: string;
  disclaimer: string;
  dailyCalories?: number;
  dailyProteinG?: number;
  dailyCarbsG?: number;
  dailyFatG?: number;
}

export interface MealPlanJson {
  meta: MealPlanMeta;
  meals: MealPlanMeal[];
  shoppingList: string[];
  guidelines: string[];
  substitutions: string[];
}

export interface MealPlanData {
  hasPlan: boolean;
  plan: MealPlanJson | null;
  onboarding: MealPlanOnboarding | null;
  generationCount?: number;
  adjustmentCount?: number;
  maxGenerations?: number;
  maxAdjustments?: number;
  dailyCalories?: number;
  dailyProteinG?: number;
  dailyCarbsG?: number;
  dailyFatG?: number;
}
