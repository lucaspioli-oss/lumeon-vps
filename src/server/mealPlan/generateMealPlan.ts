import OpenAI from "openai";
import { prisma } from "@/lib/db";
import { calculateTDEE, calculateTDEEWithDeadline, validateDeadline } from "@/lib/tdee";
import type {
  MealPlanOnboarding,
  MealPlanJson,
} from "@/types/meal-plan";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const OBJECTIVE_LABELS: Record<string, string> = {
  emagrecer: "Perder peso de forma saudável",
  manter: "Manter o peso atual",
  ganhar_massa: "Ganhar massa muscular",
  energia: "Aumentar energia e disposição",
  equilibrar: "Equilibrar a alimentação",
};

function buildPrompt(input: MealPlanOnboarding): string {
  const lines: string[] = [];

  lines.push(`Objetivo: ${OBJECTIVE_LABELS[input.objective] || input.objective}`);
  lines.push(`Refeições por dia: ${input.mealsPerDay}`);

  if (input.age) lines.push(`Idade: ${input.age} anos`);
  if (input.heightCm) lines.push(`Altura: ${input.heightCm} cm`);
  if (input.weightKg) lines.push(`Peso atual: ${input.weightKg} kg`);
  if (input.goalWeightKg) lines.push(`Peso meta: ${input.goalWeightKg} kg`);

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
        input.deadlineWeeks!
      );
    } else {
      tdee = calculateTDEE(
        input.weightKg,
        input.heightCm,
        input.age,
        input.objective,
        input.goalWeightKg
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
          "portionNotes": "string opcional - observações de porção",
          "estimatedCalories": number,
          "estimatedProteinG": number,
          "estimatedCarbsG": number,
          "estimatedFatG": number
        }
      ]
    }
  ],
  "shoppingList": ["string - item 1", "string - item 2"],
  "guidelines": ["string - dica 1", "string - dica 2"],
  "substitutions": ["string - substituição 1", "string - substituição 2"]
}

REGRAS DO JSON:
- SEMPRE incluir exatamente 4 meals: breakfast, lunch, dinner, snack (nessa ordem)
- Se mealsPerDay=3, o snack deve ter label "Lanche (opcional)"
- Cada meal deve ter exatamente 7 options (Opção 1 até Opção 7), variadas e diferentes entre si
- Cada option DEVE incluir estimatedCalories, estimatedProteinG, estimatedCarbsG, estimatedFatG (valores inteiros ou com 1 decimal)
- Se o usuário forneceu meta diária de macros, distribua proporcionalmente entre as refeições
- Os macros de cada opção devem ser realistas para os alimentos listados
- meta.dailyCalories/dailyProteinG/dailyCarbsG/dailyFatG: preencha se o usuário forneceu dados suficientes, senão null
- guidelines: 5 a 10 bullets
- substitutions: 5 a 10 bullets
- shoppingList: 20 a 30 itens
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
      options: (m.options as Array<Record<string, unknown>>).map((o) => ({
        title: String(o.title),
        items: (o.items as string[]).map(String),
        portionNotes: o.portionNotes ? String(o.portionNotes) : undefined,
        estimatedCalories: o.estimatedCalories != null ? Math.round(Number(o.estimatedCalories)) : undefined,
        estimatedProteinG: o.estimatedProteinG != null ? Math.round(Number(o.estimatedProteinG) * 10) / 10 : undefined,
        estimatedCarbsG: o.estimatedCarbsG != null ? Math.round(Number(o.estimatedCarbsG) * 10) / 10 : undefined,
        estimatedFatG: o.estimatedFatG != null ? Math.round(Number(o.estimatedFatG) * 10) / 10 : undefined,
      })),
    })),
    shoppingList: Array.isArray(plan.shoppingList)
      ? (plan.shoppingList as string[]).map(String)
      : [],
    guidelines: (plan.guidelines as string[]).map(String),
    substitutions: (plan.substitutions as string[]).map(String),
  };
}

export interface AiTokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export async function generateMealPlanFromOnboarding(
  input: MealPlanOnboarding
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
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content:
            attempts === 1
              ? `Com base nestas preferências, gere um plano alimentar completo com 7 opções variadas por refeição e macros estimados por opção:\n\n${userPrompt}`
              : `A resposta anterior não foi um JSON válido. Por favor, retorne SOMENTE um JSON válido e estrito seguindo exatamente o schema descrito, com 7 opções por refeição e macros. Dados:\n\n${userPrompt}`,
        },
      ];

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.7,
        max_tokens: 10000,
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
- Linguagem simples em pt-BR
- Sem termos médicos
- Responda SOMENTE com o JSON modificado completo, sem texto antes ou depois`;

export async function fineTuneMealPlan(
  existingPlan: MealPlanJson,
  adjustmentText: string
): Promise<{ plan: MealPlanJson; usage: AiTokenUsage }> {
  let attempts = 0;
  const maxAttempts = 2;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
        { role: "system", content: ADJUST_SYSTEM_PROMPT },
        {
          role: "user",
          content: attempts === 1
            ? `Plano atual:\n${JSON.stringify(existingPlan, null, 2)}\n\nAjuste solicitado: ${adjustmentText}`
            : `A resposta anterior não foi um JSON válido. Retorne SOMENTE o JSON modificado completo. Plano:\n${JSON.stringify(existingPlan)}\n\nAjuste: ${adjustmentText}`,
        },
      ];

      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        response_format: { type: "json_object" },
        temperature: 0.5,
        max_tokens: 10000,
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
          onboarding.deadlineWeeks!
        )
      : calculateTDEE(
          onboarding.weightKg,
          onboarding.heightCm,
          onboarding.age,
          onboarding.objective,
          onboarding.goalWeightKg
        );
    dailyCalories = tdee.dailyCalories;
    dailyProteinG = tdee.dailyProteinG;
    dailyCarbsG = tdee.dailyCarbsG;
    dailyFatG = tdee.dailyFatG;
  }

  const data = {
    objective: onboarding.objective,
    mealsPerDay: onboarding.mealsPerDay,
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
