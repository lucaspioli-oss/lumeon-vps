import { openai } from "@/lib/openai";
import { prisma } from "@/lib/db";
import { createHash } from "crypto";
import type { CorrelationBrief } from "@/lib/signals/analyze";



// --- Interfaces ---

export interface MonthHabitsSnapshot {
  month: string; // "2026-03"
  habits: Array<{
    name: string;
    icon: string;
    dailyFrequency: number;
    monthlyGoal: number;
    completed: number;
    completionRate: number;
    weekdayRate: number;
    weekendRate: number;
    category: string;
  }>;
  overallCompletionRate: number;
  prevMonthCompletionRate: number;
  perfectDays: number;
  totalDays: number;
  daysElapsed: number;
  globalStreak: number;
  bestStreak: number;
  perfectStreak: number;
  weekdayAvg: number;
  weekendAvg: number;
  weeklyTrend: number[]; // completion % per week
}

export interface MonthHabitsAnalysisResult {
  resumoEmUmaFrase: string;
  pontosFortesDoMes: Array<{ titulo: string; descricao: string }>;
  pontosDeAtencao: Array<{ titulo: string; descricao: string }>;
  habitoDestaque: { titulo: string; descricao: string };
  padraoSemanal: { titulo: string; descricao: string };
  riscoDeStreak: { titulo: string; descricao: string };
  dicaPersonalizada: { titulo: string; descricao: string };
  /**
   * Campo NOVO, opcional e nulável: a correlação em destaque entre um sinal de
   * wearable e um dado do Lumeon.
   *
   * Opcional de propósito — usuário sem wearable, ou com menos de 21 dias pareados,
   * simplesmente não recebe, e o app segue funcionando como hoje, sem release
   * nenhuma. Os sete campos acima são contrato com o Flutter em produção e não
   * podem mudar.
   */
  correlacaoDestaque?: { titulo: string; descricao: string } | null;
}

// --- Data Aggregation ---

export async function aggregateMonthHabitsData(
  userId: string,
  year: number,
  month: number // 0-indexed
): Promise<MonthHabitsSnapshot> {
  const monthStr = `${year}-${String(month + 1).padStart(2, "0")}`;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === month;
  const daysElapsed = isCurrentMonth ? now.getDate() : daysInMonth;

  // Previous month
  const prevMonth = month === 0 ? 11 : month - 1;
  const prevYear = month === 0 ? year - 1 : year;
  const prevDaysInMonth = new Date(prevYear, prevMonth + 1, 0).getDate();
  const prevMonthStr = `${prevYear}-${String(prevMonth + 1).padStart(2, "0")}`;

  const startDate = `${monthStr}-01`;
  const endDate = `${monthStr}-${String(daysInMonth).padStart(2, "0")}`;
  const prevStartDate = `${prevMonthStr}-01`;
  const prevEndDate = `${prevMonthStr}-${String(prevDaysInMonth).padStart(2, "0")}`;

  const [habits, completions, prevCompletions, stats] = await Promise.all([
    prisma.habit.findMany({
      where: { userId },
      select: { id: true, name: true, icon: true, dailyFrequency: true, monthlyGoal: true, category: true },
    }),
    prisma.completion.findMany({
      where: { userId, date: { gte: startDate, lte: endDate } },
      select: { habitId: true, date: true, count: true },
    }),
    prisma.completion.findMany({
      where: { userId, date: { gte: prevStartDate, lte: prevEndDate } },
      select: { habitId: true, date: true, count: true },
    }),
    prisma.userStats.findUnique({
      where: { userId },
      select: { globalStreak: true, bestStreak: true, perfectStreak: true },
    }),
  ]);

  if (habits.length === 0) {
    return {
      month: monthStr, habits: [], overallCompletionRate: 0, prevMonthCompletionRate: 0,
      perfectDays: 0, totalDays: daysInMonth, daysElapsed, globalStreak: 0, bestStreak: 0,
      perfectStreak: 0, weekdayAvg: 0, weekendAvg: 0, weeklyTrend: [],
    };
  }

  // Build completions map: habitId-date → count
  const compMap = new Map<string, number>();
  completions.forEach(c => compMap.set(`${c.habitId}-${c.date}`, c.count ?? 1));

  const prevCompMap = new Map<string, number>();
  prevCompletions.forEach(c => prevCompMap.set(`${c.habitId}-${c.date}`, c.count ?? 1));

  // Per-habit stats
  const habitStats = habits.map(h => {
    const freq = h.dailyFrequency ?? 1;
    let completed = 0;
    let weekdayDone = 0, weekdayTotal = 0;
    let weekendDone = 0, weekendTotal = 0;

    for (let d = 1; d <= daysElapsed; d++) {
      const dateStr = `${monthStr}-${String(d).padStart(2, "0")}`;
      const count = compMap.get(`${h.id}-${dateStr}`) ?? 0;
      const done = count >= freq;
      const dow = new Date(year, month, d).getDay();
      const isWeekend = dow === 0 || dow === 6;

      if (done) completed++;
      if (isWeekend) { weekendTotal++; if (done) weekendDone++; }
      else { weekdayTotal++; if (done) weekdayDone++; }
    }

    return {
      name: h.name,
      icon: h.icon,
      dailyFrequency: freq,
      monthlyGoal: h.monthlyGoal,
      completed,
      completionRate: daysElapsed > 0 ? Math.round((completed / daysElapsed) * 100) : 0,
      weekdayRate: weekdayTotal > 0 ? Math.round((weekdayDone / weekdayTotal) * 100) : 0,
      weekendRate: weekendTotal > 0 ? Math.round((weekendDone / weekendTotal) * 100) : 0,
      category: h.category ?? "general",
    };
  });

  // Overall completion rate
  const totalPossible = daysElapsed * habits.length;
  const totalDone = habitStats.reduce((s, h) => s + h.completed, 0);
  const overallCompletionRate = totalPossible > 0 ? Math.round((totalDone / totalPossible) * 100) : 0;

  // Previous month rate
  let prevTotalDone = 0;
  for (let d = 1; d <= prevDaysInMonth; d++) {
    const dateStr = `${prevMonthStr}-${String(d).padStart(2, "0")}`;
    for (const h of habits) {
      const count = prevCompMap.get(`${h.id}-${dateStr}`) ?? 0;
      if (count >= (h.dailyFrequency ?? 1)) prevTotalDone++;
    }
  }
  const prevTotalPossible = prevDaysInMonth * habits.length;
  const prevMonthCompletionRate = prevTotalPossible > 0 ? Math.round((prevTotalDone / prevTotalPossible) * 100) : 0;

  // Perfect days
  let perfectDays = 0;
  for (let d = 1; d <= daysElapsed; d++) {
    const dateStr = `${monthStr}-${String(d).padStart(2, "0")}`;
    let allDone = true;
    for (const h of habits) {
      const count = compMap.get(`${h.id}-${dateStr}`) ?? 0;
      if (count < (h.dailyFrequency ?? 1)) { allDone = false; break; }
    }
    if (allDone) perfectDays++;
  }

  // Weekday/weekend avg
  let wdTotal = 0, wdDone = 0, weTotal = 0, weDone = 0;
  for (let d = 1; d <= daysElapsed; d++) {
    const dow = new Date(year, month, d).getDay();
    const isWeekend = dow === 0 || dow === 6;
    let dayDone = 0;
    for (const h of habits) {
      const count = compMap.get(`${h.id}-${`${monthStr}-${String(d).padStart(2, "0")}`}`) ?? 0;
      if (count >= (h.dailyFrequency ?? 1)) dayDone++;
    }
    if (isWeekend) { weTotal++; weDone += dayDone; }
    else { wdTotal++; wdDone += dayDone; }
  }
  const weekdayAvg = wdTotal > 0 ? Math.round((wdDone / (wdTotal * habits.length)) * 100) : 0;
  const weekendAvg = weTotal > 0 ? Math.round((weDone / (weTotal * habits.length)) * 100) : 0;

  // Weekly trend
  const weeklyTrend: number[] = [];
  let weekStart = 1;
  while (weekStart <= daysElapsed) {
    const weekEnd = Math.min(weekStart + 6, daysElapsed);
    let weekDone = 0, weekPossible = 0;
    for (let d = weekStart; d <= weekEnd; d++) {
      for (const h of habits) {
        weekPossible++;
        const count = compMap.get(`${h.id}-${`${monthStr}-${String(d).padStart(2, "0")}`}`) ?? 0;
        if (count >= (h.dailyFrequency ?? 1)) weekDone++;
      }
    }
    weeklyTrend.push(weekPossible > 0 ? Math.round((weekDone / weekPossible) * 100) : 0);
    weekStart = weekEnd + 1;
  }

  return {
    month: monthStr,
    habits: habitStats,
    overallCompletionRate,
    prevMonthCompletionRate,
    perfectDays,
    totalDays: daysInMonth,
    daysElapsed,
    globalStreak: stats?.globalStreak ?? 0,
    bestStreak: stats?.bestStreak ?? 0,
    perfectStreak: stats?.perfectStreak ?? 0,
    weekdayAvg,
    weekendAvg,
    weeklyTrend,
  };
}

// --- Data Hash ---

export function computeMonthHabitsDataHash(
  snapshot: MonthHabitsSnapshot,
  correlation?: CorrelationBrief | null
): string {
  const raw = [
    snapshot.month,
    snapshot.daysElapsed.toString(),
    snapshot.overallCompletionRate.toString(),
    snapshot.perfectDays.toString(),
    snapshot.habits.map(h => `${h.name}:${h.completed}`).join(","),
    // A correlação entra no hash: sem isso, o cache de 24h devolveria a análise
    // anterior — sem o campo novo — justamente no dia em que a correlação apareceu.
    correlation
      ? `${correlation.a}~${correlation.b}~${correlation.direction}~${correlation.strength}`
      : "sem-correlacao",
  ].join("|");
  return createHash("md5").update(raw).digest("hex").substring(0, 16);
}

// --- AI Prompt & Call ---

const SYSTEM_PROMPT = `Você é um coach de hábitos pessoal, inteligente e motivador. Analise os dados mensais de hábitos do usuário e produza uma análise personalizada.

REGRAS:
- Seja direto, prático e motivador sem ser piegas
- Identifique padrões REAIS nos dados (dias da semana vs fim de semana, tendências, hábitos negligenciados)
- Dê insights específicos baseados nos números, não genéricos
- Se o streak está em risco, seja honesto mas construtivo
- Linguagem clara em pt-BR, tom de coach inteligente
- Compare com o mês anterior quando relevante

FORMATO DE RESPOSTA (JSON estrito):
{
  "resumoEmUmaFrase": "string (uma frase que resume o mês)",
  "pontosFortesDoMes": [{ "titulo": "string curto", "descricao": "string (1-2 frases)" }],
  "pontosDeAtencao": [{ "titulo": "string curto", "descricao": "string (1-2 frases)" }],
  "habitoDestaque": { "titulo": "string (nome do hábito)", "descricao": "string (por que se destaca, positiva ou negativamente)" },
  "padraoSemanal": { "titulo": "string curto", "descricao": "string (análise weekday vs weekend)" },
  "riscoDeStreak": { "titulo": "string curto", "descricao": "string (status do streak e recomendação)" },
  "dicaPersonalizada": { "titulo": "string curto", "descricao": "string (1 ação concreta para o próximo período)" }
}

REGRAS DO JSON:
- pontosFortesDoMes: 2-3 items
- pontosDeAtencao: 1-3 items
- Responda SOMENTE o JSON, sem texto antes ou depois`;

/**
 * Bloco acrescentado ao system prompt SÓ quando existe uma correlação aprovada
 * pelos filtros estatísticos. Sem correlação, o prompt é byte a byte o de sempre —
 * é isso que garante que usuário sem wearable receba exatamente a análise de hoje.
 *
 * O modelo aqui é REDATOR, não estatístico: ele recebe a conclusão pronta e escreve
 * a frase. Nenhum número chega até ele, então nenhum número pode vazar para o texto.
 */
function correlationRules(correlation: CorrelationBrief): string {
  return `

SINAL CRUZADO (já calculado por código estatístico — apenas NARRE, nunca recalcule):
  "${correlation.a}" e "${correlation.b}" variam em ${correlation.direction}, com associação ${correlation.strength}.

REGRAS DO SINAL CRUZADO (obrigatórias):
- Narre APENAS a associação acima. Não inferir, não combinar com outros dados, não extrapolar.
- NUNCA cite números, coeficientes, percentuais ou quantidade de dias — o usuário quer a frase, não a estatística.
- Correlação NÃO é causa. Escreva no formato "nos seus dias de X, Y costuma ..." — nunca "X faz você ...".
- Uma correlação por análise, só a que está acima. Não invente outras.
- Linguagem de PERFORMANCE, nunca clínica. É PROIBIDO sugerir diagnóstico, doença, arritmia, infecção,
  inflamação, distúrbio do sono, ou qualquer interpretação médica — e proibido recomendar procurar um médico
  por causa dos números. "Seu recovery caiu" é permitido; "isso pode ser sinal de infecção" não é.
- Acrescente ao JSON o campo:
  "correlacaoDestaque": { "titulo": "string curto", "descricao": "string (1-2 frases)" }`;
}

function buildUserPrompt(snapshot: MonthHabitsSnapshot): string {
  const lines: string[] = [];
  const [y, m] = snapshot.month.split("-");
  const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const monthName = MONTHS[parseInt(m) - 1];

  lines.push(`Dados de hábitos de ${monthName} ${y} (${snapshot.daysElapsed} dias transcorridos de ${snapshot.totalDays}):\n`);

  lines.push(`VISÃO GERAL:`);
  lines.push(`  Taxa geral de conclusão: ${snapshot.overallCompletionRate}%`);
  lines.push(`  Mês anterior: ${snapshot.prevMonthCompletionRate}%`);
  lines.push(`  Dias perfeitos (todos os hábitos): ${snapshot.perfectDays}/${snapshot.daysElapsed}`);
  lines.push(`  Streak global atual: ${snapshot.globalStreak} dias`);
  lines.push(`  Melhor streak histórico: ${snapshot.bestStreak} dias`);
  lines.push(`  Streak perfeito atual: ${snapshot.perfectStreak} dias`);

  lines.push(`\nDIA DA SEMANA vs FIM DE SEMANA:`);
  lines.push(`  Dias úteis: ${snapshot.weekdayAvg}% de conclusão`);
  lines.push(`  Fim de semana: ${snapshot.weekendAvg}% de conclusão`);

  if (snapshot.weeklyTrend.length > 1) {
    lines.push(`\nTENDÊNCIA SEMANAL:`);
    snapshot.weeklyTrend.forEach((pct, i) => {
      lines.push(`  Semana ${i + 1}: ${pct}%`);
    });
  }

  lines.push(`\nHÁBITOS INDIVIDUAIS (${snapshot.habits.length} total):`);
  const sorted = [...snapshot.habits].sort((a, b) => b.completionRate - a.completionRate);
  for (const h of sorted) {
    const goalPct = h.monthlyGoal > 0 ? Math.round((h.completed / h.monthlyGoal) * 100) : 0;
    lines.push(`  ${h.icon} ${h.name} (freq: ${h.dailyFrequency}x/dia):`);
    lines.push(`    Concluído: ${h.completed}/${snapshot.daysElapsed} dias (${h.completionRate}%)`);
    lines.push(`    Meta mensal: ${h.completed}/${h.monthlyGoal} (${goalPct}%)`);
    lines.push(`    Dias úteis: ${h.weekdayRate}% | Fim de semana: ${h.weekendRate}%`);
    if (h.category === "medicine") lines.push(`    [Categoria: Medicamento]`);
  }

  return lines.join("\n");
}

export async function generateMonthHabitsAnalysis(
  snapshot: MonthHabitsSnapshot,
  correlation?: CorrelationBrief | null
): Promise<{ result: MonthHabitsAnalysisResult; usage: { inputTokens: number; outputTokens: number } }> {
  const userPrompt = buildUserPrompt(snapshot);
  const systemPrompt = correlation ? SYSTEM_PROMPT + correlationRules(correlation) : SYSTEM_PROMPT;

  const response = await openai.chat.completions.create({
    model: "gpt-4.1-nano",
    temperature: 0.3,
    max_tokens: 2000,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });

  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error("AI returned empty response");

  const result = JSON.parse(content) as MonthHabitsAnalysisResult;

  if (!result.resumoEmUmaFrase || !result.pontosFortesDoMes || !result.dicaPersonalizada) {
    throw new Error("AI response missing required sections");
  }

  // Sem correlação aprovada, o campo é nulo por CÓDIGO — se o modelo inventar um,
  // ele não passa. O que o usuário lê como padrão descoberto sempre saiu do cálculo.
  if (!correlation) result.correlacaoDestaque = null;

  return {
    result,
    usage: {
      inputTokens: response.usage?.prompt_tokens ?? 0,
      outputTokens: response.usage?.completion_tokens ?? 0,
    },
  };
}
