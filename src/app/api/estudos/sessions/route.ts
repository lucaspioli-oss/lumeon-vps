import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordStudySession } from "@/server/estudos/record-session";
import type { SessionKind } from "@/types/estudos";
import { requireActivePlan } from "@/lib/require-plan";

const KINDS: SessionKind[] = ["theory", "exercises", "review", "simulation"];

// GET — lista sessões de estudo do usuário (mais recentes primeiro)
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const planId = searchParams.get("planId");

    const sessions = await prisma.studySession.findMany({
      where: {
        userId: session.user.id,
        ...(planId ? { planId } : {}),
      },
      include: {
        subject: { select: { name: true, color: true } },
        topic: { select: { name: true } },
      },
      orderBy: { date: "desc" },
      take: 60,
    });

    return NextResponse.json({
      sessions: sessions.map((s) => ({
        id: s.id,
        planId: s.planId,
        subjectId: s.subjectId,
        subjectName: s.subject?.name ?? null,
        subjectColor: s.subject?.color ?? null,
        topicId: s.topicId,
        topicName: s.topic?.name ?? null,
        date: s.date.toISOString(),
        durationSec: s.durationSec,
        kind: s.kind,
        questionsTotal: s.questionsTotal,
        questionsCorrect: s.questionsCorrect,
        notes: s.notes,
      })),
    });
  } catch (error) {
    console.error("[Estudos] Erro ao listar sessões:", error);
    return NextResponse.json({ error: "Falha ao carregar sessões" }, { status: 500 });
  }
}

// POST — registra uma sessão de estudo concluída e concede XP/coins
export async function POST(request: NextRequest) {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;
    const userId = session.user.id;

    const body = await request.json();
    const { planId, subjectId, topicId, durationSec, kind, questionsTotal, questionsCorrect, notes } = body;

    const dur = typeof durationSec === "number" && durationSec > 0 ? Math.round(durationSec) : 0;
    if (dur < 30) {
      return NextResponse.json({ error: "Sessão muito curta para registrar" }, { status: 400 });
    }
    const sessionKind: SessionKind = KINDS.includes(kind) ? kind : "theory";

    // Valida ownership do que veio referenciado
    let planWeeklyHours: number | null = null;
    if (planId) {
      const plan = await prisma.studyPlan.findFirst({
        where: { id: planId, userId },
        select: { id: true, weeklyHours: true },
      });
      if (!plan) return NextResponse.json({ error: "Plano não encontrado" }, { status: 404 });
      planWeeklyHours = plan.weeklyHours;
    }
    if (topicId) {
      const topic = await prisma.studyTopic.findFirst({
        where: { id: topicId, subject: { plan: { userId } } },
        select: { id: true },
      });
      if (!topic) return NextResponse.json({ error: "Tópico não encontrado" }, { status: 404 });
    }

    // Toda a regra de negócio (revisões, XP proporcional, meta semanal, badges)
    // vive em recordStudySession — compartilhada com o bot do WhatsApp.
    const result = await recordStudySession({
      userId,
      planId: planId || null,
      subjectId: subjectId || null,
      topicId: topicId || null,
      durationSec: dur,
      kind: sessionKind,
      questionsTotal: typeof questionsTotal === "number" ? questionsTotal : null,
      questionsCorrect: typeof questionsCorrect === "number" ? questionsCorrect : null,
      notes: typeof notes === "string" ? notes : null,
      planWeeklyHours,
    });

    return NextResponse.json({
      session: { id: result.sessionId },
      xp: result.xp,
      coins: result.coins,
      reviewScheduled: result.reviewScheduled,
      reviewCompleted: result.reviewCompleted,
      weekGoalReached: result.weekGoalReached,
      leveledUp: result.leveledUp,
      newLevel: result.newLevel,
      newTitle: result.newTitle,
      newBadges: result.newBadges.map((u) => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("[Estudos] Erro ao registrar sessão:", error);
    return NextResponse.json({ error: "Falha ao registrar sessão" }, { status: 500 });
  }
}
