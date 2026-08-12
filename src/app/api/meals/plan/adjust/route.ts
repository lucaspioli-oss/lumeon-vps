import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fineTuneMealPlan, updateMealPlanJson } from "@/server/mealPlan/generateMealPlan";
import { pickLocale } from "@/lib/locale";
import type { MealPlanJson } from "@/types/meal-plan";
import { requireActivePlan } from "@/lib/require-plan";

// POST /api/meals/plan/adjust - Ajuste fino do plano alimentar
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "Serviço de IA não configurado" }, { status: 500 });
    }

    const body = await request.json();
    const adjustmentText = typeof body.adjustmentText === "string"
      ? body.adjustmentText.trim().slice(0, 500)
      : "";

    if (!adjustmentText) {
      return NextResponse.json({ error: "Texto de ajuste é obrigatório" }, { status: 400 });
    }

    // Fetch existing plan
    const existingPlan = await prisma.mealPlan.findUnique({
      where: { userId: session.user.id },
    });

    if (!existingPlan) {
      return NextResponse.json({ error: "Nenhum plano encontrado" }, { status: 404 });
    }

    // Check monthly limit (admin bypasses)
    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { email: true } });
    const { isAdmin } = await import("@/lib/admin");
    const userIsAdmin = isAdmin(user?.email);

    if (!userIsAdmin) {
      const { canUseMealPlanAi } = await import("@/lib/ai-usage");
      const usageCheck = await canUseMealPlanAi(session.user.id);
      if (!usageCheck.allowed) {
        return NextResponse.json(
          { error: `Limite mensal de IA atingido (${usageCheck.used}/${usageCheck.limit}). Renova dia 1 do próximo mês.` },
          { status: 429 }
        );
      }
    }

    const currentPlanJson = existingPlan.planJson as unknown as MealPlanJson;
    const loc = pickLocale(request.headers.get("accept-language"));
    const { plan: adjustedPlan, usage } = await fineTuneMealPlan(currentPlanJson, adjustmentText, loc);
    await updateMealPlanJson(session.user.id, adjustedPlan);

    // Log AI usage
    const { logAiUsage } = await import("@/lib/ai-usage");
    await logAiUsage({
      userId: session.user.id,
      type: "meal_plan_adjust",
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    });

    return NextResponse.json({
      ok: true,
      plan: adjustedPlan,
    });
  } catch (error) {
    console.error("[MealPlan Adjust] Error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erro ao ajustar plano" },
      { status: 500 }
    );
  }
}
