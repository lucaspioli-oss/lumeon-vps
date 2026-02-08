import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import type { MealPlanOnboarding, MealPlanJson } from "@/types/meal-plan";

// GET /api/meals/plan - Retorna o plano do user
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const mealPlan = await prisma.mealPlan.findUnique({
      where: { userId: session.user.id },
    });

    if (!mealPlan) {
      return NextResponse.json({
        hasPlan: false,
        plan: null,
        onboarding: null,
        generationCount: 0,
        adjustmentCount: 0,
        maxGenerations: 3,
        maxAdjustments: 3,
      });
    }

    const onboarding: MealPlanOnboarding = {
      objective: mealPlan.objective as MealPlanOnboarding["objective"],
      mealsPerDay: mealPlan.mealsPerDay as MealPlanOnboarding["mealsPerDay"],
      heightCm: mealPlan.heightCm ?? undefined,
      weightKg: mealPlan.weightKg ?? undefined,
      age: mealPlan.age ?? undefined,
      goalWeightKg: mealPlan.goalWeightKg ?? undefined,
      deadlineWeeks: mealPlan.deadlineWeeks ?? undefined,
      dietaryStyle: mealPlan.dietaryStyle ? JSON.parse(mealPlan.dietaryStyle) : [],
      restrictions: mealPlan.restrictions ? JSON.parse(mealPlan.restrictions) : [],
      notes: mealPlan.notes ?? undefined,
      locale: "pt-BR",
    };

    return NextResponse.json({
      hasPlan: true,
      plan: mealPlan.planJson as unknown as MealPlanJson,
      onboarding,
      generationCount: mealPlan.generationCount,
      adjustmentCount: mealPlan.adjustmentCount,
      maxGenerations: 3,
      maxAdjustments: 3,
      dailyCalories: mealPlan.dailyCalories,
      dailyProteinG: mealPlan.dailyProteinG,
      dailyCarbsG: mealPlan.dailyCarbsG,
      dailyFatG: mealPlan.dailyFatG,
    });
  } catch (error) {
    console.error("[MealPlan GET] Error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Failed to fetch meal plan" }, { status: 500 });
  }
}

// DELETE /api/meals/plan - Deleta o plano do user
export async function DELETE() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const existing = await prisma.mealPlan.findUnique({
      where: { userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "No meal plan found" }, { status: 404 });
    }

    await prisma.mealPlan.delete({
      where: { userId: session.user.id },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[MealPlan DELETE] Error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Failed to delete meal plan" }, { status: 500 });
  }
}
