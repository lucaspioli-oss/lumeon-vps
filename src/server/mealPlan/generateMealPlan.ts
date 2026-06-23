import { openai } from "@/lib/openai";
import type OpenAI from "openai";
import { prisma } from "@/lib/db";
import { calculateTDEE, calculateTDEEWithDeadline, validateDeadline } from "@/lib/tdee";
import { localeDirective, type Locale } from "@/lib/locale";
import type {
  MealPlanOnboarding,
  MealPlanJson,
  MealPlanOption,
  ShoppingListItem,
  Gender,
  ActivityLevel,
} from "@/types/meal-plan";



const OBJECTIVE_LABELS: Record<string, string> = {
  emagrecer: "Perder peso de forma saudável",
  manter: "Manter o peso atual",
  ganhar_massa: "Ganhar massa muscular",
  energia: "Aumentar energia e disposição",
  equilibrar: "Equilibrar a alimentação",
};

const GENDER_LABELS: Record<string, string> = {
  male: "Masculino",
  female: "Feminino",
};

const ACTIVITY_LABELS: Record<string, string> = {
  sedentary: "Sedentário",
  light: "Levemente ativo",
  moderate: "Moderadamente ativo",
  active: "Ativo",
  very_active: "Muito ativo",
};

function buildPrompt(input: MealPlanOnboarding): string {
  const lines: string[] = [];

  lines.push(`Objetivo: ${OBJECTIVE_LABELS[input.objective] || input.objective}`);
  lines.push(`Refeições por dia: ${input.mealsPerDay}`);

  if (input.gender) lines.push(`Sexo: ${GENDER_LABELS[input.gender] || input.gender}`);
  if (input.activityLevel) lines.push(`Nível de atividade: ${ACTIVITY_LABELS[input.activityLevel] || input.activityLevel}`);
  if (input.age) lines.push(`Idade: ${input.age} anos`);
  if (input.heightCm) lines.push(`Altura: ${input.heightCm} cm`);
  if (input.weightKg) lines.push(`Peso atual: ${input.weightKg} kg`);
  if (input.goalWeightKg) lines.push(`Peso meta: ${input.goalWeightKg} kg`);

  const gender: Gender = input.gender ?? "male";
  const activityLevel: ActivityLevel = input.activityLevel ?? "moderate";

  // Deadline info
  const hasDeadline = input.deadlineWeeks && input.deadlineWeeks > 0 &&
    input.goalWeightKg && input.weightKg && input.weightKg !== input.goalWeightKg;

  if (hasDeadline) {
    const months = Math.round(input.deadlineWeeks! / 4.33);
    const weightDelta = Math.abs(input.goalWeightKg! - input.weightKg!);
    const ratePerWeek = weightDelta / input.deadlineWeeks!;
    const isLoss = input.objective === "emagrecer";
    lines.push(`Prazo para atingir o objetivo: ${input.deadlineWeeks} semanas (~${months} meses)`);
    lines.push(`Meta: ${isLoss ? "perder" : "ganhar"} ${weightDelta.toFixed(1)} kg a ~${ratePerWeek.toFixed(2)} kg/semana`);

    const validation = validateDeadline(input.weightKg!, input.goalWeightKg!, input.deadlineWeeks!, input.objective);
    if (validation.status === "aggressive") {
      lines.push(`ATENÇÃO: esta é uma meta agressiva. Inclua nas guidelines orientações sobre acompanhamento e cautela.`);
    } else if (validation.status === "unrealistic") {
      lines.push(`ATENÇÃO: esta meta é muito agressiva para o prazo. Adapte o plano de forma realista e inclua avisos claros nas guidelines.`);
    }
  }

  // Calculate TDEE if we have enough data
  if (input.weightKg && input.heightCm && input.age) {
    let tdee;
    if (hasDeadline) {
      tdee = calculateTDEEWithDeadline(
        input.weightKg,
        input.heightCm,
        input.age,
        input.objective,
        input.goalWeightKg!,
        input.deadlineWeeks!,
        gender,
        activityLevel
      );
    } else {
      tdee = calculateTDEE(
        input.weightKg,
        input.heightCm,
        input.age,
        input.objective,
        input.goalWeightKg,
        gender,
        activityLevel
      );
    }
    lines.push("");
    lines.push(`META DIÁRIA CALCULADA (use estes valores para distribuir entre as refeições):`);
    lines.push(`- Calorias: ~${tdee.dailyCalories} kcal/dia`);
    lines.push(`- Proteína: ~${tdee.dailyProteinG}g/dia`);
    lines.push(`- Carboidratos: ~${tdee.dailyCarbsG}g/dia`);
    lines.push(`- Gordura: ~${tdee.dailyFatG}g/dia`);
    lines.push(`Distribua esses macros proporcionalmente entre as ${input.mealsPerDay} refeições.`);
  }

  if (input.dietaryStyle.length > 0) {
    lines.push(`Estilo preferido: ${input.dietaryStyle.join(", ")}`);
  }

  if (input.restrictions.length > 0 && !input.restrictions.includes("nenhuma")) {
    lines.push(`Restrições alimentares: ${input.restrictions.join(", ")}`);
  }

  if (input.favorites && input.favorites.length > 0) {
    lines.push(`Alimentos/refeições favoritas do usuário: ${input.favorites.join(", ")}`);
  }

  if (input.notes) {
    lines.push(`Observações do usuário: ${input.notes}`);
  }

  return lines.join("\n");
}

const SYSTEM_PROMPT = `Você é um assistente de planejamento alimentar. Você NÃO é profissional de saúde e NÃO faz prescrições, diagnósticos ou tratamentos. Você cria sugestões gerais, simples e seguras para organização alimentar do dia a dia.

REGRAS:
- Linguagem simples em pt-BR
- Sem promessas médicas ou de resultados
- Sem termos como "nutricionista", "prescrição", "tratamento", "diagnóstico"
- Refeições práticas e acessíveis
- Respeitar restrições alimentares informadas
- Incluir disclaimer curto e não-médico
- Cada opção DEVE incluir receita com modo de preparo

FORMATO DE RESPOSTA (JSON estrito):
{
  "meta": {
    "objectiveLabel": "string - objetivo em linguagem amigável",
    "mealsPerDay": number,
    "generatedAtISO": "string - ISO date",
    "disclaimer": "string - aviso curto que isso não substitui orientação profissional",
    "dailyCalories": number ou null,
    "dailyProteinG": number ou null,
    "dailyCarbsG": number ou null,
    "dailyFatG": number ou null
  },
  "meals": [
    {
      "type": "breakfast" | "lunch" | "dinner" | "snack",
      "label": "string - nome em pt-BR (ex: Café da Manhã)",
      "options": [
        {
          "title": "string - ex: Opção 1",
          "items": ["string - alimento 1", "string - alimento 2"],
          "itemQuantities": ["string - ex: 200g", "string - ex: 1 un"],
          "portionNotes": "string opcional - observações de porção",
          "estimatedCalories": number,
          "estimatedProteinG": number,
          "estimatedCarbsG": number,
          "estimatedFatG": number,
          "recipe": [
            { "order": 1, "instruction": "string - passo do preparo" }
          ],
          "prepTimeMinutes": number,
          "servings": 1
        }
      ]
    }
  ],
  "shoppingList": [
    {
      "item": "string - nome do item",
      "quantity": number,
      "unit": "string - g, kg, un, ml, L",
      "estimatedCostBRL": number,
      "category": "proteinas" | "frutas" | "verduras" | "graos" | "laticinios" | "temperos" | "outros"
    }
  ],
  "shoppingListTotal": number,
  "guidelines": ["string - dica 1", "string - dica 2"],
  "substitutions": ["string - substituição 1", "string - substituição 2"]
}

REGRAS DO JSON:
- SEMPRE incluir exatamente 4 meals: breakfast, lunch, dinner, snack (nessa ordem)
- Se mealsPerDay=3, o snack deve ter label "Lanche (opcional)"
- Cada meal deve ter exatamente 7 options (Opção 1 até Opção 7), variadas e diferentes entre si
- Cada option DEVE incluir estimatedCalories, estimatedProteinG, estimatedCarbsG, estimatedFatG (valores inteiros ou com 1 decimal)
- Cada option DEVE incluir "itemQuantities" com a quantidade de cada item na mesma ordem do array "items" (ex: "200g", "1 un", "300ml")
- Cada option DEVE incluir "recipe" com 3 a 6 passos de preparo simples e práticos
- Cada option DEVE incluir "prepTimeMinutes" (tempo estimado de preparo em minutos) e "servings": 1
- Se o usuário forneceu meta diária de macros, distribua proporcionalmente entre as refeições
- Os macros de cada opção devem ser realistas para os alimentos listados
- meta.dailyCalories/dailyProteinG/dailyCarbsG/dailyFatG: preencha se o usuário forneceu dados suficientes, senão null
- guidelines: 5 a 10 bullets
- substitutions: 5 a 10 bullets
- shoppingList: 20 a 35 itens como objetos com item, quantity, unit, estimatedCostBRL (custo em R$ para 1 semana), category
- shoppingListTotal: soma de todos os estimatedCostBRL (custo semanal total estimado)
- Categorias válidas para shoppingList: proteinas, frutas, verduras, graos, laticinios, temperos, outros
- Custos em BRL devem ser realistas para o mercado brasileiro
- Responda SOMENTE com o JSON, sem texto antes ou depois`;

function validateMealPlanJson(data: unknown): MealPlanJson {
  if (!data || typeof data !== "object") {
    throw new Error("Response is not an object");
  }

  const plan = data as Record<string, unknown>;

  if (!plan.meta || typeof plan.meta !== "object") throw new Error("Missing meta");
  if (!plan.meals || !Array.isArray(plan.meals)) throw new Error("Missing meals array");
  if (!plan.guidelines || !Array.isArray(plan.guidelines)) throw new Error("Missing guidelines");
  if (!plan.substitutions || !Array.isArray(plan.substitutions)) throw new Error("Missing substitutions");

  const meta = plan.meta as Record<string, unknown>;
  if (!meta.objectiveLabel || !meta.disclaimer) throw new Error("Missing meta fields");

  const requiredTypes = ["breakfast", "lunch", "dinner", "snack"];
  const mealTypes = (plan.meals as Array<Record<string, unknown>>).map((m) => m.type);

  for (const t of requiredTypes) {
    if (!mealTypes.includes(t)) throw new Error(`Missing meal type: ${t}`);
  }

  for (const meal of plan.meals as Array<Record<string, unknown>>) {
    if (!meal.label || !meal.options || !Array.isArray(meal.options)) {
      throw new Error("Invalid meal structure");
    }
    if ((meal.options as unknown[]).length < 5) {
      throw new Error("Each meal needs at least 5 options");
    }
    for (const opt of meal.options as Array<Record<string, unknown>>) {
      if (!opt.title || !opt.items || !Array.isArray(opt.items)) {
        throw new Error("Invalid option structure");
      }
    }
  }

  // Normalize shopping list: support both old string[] and new ShoppingListItem[] formats
  let shoppingList: ShoppingListItem[] = [];
  if (Array.isArray(plan.shoppingList)) {
    const first = (plan.shoppingList as unknown[])[0];
    if (first && typeof first === "object" && "item" in (first as Record<string, unknown>)) {
      // New format: array of objects
      shoppingList = (plan.shoppingList as Array<Record<string, unknown>>).map((s) => ({
        item: String(s.item),
        quantity: Number(s.quantity) || 1,
        unit: String(s.unit || "un"),
        estimatedCostBRL: Number(s.estimatedCostBRL) || 0,
        category: (["proteinas", "frutas", "verduras", "graos", "laticinios", "temperos", "outros"].includes(String(s.category))
          ? String(s.category)
          : "outros") as ShoppingListItem["category"],
      }));
    } else {
      // Old format: array of strings — convert to objects
      shoppingList = (plan.shoppingList as string[]).map((s) => ({
        item: String(s),
        quantity: 1,
        unit: "un",
        estimatedCostBRL: 0,
        category: "outros" as const,
      }));
    }
  }

  const shoppingListTotal = typeof plan.shoppingListTotal === "number"
    ? Math.round(plan.shoppingListTotal * 100) / 100
    : shoppingList.reduce((sum, s) => sum + s.estimatedCostBRL, 0);

  return {
    meta: {
      objectiveLabel: String(meta.objectiveLabel),
      mealsPerDay: Number(meta.mealsPerDay) || 4,
      generatedAtISO: String(meta.generatedAtISO || new Date().toISOString()),
      disclaimer: String(meta.disclaimer),
      dailyCalories: meta.dailyCalories != null ? Math.round(Number(meta.dailyCalories)) : undefined,
      dailyProteinG: meta.dailyProteinG != null ? Math.round(Number(meta.dailyProteinG)) : undefined,
      dailyCarbsG: meta.dailyCarbsG != null ? Math.round(Number(meta.dailyCarbsG)) : undefined,
      dailyFatG: meta.dailyFatG != null ? Math.round(Number(meta.dailyFatG)) : undefined,
    },
    meals: (plan.meals as Array<Record<string, unknown>>).map((m) => ({
      type: String(m.type) as MealPlanJson["meals"][0]["type"],
      label: String(m.label),
      options: (m.options as Array<Record<string, unknown>>).map((o) => {
        const option: MealPlanOption = {
          title: String(o.title),
          items: (o.items as string[]).map(String),
          portionNotes: o.portionNotes ? String(o.portionNotes) : undefined,
          estimatedCalories: o.estimatedCalories != null ? Math.round(Number(o.estimatedCalories)) : undefined,
          estimatedProteinG: o.estimatedProteinG != null ? Math.round(Number(o.estimatedProteinG) * 10) / 10 : undefined,
          estimatedCarbsG: o.estimatedCarbsG != null ? Math.round(Number(o.estimatedCarbsG) * 10) / 10 : undefined,
          estimatedFatG: o.estimatedFatG != null ? Math.round(Number(o.estimatedFatG) * 10) / 10 : undefined,
        };
        // itemQuantities (parallel to items)
        if (Array.isArray(o.itemQuantities)) {
          option.itemQuantities = (o.itemQuantities as string[]).map(String);
        }
        // Recipe steps
        if (Array.isArray(o.recipe)) {
          option.recipe = (o.recipe as Array<Record<string, unknown>>).map((r, idx) => ({
            order: Number(r.order) || idx + 1,
            instruction: String(r.instruction),
          }));
        }
        // Prep time & servings
        if (o.prepTimeMinutes != null) {
          option.prepTimeMinutes = Math.round(Number(o.prepTimeMinutes));
        }
        if (o.servings != null) {
          option.servings = Math.round(Number(o.servings)) || 1;
        }
        return option;
      }),
    })),
    shoppingList,
    shoppingListTotal,
    guidelines: (plan.guidelines as string[]).map(String),
    substitutions: (plan.substitutions as string[]).map(String),
  };
}

export interface AiTokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export async function generateMealPlanFromOnboarding(
  input: MealPlanOnboarding,
  locale: Locale = "pt"
): Promise<{ plan: MealPlanJson; usage: AiTokenUsage }> {
  const userPrompt = buildPrompt(input);

  let attempts = 0;
  const maxAttempts = 2;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
        { role: "system", content: SYSTEM_PROMPT + localeDirective(locale) },
        {
          role: "user",
          content:
            attempts === 1
              ? `Com base nestas preferências, gere um plano alimentar completo com 7 opções variadas por refeição e macros estimados por opção:\n\n${userPrompt}`
              : `A resposta anterior não foi um JSON válido. Por favor, retorne SOMENTE um JSON válido e estrito seguindo exatamente o schema descrito, com 7 opções por refeição e macros. Dados:\n\n${userPrompt}`,
        },
      ];

      const completion = await openai.chat.completions.create({
        model: "gpt-4.1-nano",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.7,
        max_tokens: 16000,
      });

      totalInputTokens += completion.usage?.prompt_tokens ?? 0;
      totalOutputTokens += completion.usage?.completion_tokens ?? 0;

      const raw = completion.choices[0]?.message?.content;
      if (!raw) throw new Error("Empty OpenAI response");

      const parsed = JSON.parse(raw);
      const validated = validateMealPlanJson(parsed);
      return { plan: validated, usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens } };
    } catch (error) {
      console.error(`[MealPlan] Attempt ${attempts} failed:`, error instanceof Error ? error.message : "unknown");
      if (attempts >= maxAttempts) {
        throw new Error("Não foi possível gerar o plano alimentar. Tente novamente.");
      }
    }
  }

  throw new Error("Não foi possível gerar o plano alimentar.");
}

// ─── Fine-tune Adjustment ───

const ADJUST_SYSTEM_PROMPT = `Você é um assistente de planejamento alimentar. Você recebeu um plano alimentar existente e o usuário quer fazer ajustes pontuais.

REGRAS:
- Mantenha a MESMA ESTRUTURA JSON exata do plano original
- Modifique APENAS o que o usuário pediu
- Mantenha todas as 4 meals com 7 options cada, guidelines, substitutions e shoppingList
- Se o usuário pedir para remover um alimento, remova de todas as options onde aparece e substitua por alternativas
- Se o usuário pedir para adicionar algo, distribua de forma lógica nas options relevantes
- Recalcule os macros estimados das opções modificadas
- Atualize a shoppingList de acordo com as mudanças
- Mantenha itemQuantities, recipe, prepTimeMinutes e servings em cada option
- Mantenha shoppingList como array de objetos com item, quantity, unit, estimatedCostBRL, category
- Atualize shoppingListTotal com a soma dos custos
- Linguagem simples em pt-BR
- Sem termos médicos
- Responda SOMENTE com o JSON modificado completo, sem texto antes ou depois`;

export async function fineTuneMealPlan(
  existingPlan: MealPlanJson,
  adjustmentText: string,
  locale: Locale = "pt"
): Promise<{ plan: MealPlanJson; usage: AiTokenUsage }> {
  let attempts = 0;
  const maxAttempts = 2;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
        { role: "system", content: ADJUST_SYSTEM_PROMPT + localeDirective(locale) },
        {
          role: "user",
          content: attempts === 1
            ? `Plano atual:\n${JSON.stringify(existingPlan, null, 2)}\n\nAjuste solicitado: ${adjustmentText}`
            : `A resposta anterior não foi um JSON válido. Retorne SOMENTE o JSON modificado completo. Plano:\n${JSON.stringify(existingPlan)}\n\nAjuste: ${adjustmentText}`,
        },
      ];

      const completion = await openai.chat.completions.create({
        model: "gpt-4.1-nano",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.5,
        max_tokens: 16000,
      });

      totalInputTokens += completion.usage?.prompt_tokens ?? 0;
      totalOutputTokens += completion.usage?.completion_tokens ?? 0;

      const raw = completion.choices[0]?.message?.content;
      if (!raw) throw new Error("Empty OpenAI response");

      const parsed = JSON.parse(raw);
      const validated = validateMealPlanJson(parsed);
      return { plan: validated, usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens } };
    } catch (error) {
      console.error(`[MealPlan Adjust] Attempt ${attempts} failed:`, error instanceof Error ? error.message : "unknown");
      if (attempts >= maxAttempts) {
        throw new Error("Não foi possível ajustar o plano. Tente novamente.");
      }
    }
  }

  throw new Error("Não foi possível ajustar o plano.");
}

// ─── Database Operations ───

export async function upsertMealPlan(
  userId: string,
  onboarding: MealPlanOnboarding,
  planJson: MealPlanJson
): Promise<void> {
  // Calculate TDEE if possible
  let dailyCalories: number | null = null;
  let dailyProteinG: number | null = null;
  let dailyCarbsG: number | null = null;
  let dailyFatG: number | null = null;

  const gender: Gender = onboarding.gender ?? "male";
  const activityLevel: ActivityLevel = onboarding.activityLevel ?? "moderate";

  if (onboarding.weightKg && onboarding.heightCm && onboarding.age) {
    const hasDeadline = onboarding.deadlineWeeks && onboarding.deadlineWeeks > 0 &&
      onboarding.goalWeightKg && onboarding.weightKg !== onboarding.goalWeightKg;

    const tdee = hasDeadline
      ? calculateTDEEWithDeadline(
          onboarding.weightKg,
          onboarding.heightCm,
          onboarding.age,
          onboarding.objective,
          onboarding.goalWeightKg!,
          onboarding.deadlineWeeks!,
          gender,
          activityLevel
        )
      : calculateTDEE(
          onboarding.weightKg,
          onboarding.heightCm,
          onboarding.age,
          onboarding.objective,
          onboarding.goalWeightKg,
          gender,
          activityLevel
        );
    dailyCalories = tdee.dailyCalories;
    dailyProteinG = tdee.dailyProteinG;
    dailyCarbsG = tdee.dailyCarbsG;
    dailyFatG = tdee.dailyFatG;
  }

  const data = {
    objective: onboarding.objective,
    mealsPerDay: onboarding.mealsPerDay,
    gender: onboarding.gender ?? null,
    activityLevel: onboarding.activityLevel ?? null,
    heightCm: onboarding.heightCm ?? null,
    weightKg: onboarding.weightKg ?? null,
    age: onboarding.age ?? null,
    goalWeightKg: onboarding.goalWeightKg ?? null,
    deadlineWeeks: onboarding.deadlineWeeks ?? null,
    dailyCalories,
    dailyProteinG,
    dailyCarbsG,
    dailyFatG,
    dietaryStyle: JSON.stringify(onboarding.dietaryStyle),
    restrictions: JSON.stringify(onboarding.restrictions),
    notes: onboarding.notes ?? null,
    locale: onboarding.locale ?? "pt-BR",
    planJson: planJson as unknown as Record<string, unknown>,
  };

  await prisma.mealPlan.upsert({
    where: { userId },
    create: {
      userId,
      ...data,
      generationCount: 1,
      adjustmentCount: 0,
    },
    update: {
      ...data,
      generationCount: { increment: 1 },
    },
  });
}

export async function updateMealPlanJson(
  userId: string,
  planJson: MealPlanJson
): Promise<void> {
  await prisma.mealPlan.update({
    where: { userId },
    data: {
      planJson: planJson as unknown as Record<string, unknown>,
      adjustmentCount: { increment: 1 },
    },
  });
}

// ─── Swap Single Option ───

const SWAP_SYSTEM_PROMPT = `Você é um assistente de planejamento alimentar. Gere UMA opção de refeição alternativa.

REGRAS:
- Linguagem simples em pt-BR
- A nova opção deve ser DIFERENTE das opções existentes listadas
- Mantenha macros compatíveis com o tipo de refeição
- Inclua receita com modo de preparo
- Respeite as restrições alimentares informadas

FORMATO DE RESPOSTA (JSON estrito):
{
  "option": {
    "title": "string",
    "items": ["string"],
    "itemQuantities": ["string"],
    "portionNotes": "string opcional",
    "estimatedCalories": number,
    "estimatedProteinG": number,
    "estimatedCarbsG": number,
    "estimatedFatG": number,
    "recipe": [{ "order": number, "instruction": "string" }],
    "prepTimeMinutes": number,
    "servings": 1
  },
  "addToShoppingList": [
    { "item": "string", "quantity": number, "unit": "string", "estimatedCostBRL": number, "category": "string" }
  ],
  "removeFromShoppingList": ["string - nome do item a remover"]
}

Responda SOMENTE com o JSON.`;

export interface SwapResult {
  option: MealPlanOption;
  addToShoppingList: ShoppingListItem[];
  removeFromShoppingList: string[];
  usage: AiTokenUsage;
}

export async function swapMealOption(
  existingPlan: MealPlanJson,
  mealType: string,
  optionIndex: number,
  restrictions: string[],
  reason?: string,
  locale: Locale = "pt"
): Promise<SwapResult> {
  const meal = existingPlan.meals.find((m) => m.type === mealType);
  if (!meal) throw new Error(`Tipo de refeição não encontrado: ${mealType}`);
  if (optionIndex < 0 || optionIndex >= meal.options.length) {
    throw new Error("Índice de opção inválido");
  }

  const existingTitles = meal.options.map((o) => o.title).join(", ");
  const currentOption = meal.options[optionIndex];
  const targetCalories = currentOption.estimatedCalories ?? "não especificado";

  let userContent = `Tipo de refeição: ${meal.label} (${mealType})
Opção atual a substituir: ${currentOption.title} - ${currentOption.items.join(", ")}
Calorias alvo: ~${targetCalories} kcal
Opções existentes (gere algo DIFERENTE): ${existingTitles}`;

  if (restrictions.length > 0 && !restrictions.includes("nenhuma")) {
    userContent += `\nRestrições: ${restrictions.join(", ")}`;
  }
  if (reason) {
    userContent += `\nMotivo da troca: ${reason}`;
  }

  const completion = await openai.chat.completions.create({
    model: "gpt-4.1-nano",
    messages: [
      { role: "system", content: SWAP_SYSTEM_PROMPT + localeDirective(locale) },
      { role: "user", content: userContent },
    ],
    response_format: { type: "json_object" },
    temperature: 0.8,
    max_tokens: 3000,
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) throw new Error("Empty OpenAI response");

  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const o = parsed.option as Record<string, unknown>;
  if (!o || !o.title || !o.items) throw new Error("Invalid swap response");

  const option: MealPlanOption = {
    title: String(o.title),
    items: (o.items as string[]).map(String),
    itemQuantities: Array.isArray(o.itemQuantities) ? (o.itemQuantities as string[]).map(String) : undefined,
    portionNotes: o.portionNotes ? String(o.portionNotes) : undefined,
    estimatedCalories: o.estimatedCalories != null ? Math.round(Number(o.estimatedCalories)) : undefined,
    estimatedProteinG: o.estimatedProteinG != null ? Math.round(Number(o.estimatedProteinG) * 10) / 10 : undefined,
    estimatedCarbsG: o.estimatedCarbsG != null ? Math.round(Number(o.estimatedCarbsG) * 10) / 10 : undefined,
    estimatedFatG: o.estimatedFatG != null ? Math.round(Number(o.estimatedFatG) * 10) / 10 : undefined,
    recipe: Array.isArray(o.recipe)
      ? (o.recipe as Array<Record<string, unknown>>).map((r, idx) => ({
          order: Number(r.order) || idx + 1,
          instruction: String(r.instruction),
        }))
      : undefined,
    prepTimeMinutes: o.prepTimeMinutes != null ? Math.round(Number(o.prepTimeMinutes)) : undefined,
    servings: o.servings != null ? Math.round(Number(o.servings)) || 1 : 1,
  };

  const addToShoppingList: ShoppingListItem[] = Array.isArray(parsed.addToShoppingList)
    ? (parsed.addToShoppingList as Array<Record<string, unknown>>).map((s) => ({
        item: String(s.item),
        quantity: Number(s.quantity) || 1,
        unit: String(s.unit || "un"),
        estimatedCostBRL: Number(s.estimatedCostBRL) || 0,
        category: (["proteinas", "frutas", "verduras", "graos", "laticinios", "temperos", "outros"].includes(String(s.category))
          ? String(s.category)
          : "outros") as ShoppingListItem["category"],
      }))
    : [];

  const removeFromShoppingList: string[] = Array.isArray(parsed.removeFromShoppingList)
    ? (parsed.removeFromShoppingList as string[]).map(String)
    : [];

  return {
    option,
    addToShoppingList,
    removeFromShoppingList,
    usage: {
      inputTokens: completion.usage?.prompt_tokens ?? 0,
      outputTokens: completion.usage?.completion_tokens ?? 0,
    },
  };
}
