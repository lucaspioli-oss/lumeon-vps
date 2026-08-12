import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  generateMealPlanFromOnboarding,
  upsertMealPlan,
} from "@/server/mealPlan/generateMealPlan";
import { pickLocale } from "@/lib/locale";
import type { MealPlanOnboarding } from "@/types/meal-plan";
import { requireActivePlan } from "@/lib/require-plan";

const VALID_OBJECTIVES = ["emagrecer", "manter", "ganhar_massa", "energia", "equilibrar"];
const VALID_MEALS_PER_DAY = [3, 4, 5];
const VALID_DIETARY_STYLES = ["simples", "rapida", "barata", "variada"];
const VALID_RESTRICTIONS = ["nenhuma", "vegetariano", "vegano", "lactose", "gluten", "outra"];
const VALID_GENDERS = ["male", "female"];
const VALID_ACTIVITY_LEVELS = ["sedentary", "light", "moderate", "active", "very_active"];

function validateOnboarding(body: unknown): { valid: true; data: MealPlanOnboarding } | { valid: false; error: string } {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Body inválido" };
  }

  const b = body as Record<string, unknown>;

  if (!b.objective || !VALID_OBJECTIVES.includes(b.objective as string)) {
    return { valid: false, error: "Objetivo inválido" };
  }

  const mealsPerDay = Number(b.mealsPerDay);
  if (!VALID_MEALS_PER_DAY.includes(mealsPerDay)) {
    return { valid: false, error: "Número de refeições inválido (3, 4 ou 5)" };
  }

  if (b.heightCm !== undefined && b.heightCm !== null) {
    const h = Number(b.heightCm);
    if (isNaN(h) || h < 80 || h > 250) {
      return { valid: false, error: "Altura deve ser entre 80 e 250 cm" };
    }
  }

  if (b.weightKg !== undefined && b.weightKg !== null) {
    const w = Number(b.weightKg);
    if (isNaN(w) || w < 20 || w > 300) {
      return { valid: false, error: "Peso deve ser entre 20 e 300 kg" };
    }
  }

  if (b.age !== undefined && b.age !== null) {
    const a = Number(b.age);
    if (isNaN(a) || a < 10 || a > 120) {
      return { valid: false, error: "Idade deve ser entre 10 e 120 anos" };
    }
  }

  if (b.goalWeightKg !== undefined && b.goalWeightKg !== null) {
    const g = Number(b.goalWeightKg);
    if (isNaN(g) || g < 20 || g > 300) {
      return { valid: false, error: "Peso meta deve ser entre 20 e 300 kg" };
    }
  }

  if (b.deadlineWeeks !== undefined && b.deadlineWeeks !== null) {
    const dw = Number(b.deadlineWeeks);
    if (isNaN(dw) || dw < 4 || dw > 104) {
      return { valid: false, error: "Prazo deve ser entre 4 e 104 semanas (1 mês a 2 anos)" };
    }
  }

  const dietaryStyle = Array.isArray(b.dietaryStyle) ? b.dietaryStyle : [];
  for (const s of dietaryStyle) {
    if (!VALID_DIETARY_STYLES.includes(s as string)) {
      return { valid: false, error: `Estilo alimentar inválido: ${s}` };
    }
  }

  const restrictions = Array.isArray(b.restrictions) ? b.restrictions : [];
  for (const r of restrictions) {
    if (!VALID_RESTRICTIONS.includes(r as string)) {
      return { valid: false, error: `Restrição inválida: ${r}` };
    }
  }

  if (b.gender !== undefined && b.gender !== null) {
    if (!VALID_GENDERS.includes(b.gender as string)) {
      return { valid: false, error: "Sexo inválido" };
    }
  }

  if (b.activityLevel !== undefined && b.activityLevel !== null) {
    if (!VALID_ACTIVITY_LEVELS.includes(b.activityLevel as string)) {
      return { valid: false, error: "Nível de atividade inválido" };
    }
  }

  const notes = typeof b.notes === "string" ? b.notes.slice(0, 500) : undefined;

  return {
    valid: true,
    data: {
      objective: b.objective as MealPlanOnboarding["objective"],
      mealsPerDay: mealsPerDay as MealPlanOnboarding["mealsPerDay"],
      gender: b.gender ? (b.gender as MealPlanOnboarding["gender"]) : undefined,
      activityLevel: b.activityLevel ? (b.activityLevel as MealPlanOnboarding["activityLevel"]) : undefined,
      heightCm: b.heightCm != null ? Number(b.heightCm) : undefined,
      weightKg: b.weightKg != null ? Number(b.weightKg) : undefined,
      age: b.age != null ? Number(b.age) : undefined,
      goalWeightKg: b.goalWeightKg != null ? Number(b.goalWeightKg) : undefined,
      deadlineWeeks: b.deadlineWeeks != null ? Number(b.deadlineWeeks) : undefined,
      dietaryStyle: dietaryStyle as MealPlanOnboarding["dietaryStyle"],
      restrictions: restrictions as MealPlanOnboarding["restrictions"],
      notes,
      locale: "pt-BR",
    },
  };
}

// POST /api/meals/plan/generate - Gera um plano alimentar via OpenAI
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "Serviço de IA não configurado" },
        { status: 500 }
      );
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

    const body = await request.json();
    const validation = validateOnboarding(body);

    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const loc = pickLocale(request.headers.get("accept-language"));
    const { plan: planJson, usage } = await generateMealPlanFromOnboarding(validation.data, loc);
    await upsertMealPlan(session.user.id, validation.data, planJson);

    // Award badge for generating meal plan (non-blocking)
    const { checkBadges } = await import("@/lib/badges");
    checkBadges(session.user.id, "meal_plan").catch(() => {});

    // Log AI usage
    const { logAiUsage } = await import("@/lib/ai-usage");
    await logAiUsage({
      userId: session.user.id,
      type: "meal_plan_generate",
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    });

    return NextResponse.json({ ok: true, plan: planJson });
  } catch (error) {
    console.error("[MealPlan Generate] Error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erro ao gerar plano alimentar" },
      { status: 500 }
    );
  }
}
