import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { canUseStudyPlanAi, logAiUsage } from "@/lib/ai-usage";
import { generateStudyPlan, type StudyPlanAdjust } from "@/server/estudos/generateStudyPlan";
import { serializeStudyPlan } from "@/server/estudos/serialize";
import { requireActivePlan } from "@/lib/require-plan";
import type {
  StudyWizardInput,
  StudentType,
  PlanLevel,
  PlanOrganization,
  WeekDay,
  GeneratedStudyPlan,
} from "@/types/estudos";

const STUDENT_TYPES: StudentType[] = ["vestibular", "concurso", "faculdade", "escola", "livre"];
const LEVELS: PlanLevel[] = ["scratch", "reviewing", "final_stretch"];
const ORGS: PlanOrganization[] = ["cycle", "weekly"];
const WEEK_DAYS: WeekDay[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

const SUBJECT_COLORS = ["#8B5CF6", "#00E5FF", "#FF2E9F", "#34D399", "#FBBF24", "#F87171", "#60A5FA", "#A78BFA"];

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const admin = isAdmin(session.user.email);

    // Gate de uso mensal (admin é isento)
    if (!admin) {
      const usage = await canUseStudyPlanAi(userId);
      if (!usage.allowed) {
        return NextResponse.json(
          { error: `Você atingiu o limite de ${usage.limit} planos por IA neste mês.`, usage },
          { status: 429 },
        );
      }
    }

    const body = await request.json();
    const input: StudyWizardInput = {
      studentType: STUDENT_TYPES.includes(body.studentType) ? body.studentType : "livre",
      goal: typeof body.goal === "string" && body.goal.trim() ? body.goal.trim() : "Meu plano de estudos",
      targetDate: body.targetDate || null,
      organization: ORGS.includes(body.organization) ? body.organization : "cycle",
      weeklyHours: typeof body.weeklyHours === "number" && body.weeklyHours > 0 ? body.weeklyHours : 10,
      studyDays: Array.isArray(body.studyDays)
        ? body.studyDays.filter((d: unknown): d is WeekDay => typeof d === "string" && WEEK_DAYS.includes(d as WeekDay))
        : [],
      level: LEVELS.includes(body.level) ? body.level : "scratch",
      subjects: Array.isArray(body.subjects) ? body.subjects.filter((s: unknown) => typeof s === "string") : undefined,
      editalText: typeof body.editalText === "string" ? body.editalText : undefined,
      weakSubjects: Array.isArray(body.weakSubjects) ? body.weakSubjects.filter((s: unknown) => typeof s === "string") : undefined,
    };

    // Ajuste sobre um rascunho anterior ("refaz priorizando X") — fluxo do preview
    const isAdjust =
      typeof body.adjustInstruction === "string" &&
      body.adjustInstruction.trim() &&
      body.previousDraft &&
      Array.isArray(body.previousDraft.subjects);
    const adjust: StudyPlanAdjust | undefined = isAdjust
      ? { instruction: body.adjustInstruction.trim(), previousPlan: body.previousDraft as GeneratedStudyPlan }
      : undefined;

    // Geração por IA
    const { plan: generated, inputTokens, outputTokens } = await generateStudyPlan(input, adjust);

    // Ordena matérias conforme o ciclo sugerido
    const order = (generated.cycleOrder ?? []).map((n) => n.toLowerCase());
    const orderedSubjects = [...generated.subjects].sort((a, b) => {
      const ia = order.indexOf(a.name.toLowerCase());
      const ib = order.indexOf(b.name.toLowerCase());
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    // Modo preview: devolve o rascunho SEM persistir — o wizard mostra, deixa
    // editar/ajustar e só então salva via POST /api/estudos/plan (draft).
    if (body.preview === true) {
      logAiUsage({
        userId,
        type: isAdjust ? "study_plan_adjust" : "study_plan_generate",
        inputTokens,
        outputTokens,
        metadata: { model: "gpt-4.1-nano", preview: true },
      }).catch(() => {});

      return NextResponse.json({
        draft: { ...generated, subjects: orderedSubjects },
        input,
      });
    }

    // Persiste plano + matérias + tópicos
    const created = await prisma.studyPlan.create({
      data: {
        userId,
        title: generated.title || input.goal,
        studentType: input.studentType,
        goal: input.goal,
        targetDate: input.targetDate ? new Date(input.targetDate) : null,
        organization: input.organization,
        origin: "ai",
        weeklyHours: input.weeklyHours,
        studyDays: input.studyDays.length ? JSON.stringify(input.studyDays) : null,
        level: input.level,
        strategy: generated.strategy || null,
        aiGenerationCount: 1,
        subjects: {
          create: orderedSubjects.map((s, i) => ({
            name: s.name,
            color: SUBJECT_COLORS[i % SUBJECT_COLORS.length],
            weight: s.weight,
            difficulty: s.difficulty,
            position: i,
            topics: {
              create: (s.topics ?? []).map((t, ti) => ({ name: t, position: ti })),
            },
          })),
        },
      },
      include: {
        subjects: { orderBy: { position: "asc" }, include: { topics: { orderBy: { position: "asc" } } } },
      },
    });

    logAiUsage({
      userId,
      type: "study_plan_generate",
      inputTokens,
      outputTokens,
      metadata: { model: "gpt-4.1-nano" },
    }).catch(() => {});

    return NextResponse.json({ plan: serializeStudyPlan(created) });
  } catch (error) {
    console.error("[Estudos] Erro ao gerar plano por IA:", error);
    const message = error instanceof Error ? error.message : "Falha ao gerar plano";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
