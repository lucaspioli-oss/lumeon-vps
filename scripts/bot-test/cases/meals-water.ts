import type { TestCase } from "../types";

export const mealsWaterCases: TestCase[] = [
  // ─── Refeições (10) ───
  { id: "meal-01", category: "meal", input: "almocei arroz feijão e bife", expected: [{ type: "meal", must: { mealType: "lunch" } }] },
  { id: "meal-02", category: "meal", input: "café da manhã: pão e café", expected: [{ type: "meal", must: { mealType: "breakfast" } }] },
  { id: "meal-03", category: "meal", input: "jantar foi salada", expected: [{ type: "meal", must: { mealType: "dinner" } }] },
  { id: "meal-04", category: "meal", input: "lanchei biscoito", expected: [{ type: "meal", must: { mealType: "snack" } }] },
  { id: "meal-05", category: "meal", input: "registra meu almoço: macarrão", expected: [{ type: "meal", must: { mealType: "lunch" } }] },
  { id: "meal-06", category: "meal", input: "edita meu almoço pra arroz e feijão", expected: [{ type: "edit_meal", must: { mealType: "lunch" } }] },
  { id: "meal-07", category: "meal", input: "muda o jantar pra saudável", expected: [{ type: "edit_meal", must: { mealType: "dinner", quality: "healthy" } }] },
  { id: "meal-08", category: "meal", input: "exclui o almoço de hoje", expected: [{ type: "delete_meal", must: { mealType: "lunch" } }] },
  { id: "meal-09", category: "meal", input: "tomei café com ovos", expected: [{ type: "meal", must: { mealType: "breakfast" } }] },
  { id: "meal-10", category: "meal", input: "comi pizza no jantar", expected: [{ type: "meal", must: { mealType: "dinner" } }] },

  // ─── Água (10) ───
  { id: "water-01", category: "water", input: "tomei um copo de água", expected: [{ type: "water", must: { milliliters: 250 } }] },
  { id: "water-02", category: "water", input: "bebi 500ml de água", expected: [{ type: "water", must: { milliliters: 500 } }] },
  { id: "water-03", category: "water", input: "tomei 2 copos de água", expected: [{ type: "water", must: { milliliters: 500 } }] },
  { id: "water-04", category: "water", input: "tomei uma garrafa", expected: [{ type: "water", must: { milliliters: 500 } }] },
  { id: "water-05", category: "water", input: "tomei 1 litro", expected: [{ type: "water", must: { milliliters: 1000 } }] },
  { id: "water-06", category: "water", input: "bebi água", expected: [{ type: "water", must: { milliliters: 250 } }] },
  { id: "water-07", category: "water", input: "tira um copo de água", expected: [{ type: "undo_water" }] },
  { id: "water-08", category: "water", input: "remove 500ml", expected: [{ type: "undo_water", must: { milliliters: 500 } }] },
  { id: "water-09", category: "water", input: "quanto bebi de água?", expected: [{ type: "list_today", must: { filter: "water" } }] },
  { id: "water-10", category: "water", input: "consumo de água hoje", expected: [{ type: "list_today", must: { filter: "water" } }] },
];
