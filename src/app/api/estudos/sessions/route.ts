import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { getLevelInfo, checkLevelUp } from "@/lib/levels";
import { scheduleReviewsForTopic } from "@/server/estudos/reviews";
import type { SessionKind } from "@/types/estudos";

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
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const body = await request.json();
    const { planId, subjectId, topicId, durationSec, kind, questionsTotal, questionsCorrect, notes } = body;

    const dur = typeof durationSec === "number" && durationSec > 0 ? Math.round(durationSec) : 0;
    if (dur < 30) {
      return NextResponse.json({ error: "Sessão muito curta para registrar" }, { status: 400 });
    }
    const sessionKind: SessionKind = KINDS.includes(kind) ? kind : "theory";

    // Valida ownership do que veio referenciado
    if (planId) {
      const plan = await prisma.studyPlan.findFirst({ where: { id: planId, userId }, select: { id: true } });
      if (!plan) return NextResponse.json({ error: "Plano não encontrado" }, { status: 404 });
    }
    if (topicId) {
      const topic = await prisma.studyTopic.findFirst({
        where: { id: topicId, subject: { plan: { userId } } },
        select: { id: true },
      });
      if (!topic) return NextResponse.json({ error: "Tópico não encontrado" }, { status: 404 });
    }

    const created = await prisma.studySession.create({
      data: {
        userId,
        planId: planId || null,
        subjectId: subjectId || null,
        topicId: topicId || null,
        durationSec: dur,
        kind: sessionKind,
        questionsTotal: typeof questionsTotal === "number" ? questionsTotal : null,
        questionsCorrect: typeof questionsCorrect === "number" ? questionsCorrect : null,
        notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
        status: "completed",
        finishedAt: new Date(),
      },
    });

    // Agenda revisões espaçadas se a sessão estava ligada a um tópico (Fase 3)
    if (topicId && sessionKind !== "review") {
      await scheduleReviewsForTopic(userId, topicId).catch(() => {});
    }

    // ---- XP / coins ----
    const xpEarned = REWARDS.STUDY_SESSION_COMPLETE.xp;
    const coinsEarned = REWARDS.STUDY_SESSION_COMPLETE.coins;

    const stats = await prisma.userStats.findUnique({ where: { userId } });
    const prevXp = stats?.totalXp ?? 0;
    const newXp = prevXp + xpEarned;
    const levelInfo = getLevelInfo(newXp);
    const levelUp = checkLevelUp(prevXp, newXp);

    await prisma.userStats.upsert({
      where: { userId },
      create: {
        userId,
        totalXp: xpEarned,
        totalCoins: coinsEarned,
        level: levelInfo.level,
        title: levelInfo.title,
        globalStreak: 0,
      },
      update: {
        totalXp: { increment: xpEarned },
        totalCoins: { increment: coinsEarned },
        level: levelInfo.level,
        title: levelInfo.title,
      },
    });

    logAudit({
      userId,
      action: "xp_earn",
      amount: xpEarned,
      field: "totalXp",
      before: prevXp,
      after: newXp,
      source: "estudos",
      detail: `Sessão de estudo (${Math.round(dur / 60)} min)`,
    }).catch(() => {});

    if (levelUp.leveledUp) {
      logAudit({
        userId,
        action: "level_up",
        amount: levelUp.newLevel,
        field: "level",
        before: stats?.level ?? 1,
        after: levelUp.newLevel,
        source: "estudos",
        detail: `Level ${levelUp.newLevel}: ${levelUp.newTitle}`,
        snapshot: true,
      }).catch(() => {});
    }

    const newBadges = await checkBadges(userId, "estudos");

    return NextResponse.json({
      session: { id: created.id },
      xp: xpEarned,
      coins: coinsEarned,
      leveledUp: levelUp.leveledUp,
      newLevel: levelUp.newLevel,
      newTitle: levelUp.newTitle,
      newBadges: newBadges.map((u) => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("[Estudos] Erro ao registrar sessão:", error);
    return NextResponse.json({ error: "Falha ao registrar sessão" }, { status: 500 });
  }
}
