import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeStudyPlan } from "@/server/estudos/serialize";
import { resolveSubjectCover } from "@/server/estudos/cover";
import type { StudentType, PlanOrganization, PlanLevel, WeekDay } from "@/types/estudos";
import { requireActivePlan } from "@/lib/require-plan";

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
          include: {
            topics: { orderBy: { position: "asc" } },
            // Necessário p/ serializeSubject preencher moodleCourseId/moodleConnectionId
            // (fallback isMoodle do app). Sem isto saem null mesmo em matéria Moodle.
            moodleCourse: { select: { moodleCourseId: true, connectionId: true } },
            // Idem p/ coverUrl: sem o include, toda matéria sairia sem capa.
            cover: { select: { url: true } },
          },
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

const SUBJECT_COLORS = ["#8B5CF6", "#00E5FF", "#FF2E9F", "#34D399", "#FBBF24", "#F87171", "#60A5FA", "#A78BFA"];

interface DraftSubject {
  name: string;
  color?: string | null;
  weight?: number;
  difficulty?: number;
  topics?: string[];
}

/** Sanitiza matérias vindas do draft do wizard (preview IA editado pelo usuário). */
function parseDraftSubjects(raw: unknown): DraftSubject[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
    .filter((s) => typeof s.name === "string" && (s.name as string).trim())
    .map((s) => ({
      name: (s.name as string).trim().slice(0, 120),
      color: typeof s.color === "string" ? s.color : null,
      weight: Math.min(5, Math.max(1, Math.round(Number(s.weight) || 3))),
      difficulty: Math.min(5, Math.max(1, Math.round(Number(s.difficulty) || 3))),
      topics: Array.isArray(s.topics)
        ? (s.topics as unknown[])
            .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
            .map((t) => t.trim().slice(0, 200))
            .slice(0, 30)
        : [],
    }))
    .slice(0, 20);
}

// POST — cria um plano de estudos (manual, ou a partir do draft editado do
// preview do wizard IA — campo `subjects` aninhado + `strategy`).
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    const body = await request.json();
    const { title, studentType, goal, targetDate, organization, weeklyHours, studyDays, level, strategy, origin } = body;

    if (!title || typeof title !== "string" || title.trim().length === 0) {
      return NextResponse.json({ error: "Título do plano é obrigatório" }, { status: 400 });
    }

    const type: StudentType = STUDENT_TYPES.includes(studentType) ? studentType : "livre";
    const org: PlanOrganization = ORGS.includes(organization) ? organization : "cycle";
    const lvl: PlanLevel | null = LEVELS.includes(level) ? level : null;
    const days: WeekDay[] | null = Array.isArray(studyDays)
      ? studyDays.filter((d: unknown): d is WeekDay => typeof d === "string" && WEEK_DAYS.includes(d as WeekDay))
      : null;
    const draftSubjects = parseDraftSubjects(body.subjects);

    const plan = await prisma.studyPlan.create({
      data: {
        userId,
        title: title.trim(),
        studentType: type,
        goal: typeof goal === "string" && goal.trim() ? goal.trim() : null,
        targetDate: targetDate ? new Date(targetDate) : null,
        organization: org,
        origin: origin === "ai" && draftSubjects.length ? "ai" : "manual",
        weeklyHours: typeof weeklyHours === "number" && weeklyHours > 0 ? weeklyHours : null,
        studyDays: days ? JSON.stringify(days) : null,
        level: lvl,
        strategy: typeof strategy === "string" && strategy.trim() ? strategy.trim() : null,
        ...(origin === "ai" && draftSubjects.length ? { aiGenerationCount: 1 } : {}),
        ...(draftSubjects.length
          ? {
              subjects: {
                create: draftSubjects.map((s, i) => ({
                  name: s.name,
                  color: s.color ?? SUBJECT_COLORS[i % SUBJECT_COLORS.length],
                  weight: s.weight ?? 3,
                  difficulty: s.difficulty ?? 3,
                  position: i,
                  topics: {
                    create: (s.topics ?? []).map((t, ti) => ({ name: t, position: ti })),
                  },
                })),
              },
            }
          : {}),
      },
      include: {
        subjects: {
          orderBy: { position: "asc" },
          include: { topics: { orderBy: { position: "asc" } }, cover: { select: { url: true } } },
        },
      },
    });

    // Capas das matérias recém-criadas (wizard): fora do request — a geração leva
    // 10–25s e o teto por conta segura um plano com muitas matérias.
    for (const s of plan.subjects) {
      void resolveSubjectCover(s.id).catch((err) => {
        console.error("[Estudos] resolveSubjectCover falhou:", err);
      });
    }

    return NextResponse.json({ plan: serializeStudyPlan(plan) });
  } catch (error) {
    console.error("[Estudos] Erro ao criar plano:", error);
    return NextResponse.json({ error: "Falha ao criar plano" }, { status: 500 });
  }
}
