// ==================== PLANEJAMENTO ALIMENTAR INTELIGENTE ====================

export type MealPlanObjective =
  | "emagrecer"
  | "manter"
  | "ganhar_massa"
  | "energia"
  | "equilibrar";

export type MealPlanMealsPerDay = 3 | 4 | 5;

export type Gender = "male" | "female";

export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";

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

export type ShoppingCategory =
  | "proteinas"
  | "frutas"
  | "verduras"
  | "graos"
  | "laticinios"
  | "temperos"
  | "outros";

export interface ShoppingListItem {
  item: string;
  quantity: number;
  unit: string;               // "g", "kg", "un", "ml", "L"
  estimatedCostBRL: number;   // custo estimado para 1 semana
  category: ShoppingCategory;
}

export interface RecipeStep {
  order: number;
  instruction: string;
}

export interface MealPlanOnboarding {
  objective: MealPlanObjective;
  mealsPerDay: MealPlanMealsPerDay;
  gender?: Gender;
  activityLevel?: ActivityLevel;
  heightCm?: number;
  weightKg?: number;
  age?: number;
  goalWeightKg?: number;
  deadlineWeeks?: number;
  dietaryStyle: DietaryStyleOption[];
  restrictions: RestrictionOption[];
  notes?: string;
  favorites?: string[];
  locale?: "pt-BR";
}

export interface MealPlanOption {
  title: string;
  items: string[];
  itemQuantities?: string[];     // paralelo a items: "200g", "1 un", etc.
  portionNotes?: string;
  estimatedCalories?: number;
  estimatedProteinG?: number;
  estimatedCarbsG?: number;
  estimatedFatG?: number;
  recipe?: RecipeStep[];
  prepTimeMinutes?: number;
  servings?: number;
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
  shoppingList: ShoppingListItem[];
  shoppingListTotal: number;
  guidelines: string[];
  substitutions: string[];
}

export interface MealPlanData {
  hasPlan: boolean;
  plan: MealPlanJson | null;
  onboarding: MealPlanOnboarding | null;
  monthlyUsed?: number;
  monthlyLimit?: number;
  monthlyRemaining?: number;
  swapUsed?: number;
  swapLimit?: number;
  swapRemaining?: number;
  dailyCalories?: number;
  dailyProteinG?: number;
  dailyCarbsG?: number;
  dailyFatG?: number;
  usageByOption?: Record<string, number>;
}
