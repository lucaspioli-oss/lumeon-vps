import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import type { MealPlanOnboarding, MealPlanJson } from "@/types/meal-plan";
import { requireActivePlan } from "@/lib/require-plan";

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

    const { canUseMealPlanAi, canSwapMealOption } = await import("@/lib/ai-usage");
    const monthlyUsage = await canUseMealPlanAi(session.user.id);
    const swapUsage = await canSwapMealOption(session.user.id);

    if (!mealPlan) {
      return NextResponse.json({
        hasPlan: false,
        plan: null,
        onboarding: null,
        monthlyUsed: monthlyUsage.used,
        monthlyLimit: monthlyUsage.limit,
        monthlyRemaining: monthlyUsage.remaining,
        swapUsed: swapUsage.used,
        swapLimit: swapUsage.limit,
        swapRemaining: swapUsage.remaining,
      });
    }

    // Check if plan was deleted but goals were kept (planJson is empty)
    const planJson = mealPlan.planJson as Record<string, unknown>;
    const hasPlan = !!(planJson && Array.isArray(planJson.meals) && planJson.meals.length > 0);

    const onboarding: MealPlanOnboarding = {
      objective: mealPlan.objective as MealPlanOnboarding["objective"],
      mealsPerDay: mealPlan.mealsPerDay as MealPlanOnboarding["mealsPerDay"],
      gender: (mealPlan.gender as MealPlanOnboarding["gender"]) ?? undefined,
      activityLevel: (mealPlan.activityLevel as MealPlanOnboarding["activityLevel"]) ?? undefined,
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
      hasPlan,
      plan: hasPlan ? (mealPlan.planJson as unknown as MealPlanJson) : null,
      onboarding,
      monthlyUsed: monthlyUsage.used,
      monthlyLimit: monthlyUsage.limit,
      monthlyRemaining: monthlyUsage.remaining,
      swapUsed: swapUsage.used,
      swapLimit: swapUsage.limit,
      swapRemaining: swapUsage.remaining,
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
// ?keepGoals=true → mantém metas de calorias/macros
export async function DELETE(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const existing = await prisma.mealPlan.findUnique({
      where: { userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "No meal plan found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const keepGoals = searchParams.get("keepGoals") === "true";

    if (keepGoals) {
      // Clear plan content but keep macro goals
      await prisma.mealPlan.update({
        where: { userId: session.user.id },
        data: {
          planJson: {},
          generationCount: 0,
          adjustmentCount: 0,
        },
      });
    } else {
      await prisma.mealPlan.delete({
        where: { userId: session.user.id },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[MealPlan DELETE] Error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Failed to delete meal plan" }, { status: 500 });
  }
}
