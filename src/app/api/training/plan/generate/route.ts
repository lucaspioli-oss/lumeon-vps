import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { canUseTrainingPlanAi, logAiUsage } from "@/lib/ai-usage";
import { checkBadges } from "@/lib/badges";
import {
  generateTrainingPlan,
  createTemplatesFromPlan,
} from "@/server/training/generateTrainingPlan";
import { pickLocale } from "@/lib/locale";
import type { TrainingOnboardingData, TrainingGoal, TrainingLevel, TrainingEquipment, TrainingType, TrainingSport } from "@/types/training";
import { requireActivePlan } from "@/lib/require-plan";

const VALID_TYPES: TrainingType[] = ["musculacao", "funcional", "calistenia", "esporte", "casa"];
const VALID_GOALS: TrainingGoal[] = ["hipertrofia", "forca", "emagrecimento", "resistencia", "definicao", "saude_geral", "condicionamento", "mobilidade", "tonificacao", "manutencao", "progressoes", "prevencao_lesao", "performance"];
const VALID_LEVELS: TrainingLevel[] = ["iniciante", "intermediario", "avancado"];
const VALID_EQUIPMENT: TrainingEquipment[] = ["academia_completa", "home_gym", "peso_corporal", "minimalista"];
const VALID_SPORTS: TrainingSport[] = ["boxe", "muay_thai", "jiu_jitsu", "mma", "futebol", "basquete", "natacao", "tenis", "outro"];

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

    const body = await request.json();

    // Validate
    const trainingType: TrainingType = VALID_TYPES.includes(body.trainingType) ? body.trainingType : "musculacao";
    if (!VALID_GOALS.includes(body.goal)) {
      return NextResponse.json({ error: "Objetivo inválido" }, { status: 400 });
    }
    if (!VALID_LEVELS.includes(body.level)) {
      return NextResponse.json({ error: "Nível inválido" }, { status: 400 });
    }
    if (!VALID_EQUIPMENT.includes(body.equipment)) {
      return NextResponse.json({ error: "Equipamento inválido" }, { status: 400 });
    }
    const frequency = Number(body.frequency);
    if (!frequency || frequency < 2 || frequency > 6) {
      return NextResponse.json({ error: "Frequência deve ser 2-6 dias" }, { status: 400 });
    }
    const availableTime = Number(body.availableTime) || 60;
    const sport: TrainingSport | undefined = trainingType === "esporte" && VALID_SPORTS.includes(body.sport) ? body.sport : undefined;

    const input: TrainingOnboardingData = {
      trainingType,
      goal: body.goal,
      level: body.level,
      frequency,
      equipment: body.equipment,
      availableTime,
      sport,
      sportFocus: sport && sport !== "outro" ? (body.sportFocus || undefined) : undefined,
      sportCustom: sport === "outro" ? (body.sportCustom?.slice(0, 50) || undefined) : undefined,
      equipmentItems: Array.isArray(body.equipmentItems) ? body.equipmentItems : undefined,
      trainingHistory: body.trainingHistory || undefined,
      age: body.age ? Number(body.age) : undefined,
      gender: body.gender || undefined,
      weightKg: body.weightKg ? Number(body.weightKg) : undefined,
      heightCm: body.heightCm ? Number(body.heightCm) : undefined,
      focusMuscles: Array.isArray(body.focusMuscles) ? body.focusMuscles : undefined,
      limitations: body.limitations || undefined,
    };

    // Generate plan
    const loc = pickLocale(request.headers.get("accept-language"));
    const { plan, inputTokens, outputTokens } = await generateTrainingPlan(input, loc);

    // Create templates in DB
    const templateIds = await createTemplatesFromPlan(userId, plan);

    // Save plan
    await prisma.trainingPlan.upsert({
      where: { userId },
      create: {
        userId,
        goal: input.goal,
        frequency: input.frequency,
        level: input.level,
        equipment: input.equipment,
        trainingType: input.trainingType,
        sport: input.sport || null,
        trainingHistory: input.trainingHistory || null,
        age: input.age || null,
        gender: input.gender || null,
        weightKg: input.weightKg || null,
        heightCm: input.heightCm || null,
        limitations: input.limitations || null,
        focusMuscles: input.focusMuscles?.join(",") || null,
        availableTime: input.availableTime,
        planJson: plan as unknown as Record<string, unknown>,
      },
      update: {
        goal: input.goal,
        frequency: input.frequency,
        level: input.level,
        equipment: input.equipment,
        trainingType: input.trainingType,
        sport: input.sport || null,
        trainingHistory: input.trainingHistory || null,
        age: input.age || null,
        gender: input.gender || null,
        weightKg: input.weightKg || null,
        heightCm: input.heightCm || null,
        limitations: input.limitations || null,
        focusMuscles: input.focusMuscles?.join(",") || null,
        availableTime: input.availableTime,
        planJson: plan as unknown as Record<string, unknown>,
        generationCount: { increment: 1 },
      },
    });

    // Log AI usage
    logAiUsage({
      userId,
      type: "training_plan_generate",
      inputTokens,
      outputTokens,
      metadata: { goal: input.goal, frequency: input.frequency, level: input.level },
    }).catch(() => {});

    // Check badges
    checkBadges(userId, "training").catch(() => {});

    return NextResponse.json({
      ok: true,
      plan,
      templateIds,
    });
  } catch (error) {
    console.error("[Training Plan Generate]", error);
    const message = error instanceof Error ? error.message : "Erro interno";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
