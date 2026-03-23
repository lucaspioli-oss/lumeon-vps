import { openai } from "@/lib/openai";
import { prisma } from "@/lib/db";
import { createHash } from "crypto";
import { getEffectiveType, matchCreditCardRefunds } from "@/lib/pluggy-filter";



// --- Interfaces ---

export interface DashboardSnapshot {
  // Hábitos
  habits: {
    total: number;
    avgCompletionRate: number; // 0-100%
    activeStreak: number;
    bestStreak: number;
    atRiskCount: number; // hábitos com streak=0 nos últimos 7d
  };
  // Tarefas
  tasks: {
    totalCreated: number;
    totalCompleted: number;
    completionRate: number; // 0-100%
    overdueCount: number;
  };
  // Refeições
  meals: {
    avgPerDay: number;
    qualityScore: number; // 1-3 (heavy=1, ok=2, healthy=3)
    healthyPct: number;
    daysWithData: number;
  };
  // Finanças
  finance: {
    totalExpense14d: number;
    totalExpensePrev14d: number;
    expenseTrend: number; // % change
    topCategories: Array<{ name: string; amount: number }>;
  };
  // Água
  water: {
    avgMlPerDay: number;
    goalMl: number;
    goalReachRate: number; // 0-100%
  };
  // Stats
  stats: {
    level: number;
    title: string;
    totalXp: number;
    xpLast14d: number;
    totalCoins: number;
  };
  daysAnalyzed: number;
}

export interface DashboardAnalysisResult {
  scoreGeral: number; // 0-100
  diagnostico: { titulo: string; texto: string };
  destaques: Array<{
    area: "habitos" | "financas" | "alimentacao" | "tarefas" | "agua";
    titulo: string;
    descricao: string;
    tipo: "positivo" | "atencao" | "neutro";
  }>;
  correlacoes: Array<{ titulo: string; descricao: string }>;
  sugestoesDia: Array<{ titulo: string; descricao: string }>;
  proximoPasso: { titulo: string; descricao: string };
  resumoEmUmaFrase: string;
}

// --- Data Aggregation ---

export async function aggregateDashboardData(userId: string): Promise<DashboardSnapshot> {
  const now = new Date();
  const fourteenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14);
  const twentyEightDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 28);
  const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const startDate14 = fourteenDaysAgo.toISOString().split("T")[0];
  const startDate28 = twentyEightDaysAgo.toISOString().split("T")[0];
  const startDate7 = sevenDaysAgo.toISOString().split("T")[0];
  const today = now.toISOString().split("T")[0];

  const [
    habits,
    completions14d,
    tasks14d,
    overdueTasks,
    meals14d,
    manualTxs14d,
    manualTxsPrev14d,
    pluggyTxs14d,
    pluggyTxsPrev14d,
    waterRecords,
    userStats,
    settings,
  ] = await Promise.all([
    prisma.habit.findMany({
      where: { userId },
      select: { id: true, dailyFrequency: true },
    }),
    prisma.completion.findMany({
      where: { userId, date: { gte: startDate14 } },
      select: { habitId: true, date: true, count: true },
    }),
    prisma.task.findMany({
      where: { userId, date: { gte: startDate14 } },
      select: { completed: true },
    }),
    prisma.task.findMany({
      where: { userId, date: { lt: today }, completed: false },
      select: { id: true },
    }),
    prisma.meal.findMany({
      where: { userId, date: { gte: startDate14 } },
      select: { date: true, quality: true },
    }),
    // Manual transactions: last 14 days
    prisma.transaction.findMany({
      where: { userId, type: "expense", date: { gte: startDate14 } },
      select: { amount: true, category: { select: { name: true } } },
    }),
    // Manual transactions: previous 14 days
    prisma.transaction.findMany({
      where: { userId, type: "expense", date: { gte: startDate28, lt: startDate14 } },
      select: { amount: true },
    }),
    // Pluggy transactions: last 14 days
    prisma.pluggyTransaction.findMany({
      where: {
        transactionId: null,
        date: { gte: startDate14 },
        pluggyAccount: { pluggyItem: { userId, status: { not: "DISCONNECTED" } } },
      },
      include: { pluggyAccount: { select: { subtype: true } } },
    }),
    // Pluggy transactions: previous 14 days
    prisma.pluggyTransaction.findMany({
      where: {
        transactionId: null,
        date: { gte: startDate28, lt: startDate14 },
        pluggyAccount: { pluggyItem: { userId, status: { not: "DISCONNECTED" } } },
      },
      include: { pluggyAccount: { select: { subtype: true } } },
    }),
    prisma.waterIntake.findMany({
      where: { userId, date: { gte: startDate7 } },
      select: { milliliters: true, goalReached: true },
    }),
    prisma.userStats.findUnique({ where: { userId } }),
    prisma.settings.findUnique({ where: { userId }, select: { waterGoalMl: true } }),
  ]);

  // --- Habits ---
  const habitCount = habits.length;
  let totalCompletionRate = 0;
  let atRiskCount = 0;

  for (const habit of habits) {
    const freq = habit.dailyFrequency ?? 1;
    const habitCompletions = completions14d.filter(
      (c) => c.habitId === habit.id && (c.count ?? 1) >= freq
    );
    const rate = habitCount > 0 ? (habitCompletions.length / 14) * 100 : 0;
    totalCompletionRate += rate;

    // At risk: no completions in last 7 days
    const recent = habitCompletions.filter((c) => c.date >= startDate7);
    if (recent.length === 0) atRiskCount++;
  }

  // Streak from userStats
  const activeStreak = userStats?.globalStreak ?? 0;
  const bestStreak = userStats?.bestStreak ?? 0;

  // --- Tasks ---
  const tasksCreated = tasks14d.length;
  const tasksCompleted = tasks14d.filter((t) => t.completed).length;
  const taskCompletionRate = tasksCreated > 0 ? Math.round((tasksCompleted / tasksCreated) * 100) : 0;

  // --- Meals ---
  const mealDates = new Set(meals14d.map((m) => m.date));
  const qualityScores = { healthy: 3, ok: 2, heavy: 1 };
  let totalQualityScore = 0;
  let healthyCount = 0;
  for (const meal of meals14d) {
    totalQualityScore += qualityScores[meal.quality as keyof typeof qualityScores] || 2;
    if (meal.quality === "healthy") healthyCount++;
  }
  const avgQuality = meals14d.length > 0 ? Math.round((totalQualityScore / meals14d.length) * 10) / 10 : 0;

  // --- Finance ---
  // Current 14d expenses
  let totalExpense14d = manualTxs14d.reduce((s, t) => s + t.amount, 0);
  const refundMap14 = matchCreditCardRefunds(
    pluggyTxs14d.map((pt) => ({
      id: pt.id, type: pt.type, description: pt.description,
      amount: pt.amount, date: pt.date, status: pt.status,
      category: pt.category, pluggyAccountId: pt.pluggyAccountId,
      pluggyAccount: pt.pluggyAccount,
    }))
  );
  for (const pt of pluggyTxs14d) {
    const matchOverride = refundMap14.get(pt.id);
    let effType: string | null;
    if (matchOverride === "refund") effType = "refund";
    else if (matchOverride === "credit_adjustment") effType = null;
    else effType = getEffectiveType({ type: pt.type, category: pt.category, description: pt.description, amount: pt.amount, accountSubtype: pt.pluggyAccount.subtype });
    if (effType === "expense") totalExpense14d += Math.abs(pt.amount);
    else if (effType === "refund") totalExpense14d -= Math.abs(pt.amount);
  }

  // Previous 14d expenses
  let totalExpensePrev14d = manualTxsPrev14d.reduce((s, t) => s + t.amount, 0);
  const refundMapPrev = matchCreditCardRefunds(
    pluggyTxsPrev14d.map((pt) => ({
      id: pt.id, type: pt.type, description: pt.description,
      amount: pt.amount, date: pt.date, status: pt.status,
      category: pt.category, pluggyAccountId: pt.pluggyAccountId,
      pluggyAccount: pt.pluggyAccount,
    }))
  );
  for (const pt of pluggyTxsPrev14d) {
    const matchOverride = refundMapPrev.get(pt.id);
    let effType: string | null;
    if (matchOverride === "refund") effType = "refund";
    else if (matchOverride === "credit_adjustment") effType = null;
    else effType = getEffectiveType({ type: pt.type, category: pt.category, description: pt.description, amount: pt.amount, accountSubtype: pt.pluggyAccount.subtype });
    if (effType === "expense") totalExpensePrev14d += Math.abs(pt.amount);
    else if (effType === "refund") totalExpensePrev14d -= Math.abs(pt.amount);
  }

  const expenseTrend = totalExpensePrev14d > 0
    ? Math.round(((totalExpense14d - totalExpensePrev14d) / totalExpensePrev14d) * 100)
    : 0;

  // Top 3 categories
  const catMap = new Map<string, number>();
  for (const tx of manualTxs14d) {
    if (tx.category) {
      catMap.set(tx.category.name, (catMap.get(tx.category.name) || 0) + tx.amount);
    }
  }
  const topCategories = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, amount]) => ({ name, amount: Math.round(amount * 100) / 100 }));

  // --- Water ---
  const waterGoalMl = settings?.waterGoalMl || 2500;
  const totalWater = waterRecords.reduce((s, r) => s + r.milliliters, 0);
  const waterDays = Math.max(waterRecords.length, 1);
  const waterGoalReached = waterRecords.filter((r) => r.goalReached).length;

  return {
    habits: {
      total: habitCount,
      avgCompletionRate: habitCount > 0 ? Math.round(totalCompletionRate / habitCount) : 0,
      activeStreak,
      bestStreak,
      atRiskCount,
    },
    tasks: {
      totalCreated: tasksCreated,
      totalCompleted: tasksCompleted,
      completionRate: taskCompletionRate,
      overdueCount: overdueTasks.length,
    },
    meals: {
      avgPerDay: mealDates.size > 0 ? Math.round((meals14d.length / mealDates.size) * 10) / 10 : 0,
      qualityScore: avgQuality,
      healthyPct: meals14d.length > 0 ? Math.round((healthyCount / meals14d.length) * 100) : 0,
      daysWithData: mealDates.size,
    },
    finance: {
      totalExpense14d: Math.round(totalExpense14d * 100) / 100,
      totalExpensePrev14d: Math.round(totalExpensePrev14d * 100) / 100,
      expenseTrend,
      topCategories,
    },
    water: {
      avgMlPerDay: Math.round(totalWater / waterDays),
      goalMl: waterGoalMl,
      goalReachRate: Math.round((waterGoalReached / waterDays) * 100),
    },
    stats: {
      level: userStats?.level ?? 1,
      title: userStats?.title ?? "Iniciante",
      totalXp: userStats?.totalXp ?? 0,
      xpLast14d: 0, // Would need separate calculation
      totalCoins: userStats?.totalCoins ?? 0,
    },
    daysAnalyzed: 14,
  };
}

// --- Data Hash ---

export function computeDashboardDataHash(snapshot: DashboardSnapshot): string {
  const raw = [
    snapshot.habits.avgCompletionRate.toString(),
    snapshot.habits.activeStreak.toString(),
    snapshot.tasks.completionRate.toString(),
    snapshot.meals.qualityScore.toFixed(1),
    snapshot.finance.totalExpense14d.toFixed(0),
    snapshot.water.goalReachRate.toString(),
    snapshot.stats.totalXp.toString(),
  ].join("|");
  return createHash("md5").update(raw).digest("hex").substring(0, 16);
}

// --- AI Prompt & Call ---

const SYSTEM_PROMPT = `Você é um coach pessoal holístico e inteligente. Analise os dados de vida do usuário (hábitos, tarefas, alimentação, finanças, hidratação) e produza uma análise completa, encontrando correlações entre os domínios.

REGRAS:
- Seja direto, inteligente e motivador sem ser clichê
- NÃO moralize, NÃO julgue, encontre padrões e dê sugestões práticas
- Identifique correlações REAIS entre domínios (ex: streak de hábitos + qualidade alimentar)
- O scoreGeral deve ser de 0-100 baseado no desempenho geral ponderado
- Dê sugestões específicas e acionáveis para o dia
- Se não houver dados suficientes em algum domínio, diga isso honestamente
- Linguagem clara em pt-BR, tom de amigo inteligente e organizado
- Foque em insights que o usuário NÃO veria sozinho (correlações, tendências sutis)

FORMATO DE RESPOSTA (JSON estrito):
{
  "scoreGeral": <número 0-100>,
  "diagnostico": { "titulo": "string curto", "texto": "string (2-4 frases, visão geral da vida do usuário)" },
  "destaques": [
    { "area": "habitos|financas|alimentacao|tarefas|agua", "titulo": "string curto", "descricao": "string explicativa", "tipo": "positivo|atencao|neutro" }
  ],
  "correlacoes": [{ "titulo": "string curto", "descricao": "string explicativa conectando dois ou mais domínios" }],
  "sugestoesDia": [{ "titulo": "string curto", "descricao": "string ação simples para hoje" }],
  "proximoPasso": { "titulo": "string curto", "descricao": "string (1-2 frases, ação imediata mais impactante)" },
  "resumoEmUmaFrase": "string"
}

REGRAS DO JSON:
- destaques: 3-5 items, cobrindo pelo menos 3 áreas diferentes
- correlacoes: 1-3 items (o diferencial desta análise!)
- sugestoesDia: 2-4 items práticos para o dia de hoje
- Responda SOMENTE o JSON, sem texto antes ou depois`;

function buildUserPrompt(snapshot: DashboardSnapshot): string {
  const lines: string[] = [];

  lines.push(`Dados dos últimos ${snapshot.daysAnalyzed} dias do usuário (Nível ${snapshot.stats.level} — "${snapshot.stats.title}"):\n`);

  // Habits
  lines.push("HÁBITOS:");
  lines.push(`  Total: ${snapshot.habits.total} hábitos`);
  lines.push(`  Taxa de conclusão média: ${snapshot.habits.avgCompletionRate}%`);
  lines.push(`  Streak ativo: ${snapshot.habits.activeStreak} dias`);
  lines.push(`  Melhor streak: ${snapshot.habits.bestStreak} dias`);
  lines.push(`  Hábitos em risco (sem completar em 7d): ${snapshot.habits.atRiskCount}`);

  // Tasks
  lines.push("\nTAREFAS:");
  lines.push(`  Criadas: ${snapshot.tasks.totalCreated}`);
  lines.push(`  Concluídas: ${snapshot.tasks.totalCompleted} (${snapshot.tasks.completionRate}%)`);
  lines.push(`  Atrasadas (pendentes de dias anteriores): ${snapshot.tasks.overdueCount}`);

  // Meals
  lines.push("\nALIMENTAÇÃO:");
  lines.push(`  Média: ${snapshot.meals.avgPerDay} refeições/dia`);
  lines.push(`  Score de qualidade: ${snapshot.meals.qualityScore}/3.0 (3=saudável, 2=ok, 1=pesado)`);
  lines.push(`  % saudáveis: ${snapshot.meals.healthyPct}%`);
  lines.push(`  Dias com registros: ${snapshot.meals.daysWithData}/${snapshot.daysAnalyzed}`);

  // Finance
  lines.push("\nFINANÇAS (últimos 14 dias vs 14 anteriores):");
  lines.push(`  Gastos últimos 14d: R$${snapshot.finance.totalExpense14d.toFixed(2)}`);
  lines.push(`  Gastos 14d anteriores: R$${snapshot.finance.totalExpensePrev14d.toFixed(2)}`);
  lines.push(`  Tendência: ${snapshot.finance.expenseTrend > 0 ? "+" : ""}${snapshot.finance.expenseTrend}%`);
  if (snapshot.finance.topCategories.length > 0) {
    lines.push("  Top categorias:");
    for (const cat of snapshot.finance.topCategories) {
      lines.push(`    - ${cat.name}: R$${cat.amount.toFixed(2)}`);
    }
  }

  // Water
  lines.push("\nHIDRATAÇÃO (últimos 7 dias):");
  lines.push(`  Média diária: ${snapshot.water.avgMlPerDay}ml (meta: ${snapshot.water.goalMl}ml)`);
  lines.push(`  Taxa de atingimento da meta: ${snapshot.water.goalReachRate}%`);

  // Stats
  lines.push("\nGAMIFICAÇÃO:");
  lines.push(`  Nível: ${snapshot.stats.level} ("${snapshot.stats.title}")`);
  lines.push(`  XP total: ${snapshot.stats.totalXp}`);
  lines.push(`  Moedas: ${snapshot.stats.totalCoins}`);

  return lines.join("\n");
}

export async function generateDashboardAnalysis(
  snapshot: DashboardSnapshot
): Promise<{ result: DashboardAnalysisResult; usage: { inputTokens: number; outputTokens: number } }> {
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

  const result = JSON.parse(content) as DashboardAnalysisResult;

  if (!result.diagnostico || !result.destaques || !result.proximoPasso || result.scoreGeral === undefined) {
    throw new Error("AI response missing required sections");
  }

  // Clamp score
  result.scoreGeral = Math.max(0, Math.min(100, Math.round(result.scoreGeral)));

  const usage = {
    inputTokens: response.usage?.prompt_tokens ?? 0,
    outputTokens: response.usage?.completion_tokens ?? 0,
  };

  return { result, usage };
}
