import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { canUseTrainingPlanAi, logAiUsage } from "@/lib/ai-usage";
import {
  adjustTrainingPlan,
  createTemplatesFromPlan,
} from "@/server/training/generateTrainingPlan";
import { pickLocale } from "@/lib/locale";
import type { TrainingPlanJson } from "@/types/training";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    // Rate limit
    const userRecord = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!isAdmin(userRecord?.email || "")) {
      const usage = await canUseTrainingPlanAi(userId);
      if (!usage.allowed) {
        return NextResponse.json(
          { error: "Limite mensal atingido", used: usage.used, limit: usage.limit },
          { status: 429 }
        );
      }
    }

    const { adjustmentText } = await request.json();
    if (!adjustmentText || typeof adjustmentText !== "string") {
      return NextResponse.json({ error: "Texto de ajuste obrigatório" }, { status: 400 });
    }

    // Get current plan
    const existing = await prisma.trainingPlan.findUnique({
      where: { userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Nenhum plano existente" }, { status: 404 });
    }

    const currentPlan = existing.planJson as unknown as TrainingPlanJson;

    // Adjust
    const loc = pickLocale(request.headers.get("accept-language"));
    const { plan, inputTokens, outputTokens } = await adjustTrainingPlan(
      userId,
      currentPlan,
      adjustmentText,
      loc
    );

    // Recreate templates
    const templateIds = await createTemplatesFromPlan(userId, plan);

    // Update plan
    await prisma.trainingPlan.update({
      where: { userId },
      data: {
        planJson: plan as unknown as Record<string, unknown>,
        adjustmentCount: { increment: 1 },
      },
    });

    // Log usage
    logAiUsage({
      userId,
      type: "training_plan_adjust",
      inputTokens,
      outputTokens,
      metadata: { adjustmentText: adjustmentText.substring(0, 200) },
    }).catch(() => {});

    return NextResponse.json({ ok: true, plan, templateIds });
  } catch (error) {
    console.error("[Training Plan Adjust]", error);
    const message = error instanceof Error ? error.message : "Erro interno";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
