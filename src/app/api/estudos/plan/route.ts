import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeStudyPlan } from "@/server/estudos/serialize";
import type { StudentType, PlanOrganization, PlanLevel, WeekDay } from "@/types/estudos";

const STUDENT_TYPES: StudentType[] = ["vestibular", "concurso", "faculdade", "escola", "livre"];
const ORGS: PlanOrganization[] = ["cycle", "weekly"];
const LEVELS: PlanLevel[] = ["scratch", "reviewing", "final_stretch"];
const WEEK_DAYS: WeekDay[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

// GET — lista os planos do usuário (com matérias e tópicos)
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const plans = await prisma.studyPlan.findMany({
      where: { userId: session.user.id, status: { not: "archived" } },
      include: {
        subjects: {
          orderBy: { position: "asc" },
          include: { topics: { orderBy: { position: "asc" } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ plans: plans.map(serializeStudyPlan) });
  } catch (error) {
    console.error("[Estudos] Erro ao listar planos:", error);
    return NextResponse.json({ error: "Falha ao carregar planos" }, { status: 500 });
  }
}

// POST — cria um plano de estudos manual
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const body = await request.json();
    const { title, studentType, goal, targetDate, organization, weeklyHours, studyDays, level } = body;

    if (!title || typeof title !== "string" || title.trim().length === 0) {
      return NextResponse.json({ error: "Título do plano é obrigatório" }, { status: 400 });
    }

    const type: StudentType = STUDENT_TYPES.includes(studentType) ? studentType : "livre";
    const org: PlanOrganization = ORGS.includes(organization) ? organization : "cycle";
    const lvl: PlanLevel | null = LEVELS.includes(level) ? level : null;
    const days: WeekDay[] | null = Array.isArray(studyDays)
      ? studyDays.filter((d: unknown): d is WeekDay => typeof d === "string" && WEEK_DAYS.includes(d as WeekDay))
      : null;

    const plan = await prisma.studyPlan.create({
      data: {
        userId,
        title: title.trim(),
        studentType: type,
        goal: typeof goal === "string" && goal.trim() ? goal.trim() : null,
        targetDate: targetDate ? new Date(targetDate) : null,
        organization: org,
        origin: "manual",
        weeklyHours: typeof weeklyHours === "number" && weeklyHours > 0 ? weeklyHours : null,
        studyDays: days ? JSON.stringify(days) : null,
        level: lvl,
      },
      include: {
        subjects: {
          orderBy: { position: "asc" },
          include: { topics: { orderBy: { position: "asc" } } },
        },
      },
    });

    return NextResponse.json({ plan: serializeStudyPlan(plan) });
  } catch (error) {
    console.error("[Estudos] Erro ao criar plano:", error);
    return NextResponse.json({ error: "Falha ao criar plano" }, { status: 500 });
  }
}
