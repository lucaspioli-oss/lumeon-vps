import { prisma } from "@/lib/db";
import type { AiUsageType } from "@prisma/client";

// GPT-4o-mini pricing (USD per 1M tokens)
const PRICING = {
  inputPerMillion: 0.15,
  outputPerMillion: 0.60,
};

// GPT-4.1-nano pricing (USD per 1M tokens)
const PRICING_NANO = {
  inputPerMillion: 0.10,
  outputPerMillion: 0.40,
};

// Pricing dos modelos conversacionais do Hub de Mensagens (USD por 1M tokens).
// O modelo é configurável via env MESSAGES_CHAT_MODEL — mantemos a tabela para
// custear corretamente independente da escolha. Fallback = gpt-4o-mini.
const CHAT_MODEL_PRICING: Record<string, { inputPerMillion: number; outputPerMillion: number }> = {
  "gpt-4.1": { inputPerMillion: 2.0, outputPerMillion: 8.0 },
  "gpt-4.1-mini": { inputPerMillion: 0.40, outputPerMillion: 1.60 },
  "gpt-4.1-nano": { inputPerMillion: 0.10, outputPerMillion: 0.40 },
  "gpt-4o": { inputPerMillion: 2.50, outputPerMillion: 10.0 },
  "gpt-4o-mini": { inputPerMillion: 0.15, outputPerMillion: 0.60 },
};

/** Custo (em centavos USD) de uma chamada de chat, resolvido pelo nome do modelo. */
export function calculateChatCostCents(model: string, inputTokens: number, outputTokens: number): number {
  const p = CHAT_MODEL_PRICING[model] ?? PRICING;
  const inputCost = (inputTokens / 1_000_000) * p.inputPerMillion * 100;
  const outputCost = (outputTokens / 1_000_000) * p.outputPerMillion * 100;
  return Math.round((inputCost + outputCost) * 10000) / 10000;
}

// Whisper-1 pricing: $0.006 per minute (billed per second, rounded up)
const WHISPER_PRICE_PER_SECOND = 0.006 / 60; // USD per second

export function calculateNanoCostCents(inputTokens: number, outputTokens: number): number {
  const inputCost = (inputTokens / 1_000_000) * PRICING_NANO.inputPerMillion * 100;
  const outputCost = (outputTokens / 1_000_000) * PRICING_NANO.outputPerMillion * 100;
  return Math.round((inputCost + outputCost) * 10000) / 10000;
}

export function calculateWhisperCostCents(audioSeconds: number): number {
  return Math.round(audioSeconds * WHISPER_PRICE_PER_SECOND * 100 * 10000) / 10000;
}

// TTS-1 pricing: $15 per 1M characters
const TTS_PRICE_PER_CHAR = 15 / 1_000_000; // USD per char

export function calculateCostCents(inputTokens: number, outputTokens: number): number {
  const inputCost = (inputTokens / 1_000_000) * PRICING.inputPerMillion * 100;
  const outputCost = (outputTokens / 1_000_000) * PRICING.outputPerMillion * 100;
  return Math.round((inputCost + outputCost) * 10000) / 10000;
}

export function calculateTtsCostCents(charCount: number): number {
  return Math.round(charCount * TTS_PRICE_PER_CHAR * 100 * 10000) / 10000;
}

export async function logAiUsage(params: {
  userId: string;
  type: AiUsageType;
  inputTokens: number;
  outputTokens: number;
  costCentsOverride?: number;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const costCents = params.costCentsOverride ?? calculateCostCents(params.inputTokens, params.outputTokens);
  await prisma.aiUsageLog.create({
    data: {
      userId: params.userId,
      type: params.type,
      inputTokens: params.inputTokens,
      outputTokens: params.outputTokens,
      costCents,
      metadata: params.metadata ?? undefined,
    },
  });
}

export const MEAL_PLAN_MONTHLY_LIMIT = 5;
export const MEAL_PLAN_SWAP_MONTHLY_LIMIT = 15;
export const FINANCIAL_ANALYSIS_MONTHLY_LIMIT = 3;
export const MEAL_ANALYSIS_MONTHLY_LIMIT = 5;
export const DASHBOARD_ANALYSIS_MONTHLY_LIMIT = 5;
export const TRAINING_PLAN_MONTHLY_LIMIT = 3;
export const MONTH_HABITS_MONTHLY_LIMIT = 5;
export const STUDY_PLAN_MONTHLY_LIMIT = 10; // gerações + ajustes (preview do wizard)
/** Teto mensal de análises de documento Moodle POR DISCIPLINA (controle de custo). */
export const MOODLE_DOC_ANALYZE_MONTHLY_LIMIT = 120;

// ── Capas ilustradas de disciplina ────────────────────────────────────────────────
//
// Dois tetos, dimensionados sobre o uso REAL (o produto inteiro gastou US$0,09 de IA
// nos últimos 30 dias): um por conta, contra o usuário que cria 20 matérias no wizard,
// e um global diário como disjuntor contra loop de bug. Estourar não é erro — a capa
// vira "skipped" e o app mostra o selo derivado do nome, sem buraco na tela.
export const SUBJECT_COVER_MONTHLY_LIMIT_PER_USER = 10;
export const SUBJECT_COVER_DAILY_GLOBAL_LIMIT = 25;

/**
 * Custo por imagem em CENTAVOS de USD — gpt-image-2, 1024×1024, quality "low"
 * (~US$0,006). O destino é um thumb de 44px: qualidade acima disto é dinheiro fora.
 * Confira a pricing antes de mexer; o valor só alimenta o relatório de custo e o log.
 */
export const SUBJECT_COVER_COST_CENTS = 0.6;

/**
 * Gate das capas. Só o degrau 4 (gerar imagem) passa por aqui — reuso de capa existente
 * é de graça e não consome cota, que é justamente o ponto do banco global.
 */
export async function canGenerateSubjectCover(
  userId: string,
): Promise<{ allowed: boolean; reason?: string; usedByUser: number; usedGlobalToday: number }> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [usedByUser, usedGlobalToday] = await Promise.all([
    prisma.aiUsageLog.count({
      where: { userId, type: "subject_cover_generate", createdAt: { gte: startOfMonth } },
    }),
    prisma.aiUsageLog.count({
      where: { type: "subject_cover_generate", createdAt: { gte: startOfDay } },
    }),
  ]);

  if (usedGlobalToday >= SUBJECT_COVER_DAILY_GLOBAL_LIMIT) {
    return { allowed: false, reason: "global_daily_cap", usedByUser, usedGlobalToday };
  }
  if (usedByUser >= SUBJECT_COVER_MONTHLY_LIMIT_PER_USER) {
    return { allowed: false, reason: "user_monthly_cap", usedByUser, usedGlobalToday };
  }
  return { allowed: true, usedByUser, usedGlobalToday };
}

export async function canUseMealPlanAi(userId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const used = await prisma.aiUsageLog.count({
    where: {
      userId,
      type: { in: ["meal_plan_generate", "meal_plan_adjust"] },
      createdAt: { gte: startOfMonth },
    },
  });

  const remaining = Math.max(0, MEAL_PLAN_MONTHLY_LIMIT - used);
  return {
    allowed: used < MEAL_PLAN_MONTHLY_LIMIT,
    used,
    limit: MEAL_PLAN_MONTHLY_LIMIT,
    remaining,
  };
}

export async function canSwapMealOption(userId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const used = await prisma.aiUsageLog.count({
    where: {
      userId,
      type: "meal_plan_swap",
      createdAt: { gte: startOfMonth },
    },
  });

  const remaining = Math.max(0, MEAL_PLAN_SWAP_MONTHLY_LIMIT - used);
  return {
    allowed: used < MEAL_PLAN_SWAP_MONTHLY_LIMIT,
    used,
    limit: MEAL_PLAN_SWAP_MONTHLY_LIMIT,
    remaining,
  };
}

export async function canUseFinancialAnalysis(userId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const used = await prisma.aiUsageLog.count({
    where: {
      userId,
      type: "financial_analysis",
      createdAt: { gte: startOfMonth },
    },
  });

  const remaining = Math.max(0, FINANCIAL_ANALYSIS_MONTHLY_LIMIT - used);
  return {
    allowed: used < FINANCIAL_ANALYSIS_MONTHLY_LIMIT,
    used,
    limit: FINANCIAL_ANALYSIS_MONTHLY_LIMIT,
    remaining,
  };
}

export async function canUseMealAnalysis(userId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const used = await prisma.aiUsageLog.count({
    where: {
      userId,
      type: "meal_analysis",
      createdAt: { gte: startOfMonth },
    },
  });

  const remaining = Math.max(0, MEAL_ANALYSIS_MONTHLY_LIMIT - used);
  return {
    allowed: used < MEAL_ANALYSIS_MONTHLY_LIMIT,
    used,
    limit: MEAL_ANALYSIS_MONTHLY_LIMIT,
    remaining,
  };
}

export async function canUseDashboardAnalysis(userId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const used = await prisma.aiUsageLog.count({
    where: {
      userId,
      type: "dashboard_analysis",
      createdAt: { gte: startOfMonth },
    },
  });

  const remaining = Math.max(0, DASHBOARD_ANALYSIS_MONTHLY_LIMIT - used);
  return {
    allowed: used < DASHBOARD_ANALYSIS_MONTHLY_LIMIT,
    used,
    limit: DASHBOARD_ANALYSIS_MONTHLY_LIMIT,
    remaining,
  };
}

export async function canUseMonthHabitsAnalysis(userId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const used = await prisma.aiUsageLog.count({
    where: {
      userId,
      type: "month_habits_analysis",
      createdAt: { gte: startOfMonth },
    },
  });

  const remaining = Math.max(0, MONTH_HABITS_MONTHLY_LIMIT - used);
  return {
    allowed: used < MONTH_HABITS_MONTHLY_LIMIT,
    used,
    limit: MONTH_HABITS_MONTHLY_LIMIT,
    remaining,
  };
}

export async function canUseTrainingPlanAi(userId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const used = await prisma.aiUsageLog.count({
    where: {
      userId,
      type: { in: ["training_plan_generate", "training_plan_adjust"] },
      createdAt: { gte: startOfMonth },
    },
  });

  const remaining = Math.max(0, TRAINING_PLAN_MONTHLY_LIMIT - used);
  return {
    allowed: used < TRAINING_PLAN_MONTHLY_LIMIT,
    used,
    limit: TRAINING_PLAN_MONTHLY_LIMIT,
    remaining,
  };
}

export async function canUseStudyPlanAi(userId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const used = await prisma.aiUsageLog.count({
    where: {
      userId,
      type: { in: ["study_plan_generate", "study_plan_adjust"] },
      createdAt: { gte: startOfMonth },
    },
  });

  const remaining = Math.max(0, STUDY_PLAN_MONTHLY_LIMIT - used);
  return {
    allowed: used < STUDY_PLAN_MONTHLY_LIMIT,
    used,
    limit: STUDY_PLAN_MONTHLY_LIMIT,
    remaining,
  };
}

/**
 * Gate mensal de análise de documentos Moodle POR DISCIPLINA. Conta as chamadas já
 * logadas no mês para o `subjectId` (via metadata.subjectId), evitando que uma
 * disciplina com centenas de materiais estoure o custo. Filtro por path JSON no
 * Postgres (metadata é `Json?`).
 */
export async function canUseMoodleDocAnalyze(
  userId: string,
  subjectId: string,
): Promise<{ allowed: boolean; used: number; limit: number; remaining: number }> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const used = await prisma.aiUsageLog.count({
    where: {
      userId,
      type: "moodle_doc_analyze",
      createdAt: { gte: startOfMonth },
      metadata: { path: ["subjectId"], equals: subjectId },
    },
  });

  const remaining = Math.max(0, MOODLE_DOC_ANALYZE_MONTHLY_LIMIT - used);
  return {
    allowed: used < MOODLE_DOC_ANALYZE_MONTHLY_LIMIT,
    used,
    limit: MOODLE_DOC_ANALYZE_MONTHLY_LIMIT,
    remaining,
  };
}
