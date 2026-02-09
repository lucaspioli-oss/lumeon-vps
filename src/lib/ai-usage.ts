import { prisma } from "@/lib/db";
import type { AiUsageType } from "@prisma/client";

// GPT-4o-mini pricing (USD per 1M tokens)
const PRICING = {
  inputPerMillion: 0.15,
  outputPerMillion: 0.60,
};

export function calculateCostCents(inputTokens: number, outputTokens: number): number {
  const inputCost = (inputTokens / 1_000_000) * PRICING.inputPerMillion * 100;
  const outputCost = (outputTokens / 1_000_000) * PRICING.outputPerMillion * 100;
  return Math.round((inputCost + outputCost) * 10000) / 10000;
}

export async function logAiUsage(params: {
  userId: string;
  type: AiUsageType;
  inputTokens: number;
  outputTokens: number;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const costCents = calculateCostCents(params.inputTokens, params.outputTokens);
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
