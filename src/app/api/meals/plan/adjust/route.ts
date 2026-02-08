import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fineTuneMealPlan, updateMealPlanJson } from "@/server/mealPlan/generateMealPlan";
import type { MealPlanJson } from "@/types/meal-plan";

// POST /api/meals/plan/adjust - Ajuste fino do plano alimentar
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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

    // Check adjustment limit
    if (existingPlan.adjustmentCount >= 3) {
      return NextResponse.json(
        { error: "Limite de ajustes atingido (3/3)." },
        { status: 429 }
      );
    }

    const currentPlanJson = existingPlan.planJson as unknown as MealPlanJson;
    const adjustedPlan = await fineTuneMealPlan(currentPlanJson, adjustmentText);
    await updateMealPlanJson(session.user.id, adjustedPlan);

    return NextResponse.json({
      ok: true,
      plan: adjustedPlan,
      adjustmentCount: existingPlan.adjustmentCount + 1,
      maxAdjustments: 3,
    });
  } catch (error) {
    console.error("[MealPlan Adjust] Error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erro ao ajustar plano" },
      { status: 500 }
    );
  }
}
