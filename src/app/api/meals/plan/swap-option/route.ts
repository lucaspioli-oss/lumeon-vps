import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  swapMealOption,
  updateMealPlanJson,
} from "@/server/mealPlan/generateMealPlan";
import { pickLocale } from "@/lib/locale";
import type { MealPlanJson, ShoppingListItem } from "@/types/meal-plan";
import { requireActivePlan } from "@/lib/require-plan";

// POST /api/meals/plan/swap-option - Troca uma opção individual de refeição
export async function POST(request: NextRequest) {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "Serviço de IA não configurado" },
        { status: 500 }
      );
    }

    // Check swap limit (admin bypasses)
    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { email: true } });
    const { isAdmin } = await import("@/lib/admin");
    const userIsAdmin = isAdmin(user?.email);

    if (!userIsAdmin) {
      const { canSwapMealOption } = await import("@/lib/ai-usage");
      const swapCheck = await canSwapMealOption(session.user.id);
      if (!swapCheck.allowed) {
        return NextResponse.json(
          { error: `Limite de trocas atingido (${swapCheck.used}/${swapCheck.limit}). Renova dia 1 do próximo mês.` },
          { status: 429 }
        );
      }
    }

    const body = await request.json();
    const { mealType, optionIndex, reason } = body as {
      mealType: string;
      optionIndex: number;
      reason?: string;
    };

    if (!mealType || typeof optionIndex !== "number") {
      return NextResponse.json(
        { error: "mealType e optionIndex são obrigatórios" },
        { status: 400 }
      );
    }

    // Get existing plan
    const mealPlan = await prisma.mealPlan.findUnique({
      where: { userId: session.user.id },
    });

    if (!mealPlan) {
      return NextResponse.json(
        { error: "Nenhum plano alimentar encontrado" },
        { status: 404 }
      );
    }

    const planJson = mealPlan.planJson as unknown as MealPlanJson;
    if (!planJson?.meals) {
      return NextResponse.json(
        { error: "Plano sem refeições" },
        { status: 400 }
      );
    }

    // Parse restrictions
    const restrictions: string[] = mealPlan.restrictions
      ? JSON.parse(mealPlan.restrictions)
      : [];

    // Call AI to generate swap
    const loc = pickLocale(request.headers.get("accept-language"));
    const result = await swapMealOption(
      planJson,
      mealType,
      optionIndex,
      restrictions,
      reason,
      loc
    );

    // Update plan in-place
    const mealIdx = planJson.meals.findIndex((m) => m.type === mealType);
    if (mealIdx === -1) {
      return NextResponse.json({ error: "Tipo de refeição não encontrado" }, { status: 400 });
    }

    planJson.meals[mealIdx].options[optionIndex] = result.option;

    // Update shopping list
    if (result.removeFromShoppingList.length > 0) {
      const removeSet = new Set(result.removeFromShoppingList.map((s) => s.toLowerCase()));
      planJson.shoppingList = (planJson.shoppingList as ShoppingListItem[]).filter(
        (item) => !removeSet.has((typeof item === "string" ? item : item.item).toLowerCase())
      );
    }

    if (result.addToShoppingList.length > 0) {
      const existingNames = new Set(
        (planJson.shoppingList as ShoppingListItem[]).map((i) =>
          (typeof i === "string" ? i : i.item).toLowerCase()
        )
      );
      for (const newItem of result.addToShoppingList) {
        if (!existingNames.has(newItem.item.toLowerCase())) {
          (planJson.shoppingList as ShoppingListItem[]).push(newItem);
        }
      }
    }

    // Recalculate total
    planJson.shoppingListTotal = (planJson.shoppingList as ShoppingListItem[]).reduce(
      (sum, item) => sum + (typeof item === "string" ? 0 : item.estimatedCostBRL || 0),
      0
    );

    // Save to DB
    await updateMealPlanJson(session.user.id, planJson);

    // Log AI usage
    const { logAiUsage } = await import("@/lib/ai-usage");
    await logAiUsage({
      userId: session.user.id,
      type: "meal_plan_swap",
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      metadata: { mealType, optionIndex, reason },
    });

    return NextResponse.json({
      ok: true,
      option: result.option,
      plan: planJson,
    });
  } catch (error) {
    console.error("[MealPlan Swap] Error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erro ao trocar opção" },
      { status: 500 }
    );
  }
}
