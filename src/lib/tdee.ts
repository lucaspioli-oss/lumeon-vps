import type { MealPlanObjective, Gender, ActivityLevel } from "@/types/meal-plan";

export interface TDEEResult {
  dailyCalories: number;
  dailyProteinG: number;
  dailyCarbsG: number;
  dailyFatG: number;
}

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/**
 * Calcula TDEE e distribuicao de macros usando Mifflin-St Jeor.
 * Suporta genero (male/female) e nível de atividade.
 */
export function calculateTDEE(
  weightKg: number,
  heightCm: number,
  age: number,
  objective: MealPlanObjective,
  goalWeightKg?: number,
  gender: Gender = "male",
  activityLevel: ActivityLevel = "moderate"
): TDEEResult {
  // Mifflin-St Jeor: male +5, female -161
  const genderOffset = gender === "female" ? -161 : 5;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + genderOffset;

  const multiplier = ACTIVITY_MULTIPLIERS[activityLevel] ?? 1.55;
  let tdee = Math.round(bmr * multiplier);

  // Adjust based on objective
  switch (objective) {
    case "emagrecer":
      tdee -= 500; // caloric deficit
      break;
    case "ganhar_massa":
      tdee += 300; // caloric surplus
      break;
    // manter, energia, equilibrar: no adjustment
  }

  // Ensure minimum
  tdee = Math.max(tdee, 1200);

  // Macro distribution based on objective
  let protPct: number, carbPct: number, fatPct: number;

  switch (objective) {
    case "emagrecer":
      protPct = 0.40; carbPct = 0.30; fatPct = 0.30;
      break;
    case "ganhar_massa":
      protPct = 0.30; carbPct = 0.45; fatPct = 0.25;
      break;
    default: // manter, energia, equilibrar
      protPct = 0.30; carbPct = 0.40; fatPct = 0.30;
  }

  // Calories per gram: protein=4, carbs=4, fat=9
  const dailyProteinG = Math.round((tdee * protPct) / 4);
  const dailyCarbsG = Math.round((tdee * carbPct) / 4);
  const dailyFatG = Math.round((tdee * fatPct) / 9);

  return {
    dailyCalories: tdee,
    dailyProteinG,
    dailyCarbsG,
    dailyFatG,
  };
}

/**
 * Calcula TDEE com ajuste baseado no prazo (deadline).
 * Usa o deficit/superávit exato necessário para atingir a meta no prazo.
 */
export function calculateTDEEWithDeadline(
  weightKg: number,
  heightCm: number,
  age: number,
  objective: MealPlanObjective,
  goalWeightKg: number,
  deadlineWeeks: number,
  gender: Gender = "male",
  activityLevel: ActivityLevel = "moderate"
): TDEEResult {
  // BMR + TDEE base (sem ajuste de objetivo)
  const genderOffset = gender === "female" ? -161 : 5;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + genderOffset;
  const multiplier = ACTIVITY_MULTIPLIERS[activityLevel] ?? 1.55;
  let tdee = Math.round(bmr * multiplier);

  // Calcula ajuste baseado no prazo: 1kg gordura ≈ 7700 kcal
  const weightDelta = goalWeightKg - weightKg; // negativo = perda
  const totalKcalChange = weightDelta * 7700;
  let dailyAdjustment = Math.round(totalKcalChange / (deadlineWeeks * 7));

  // Limites de segurança
  dailyAdjustment = Math.max(dailyAdjustment, -1000); // max deficit
  dailyAdjustment = Math.min(dailyAdjustment, 500);    // max surplus

  tdee += dailyAdjustment;
  tdee = Math.max(tdee, 1200); // piso mínimo

  // Macros — mesma distribuição do calculateTDEE
  let protPct: number, carbPct: number, fatPct: number;
  switch (objective) {
    case "emagrecer":
      protPct = 0.40; carbPct = 0.30; fatPct = 0.30;
      break;
    case "ganhar_massa":
      protPct = 0.30; carbPct = 0.45; fatPct = 0.25;
      break;
    default:
      protPct = 0.30; carbPct = 0.40; fatPct = 0.30;
  }

  return {
    dailyCalories: tdee,
    dailyProteinG: Math.round((tdee * protPct) / 4),
    dailyCarbsG: Math.round((tdee * carbPct) / 4),
    dailyFatG: Math.round((tdee * fatPct) / 9),
  };
}

export interface DeadlineValidation {
  status: "healthy" | "aggressive" | "unrealistic";
  ratePerWeek: number;
  message: string;
  suggestedWeeks: number;
}

/**
 * Valida se o prazo para atingir a meta de peso é saudável.
 */
export function validateDeadline(
  weightKg: number,
  goalWeightKg: number,
  deadlineWeeks: number,
  objective: MealPlanObjective
): DeadlineValidation {
  const weightDelta = Math.abs(goalWeightKg - weightKg);
  const ratePerWeek = weightDelta / deadlineWeeks;
  const isLoss = objective === "emagrecer";

  // Limites (kg/semana)
  const healthyMax = isLoss ? 1.0 : 0.5;
  const aggressiveMax = isLoss ? 1.5 : 1.0;
  const safeRate = isLoss ? 0.75 : 0.35;
  const suggestedWeeks = Math.ceil(weightDelta / safeRate);

  if (ratePerWeek <= healthyMax) {
    return {
      status: "healthy",
      ratePerWeek: Math.round(ratePerWeek * 100) / 100,
      message: `Meta saudável! ~${ratePerWeek.toFixed(1)} kg/semana`,
      suggestedWeeks: deadlineWeeks,
    };
  }

  if (ratePerWeek <= aggressiveMax) {
    return {
      status: "aggressive",
      ratePerWeek: Math.round(ratePerWeek * 100) / 100,
      message: `Meta agressiva (${ratePerWeek.toFixed(1)} kg/sem). Recomendado: ${suggestedWeeks} semanas`,
      suggestedWeeks,
    };
  }

  return {
    status: "unrealistic",
    ratePerWeek: Math.round(ratePerWeek * 100) / 100,
    message: `Meta irreal (${ratePerWeek.toFixed(1)} kg/sem). Não é saudável. Recomendado: ${suggestedWeeks} semanas`,
    suggestedWeeks,
  };
}
