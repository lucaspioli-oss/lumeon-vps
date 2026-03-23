import { openai } from "@/lib/openai";
import { prisma } from "@/lib/db";
import { createHash } from "crypto";



// --- Interfaces ---

export interface DailyMealData {
  date: string;
  mealsCount: number;
  breakfast: boolean;
  lunch: boolean;
  dinner: boolean;
  snack: boolean;
  healthy: number;
  ok: number;
  heavy: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface MealSnapshot {
  dailyData: DailyMealData[];
  totalMeals: number;
  avgMealsPerDay: number;
  qualityBreakdown: { healthy: number; ok: number; heavy: number };
  typeBreakdown: { breakfast: number; lunch: number; dinner: number; snack: number };
  avgCalories: number;
  avgProtein: number;
  avgCarbs: number;
  avgFat: number;
  macroGoals: {
    calories: number | null;
    protein: number | null;
    carbs: number | null;
    fat: number | null;
  };
  mealPlan: {
    objective: string;
    mealsPerDay: number;
    dailyCalories: number | null;
    dailyProteinG: number | null;
    dailyCarbsG: number | null;
    dailyFatG: number | null;
  } | null;
  waterAvgMl: number;
  waterGoalMl: number;
  waterGoalReachRate: number;
  daysWithData: number;
}

export interface MealAnalysisResult {
  diagnostico: { titulo: string; texto: string };
  qualidade: { tendencia: "melhorando" | "estavel" | "piorando"; texto: string };
  macros: Array<{ titulo: string; descricao: string; status: "adequado" | "atencao" | "critico" }>;
  padroes: Array<{ titulo: string; descricao: string }>;
  sugestoes: Array<{ titulo: string; descricao: string; prioridade: "alta" | "media" | "baixa" }>;
  proximoPasso: { titulo: string; descricao: string };
  resumoEmUmaFrase: string;
}

// --- Data Aggregation ---

export async function aggregateMealData(userId: string): Promise<MealSnapshot> {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
  const startDate = thirtyDaysAgo.toISOString().split("T")[0];
  const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const waterStartDate = sevenDaysAgo.toISOString().split("T")[0];

  const [meals, mealPlan, settings, waterRecords] = await Promise.all([
    prisma.meal.findMany({
      where: { userId, date: { gte: startDate } },
      select: {
        date: true,
        type: true,
        quality: true,
        caloriesKcal: true,
        proteinG: true,
        carbsG: true,
        fatG: true,
      },
    }),
    prisma.mealPlan.findUnique({
      where: { userId },
      select: {
        objective: true,
        mealsPerDay: true,
        dailyCalories: true,
        dailyProteinG: true,
        dailyCarbsG: true,
        dailyFatG: true,
      },
    }),
    prisma.settings.findUnique({
      where: { userId },
      select: { macroGoals: true, waterGoalMl: true },
    }),
    prisma.waterIntake.findMany({
      where: { userId, date: { gte: waterStartDate } },
      select: { milliliters: true, goalReached: true },
    }),
  ]);

  // Group by date
  const dailyMap = new Map<string, DailyMealData>();

  for (const meal of meals) {
    const entry = dailyMap.get(meal.date) || {
      date: meal.date,
      mealsCount: 0,
      breakfast: false,
      lunch: false,
      dinner: false,
      snack: false,
      healthy: 0,
      ok: 0,
      heavy: 0,
      caloriesKcal: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
    };

    entry.mealsCount++;
    if (meal.type === "breakfast") entry.breakfast = true;
    if (meal.type === "lunch") entry.lunch = true;
    if (meal.type === "dinner") entry.dinner = true;
    if (meal.type === "snack") entry.snack = true;
    if (meal.quality === "healthy") entry.healthy++;
    if (meal.quality === "ok") entry.ok++;
    if (meal.quality === "heavy") entry.heavy++;
    entry.caloriesKcal += meal.caloriesKcal || 0;
    entry.proteinG += meal.proteinG || 0;
    entry.carbsG += meal.carbsG || 0;
    entry.fatG += meal.fatG || 0;

    dailyMap.set(meal.date, entry);
  }

  const dailyData = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const daysWithData = dailyData.length;
  const divisor = Math.max(daysWithData, 1);

  // Quality breakdown
  const qualityBreakdown = { healthy: 0, ok: 0, heavy: 0 };
  for (const meal of meals) {
    if (meal.quality === "healthy") qualityBreakdown.healthy++;
    if (meal.quality === "ok") qualityBreakdown.ok++;
    if (meal.quality === "heavy") qualityBreakdown.heavy++;
  }

  // Type breakdown
  const typeBreakdown = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
  for (const meal of meals) {
    if (meal.type in typeBreakdown) typeBreakdown[meal.type as keyof typeof typeBreakdown]++;
  }

  // Macro averages (per day with data)
  const totalCal = dailyData.reduce((s, d) => s + d.caloriesKcal, 0);
  const totalProt = dailyData.reduce((s, d) => s + d.proteinG, 0);
  const totalCarbs = dailyData.reduce((s, d) => s + d.carbsG, 0);
  const totalFat = dailyData.reduce((s, d) => s + d.fatG, 0);

  // Macro goals from settings or meal plan
  const settingsMacros = settings?.macroGoals as { calories?: number; protein?: number; carbs?: number; fat?: number } | null;
  const macroGoals = {
    calories: settingsMacros?.calories ?? mealPlan?.dailyCalories ?? null,
    protein: settingsMacros?.protein ?? (mealPlan?.dailyProteinG ? Math.round(mealPlan.dailyProteinG) : null),
    carbs: settingsMacros?.carbs ?? (mealPlan?.dailyCarbsG ? Math.round(mealPlan.dailyCarbsG) : null),
    fat: settingsMacros?.fat ?? (mealPlan?.dailyFatG ? Math.round(mealPlan.dailyFatG) : null),
  };

  // Water
  const waterGoalMl = settings?.waterGoalMl || 2500;
  const totalWaterMl = waterRecords.reduce((s, r) => s + r.milliliters, 0);
  const waterDays = Math.max(waterRecords.length, 1);
  const waterGoalReached = waterRecords.filter((r) => r.goalReached).length;

  return {
    dailyData,
    totalMeals: meals.length,
    avgMealsPerDay: Math.round((meals.length / divisor) * 10) / 10,
    qualityBreakdown,
    typeBreakdown,
    avgCalories: Math.round(totalCal / divisor),
    avgProtein: Math.round((totalProt / divisor) * 10) / 10,
    avgCarbs: Math.round((totalCarbs / divisor) * 10) / 10,
    avgFat: Math.round((totalFat / divisor) * 10) / 10,
    macroGoals,
    mealPlan: mealPlan
      ? {
          objective: mealPlan.objective,
          mealsPerDay: mealPlan.mealsPerDay,
          dailyCalories: mealPlan.dailyCalories,
          dailyProteinG: mealPlan.dailyProteinG,
          dailyCarbsG: mealPlan.dailyCarbsG,
          dailyFatG: mealPlan.dailyFatG,
        }
      : null,
    waterAvgMl: Math.round(totalWaterMl / waterDays),
    waterGoalMl,
    waterGoalReachRate: Math.round((waterGoalReached / waterDays) * 100),
    daysWithData,
  };
}

// --- Data Hash ---

export function computeMealDataHash(snapshot: MealSnapshot): string {
  const raw = [
    snapshot.totalMeals.toString(),
    snapshot.avgCalories.toString(),
    snapshot.avgProtein.toFixed(1),
    snapshot.qualityBreakdown.healthy.toString(),
    snapshot.qualityBreakdown.heavy.toString(),
    snapshot.daysWithData.toString(),
  ].join("|");
  return createHash("md5").update(raw).digest("hex").substring(0, 16);
}

// --- AI Prompt & Call ---

const SYSTEM_PROMPT = `Você é um nutricionista pessoal experiente e acessível. Analise os dados alimentares do usuário e produza uma análise personalizada, útil e motivadora.

REGRAS:
- Seja direto, inteligente e prático
- NÃO moralize, NÃO julgue, NÃO use frases como "você precisa comer melhor"
- Identifique padrões REAIS nos dados (tendências de qualidade, consistência, gaps)
- Dê sugestões específicas e acionáveis baseadas nos números
- Se o usuário tem metas de macros, avalie a aderência com dados concretos
- Se não houver dados suficientes para uma conclusão, diga honestamente
- Linguagem clara em pt-BR, sem jargão nutricional desnecessário
- Tom de amigo inteligente que entende de nutrição

FORMATO DE RESPOSTA (JSON estrito):
{
  "diagnostico": { "titulo": "string curto", "texto": "string (2-4 frases com diagnóstico geral da alimentação)" },
  "qualidade": { "tendencia": "melhorando|estavel|piorando", "texto": "string (1-2 frases sobre tendência de qualidade)" },
  "macros": [{ "titulo": "string curto (ex: Proteína)", "descricao": "string explicativa", "status": "adequado|atencao|critico" }],
  "padroes": [{ "titulo": "string curto", "descricao": "string explicativa" }],
  "sugestoes": [{ "titulo": "string curto", "descricao": "string acionável", "prioridade": "alta|media|baixa" }],
  "proximoPasso": { "titulo": "string curto", "descricao": "string (1-2 frases, ação simples e imediata)" },
  "resumoEmUmaFrase": "string (uma frase que resume tudo)"
}

REGRAS DO JSON:
- macros: 2-4 items (calorias, proteína, etc.)
- padroes: 2-4 items
- sugestoes: 2-5 items, ordenadas por prioridade
- Responda SOMENTE o JSON, sem texto antes ou depois`;

function buildUserPrompt(snapshot: MealSnapshot): string {
  const lines: string[] = [];

  lines.push(`Dados alimentares dos últimos ${snapshot.daysWithData} dias (${snapshot.totalMeals} refeições):\n`);

  // Quality overview
  const total = snapshot.qualityBreakdown.healthy + snapshot.qualityBreakdown.ok + snapshot.qualityBreakdown.heavy;
  if (total > 0) {
    const pctHealthy = Math.round((snapshot.qualityBreakdown.healthy / total) * 100);
    const pctOk = Math.round((snapshot.qualityBreakdown.ok / total) * 100);
    const pctHeavy = Math.round((snapshot.qualityBreakdown.heavy / total) * 100);
    lines.push(`QUALIDADE DAS REFEIÇÕES:`);
    lines.push(`  Saudáveis: ${snapshot.qualityBreakdown.healthy} (${pctHealthy}%)`);
    lines.push(`  Razoáveis: ${snapshot.qualityBreakdown.ok} (${pctOk}%)`);
    lines.push(`  Pesadas: ${snapshot.qualityBreakdown.heavy} (${pctHeavy}%)`);
  }

  // Type completion
  lines.push(`\nTIPOS DE REFEIÇÃO (total por tipo):`);
  lines.push(`  Café da manhã: ${snapshot.typeBreakdown.breakfast}`);
  lines.push(`  Almoço: ${snapshot.typeBreakdown.lunch}`);
  lines.push(`  Jantar: ${snapshot.typeBreakdown.dinner}`);
  lines.push(`  Lanche: ${snapshot.typeBreakdown.snack}`);
  lines.push(`  Média: ${snapshot.avgMealsPerDay} refeições/dia`);

  // Macros
  lines.push(`\nMÉDIA DIÁRIA DE MACROS:`);
  lines.push(`  Calorias: ${snapshot.avgCalories} kcal`);
  lines.push(`  Proteína: ${snapshot.avgProtein}g`);
  lines.push(`  Carboidratos: ${snapshot.avgCarbs}g`);
  lines.push(`  Gordura: ${snapshot.avgFat}g`);

  // Goals
  if (snapshot.macroGoals.calories || snapshot.macroGoals.protein) {
    lines.push(`\nMETAS DE MACROS DO USUÁRIO:`);
    if (snapshot.macroGoals.calories) lines.push(`  Calorias: ${snapshot.macroGoals.calories} kcal`);
    if (snapshot.macroGoals.protein) lines.push(`  Proteína: ${snapshot.macroGoals.protein}g`);
    if (snapshot.macroGoals.carbs) lines.push(`  Carboidratos: ${snapshot.macroGoals.carbs}g`);
    if (snapshot.macroGoals.fat) lines.push(`  Gordura: ${snapshot.macroGoals.fat}g`);
  }

  // Meal plan
  if (snapshot.mealPlan) {
    lines.push(`\nPLANO ALIMENTAR:`);
    lines.push(`  Objetivo: ${snapshot.mealPlan.objective}`);
    lines.push(`  Refeições por dia planejadas: ${snapshot.mealPlan.mealsPerDay}`);
    if (snapshot.mealPlan.dailyCalories) lines.push(`  Meta calórica: ${snapshot.mealPlan.dailyCalories} kcal`);
  }

  // Water
  lines.push(`\nHIDRATAÇÃO (últimos 7 dias):`);
  lines.push(`  Média diária: ${snapshot.waterAvgMl}ml (meta: ${snapshot.waterGoalMl}ml)`);
  lines.push(`  Taxa de atingimento da meta: ${snapshot.waterGoalReachRate}%`);

  // Daily evolution (last 7 days for trend)
  const recent = snapshot.dailyData.slice(-7);
  if (recent.length > 1) {
    lines.push(`\nEVOLUÇÃO ÚLTIMOS ${recent.length} DIAS:`);
    for (const day of recent) {
      const quality = `${day.healthy}s/${day.ok}r/${day.heavy}p`;
      lines.push(`  ${day.date}: ${day.mealsCount} refeições (${quality}) — ${day.caloriesKcal}kcal, ${Math.round(day.proteinG)}g prot`);
    }
  }

  return lines.join("\n");
}

export async function generateMealAnalysis(
  snapshot: MealSnapshot
): Promise<{ result: MealAnalysisResult; usage: { inputTokens: number; outputTokens: number } }> {
  const userPrompt = buildUserPrompt(snapshot);

  const response = await openai.chat.completions.create({
    model: "gpt-4.1-nano",
    temperature: 0.3,
    max_tokens: 2000,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("AI returned empty response");
  }

  const result = JSON.parse(content) as MealAnalysisResult;

  if (!result.diagnostico || !result.qualidade || !result.sugestoes || !result.proximoPasso) {
    throw new Error("AI response missing required sections");
  }

  const usage = {
    inputTokens: response.usage?.prompt_tokens ?? 0,
    outputTokens: response.usage?.completion_tokens ?? 0,
  };

  return { result, usage };
}
