import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { startOfWeekBrt, computeStreakDays, computeStudyQueue } from "@/server/estudos/cycle-core";

// GET — estatísticas de estudo: tempo total, semana (calendário BRT), streak,
// meta semanal, % de acerto por matéria, revisões devidas e a fila do ciclo
// (sugestão de "o que estudar agora").
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { searchParams } = new URL(request.url);
    const planId = searchParams.get("planId");

    const now = new Date();
    const weekStart = startOfWeekBrt(now);
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const streakWindow = new Date(now);
    streakWindow.setDate(streakWindow.getDate() - 120);

    const sessionWhere = { userId, ...(planId ? { planId } : {}) };

    const [agg, weekAgg, perSubject, weekPerSubject, reviewsDue, reviewsOverdue, streakSessions, plan] =
      await Promise.all([
        prisma.studySession.aggregate({
          where: sessionWhere,
          _sum: { durationSec: true },
          _count: true,
        }),
        prisma.studySession.aggregate({
          where: { ...sessionWhere, date: { gte: weekStart } },
          _sum: { durationSec: true },
          _count: true,
        }),
        prisma.studySession.groupBy({
          by: ["subjectId"],
          where: { ...sessionWhere, subjectId: { not: null } },
          _sum: { durationSec: true, questionsTotal: true, questionsCorrect: true },
        }),
        prisma.studySession.groupBy({
          by: ["subjectId"],
          where: { ...sessionWhere, subjectId: { not: null }, date: { gte: weekStart } },
          _sum: { durationSec: true },
        }),
        prisma.studyReview.count({
          where: { userId, status: "pending", scheduledFor: { lte: endOfToday } },
        }),
        prisma.studyReview.count({
          where: { userId, status: "pending", scheduledFor: { lt: startOfToday } },
        }),
        prisma.studySession.findMany({
          where: { userId, date: { gte: streakWindow } },
          select: { date: true },
        }),
        // Plano de referência para meta semanal e fila do ciclo
        prisma.studyPlan.findFirst({
          where: { userId, status: "active", ...(planId ? { id: planId } : {}) },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            weeklyHours: true,
            subjects: {
              orderBy: { position: "asc" },
              select: { id: true, name: true, color: true, weight: true, position: true },
            },
          },
        }),
      ]);

    // Resolve nomes das matérias para o breakdown
    const subjectIds = perSubject.map((p) => p.subjectId).filter((id): id is string => !!id);
    const subjects = subjectIds.length
      ? await prisma.studySubject.findMany({
          where: { id: { in: subjectIds } },
          select: { id: true, name: true, color: true },
        })
      : [];
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));

    // Fila do ciclo: o que estudar agora (matérias do plano + tempo da semana)
    const weekSecMap = new Map(
      weekPerSubject.map((p) => [p.subjectId, p._sum.durationSec ?? 0]),
    );
    const queue = plan
      ? computeStudyQueue(
          plan.subjects.map((s) => ({
            id: s.id,
            name: s.name,
            color: s.color,
            weight: s.weight,
            position: s.position,
            weekSeconds: weekSecMap.get(s.id) ?? 0,
          })),
        )
      : [];

    return NextResponse.json({
      totalSeconds: agg._sum.durationSec ?? 0,
      totalSessions: agg._count ?? 0,
      weekSeconds: weekAgg._sum.durationSec ?? 0,
      weekSessions: weekAgg._count ?? 0,
      streakDays: computeStreakDays(streakSessions.map((s) => s.date), now),
      weeklyGoalHours: plan?.weeklyHours ?? null,
      reviewsDueToday: reviewsDue,
      reviewsOverdue,
      planId: plan?.id ?? null,
      suggestion: queue[0] ?? null,
      queue: queue.slice(0, 4),
      perSubject: perSubject
        .map((p) => {
          const qt = p._sum.questionsTotal ?? 0;
          const qc = p._sum.questionsCorrect ?? 0;
          return {
            subjectId: p.subjectId,
            name: p.subjectId ? subjectMap.get(p.subjectId)?.name ?? "—" : "—",
            color: p.subjectId ? subjectMap.get(p.subjectId)?.color ?? null : null,
            seconds: p._sum.durationSec ?? 0,
            questionsTotal: qt,
            questionsCorrect: qc,
            accuracyPct: qt > 0 ? Math.round((qc / qt) * 100) : null,
          };
        })
        .sort((a, b) => b.seconds - a.seconds),
    });
  } catch (error) {
    console.error("[Estudos] Erro ao carregar stats:", error);
    return NextResponse.json({ error: "Falha ao carregar estatísticas" }, { status: 500 });
  }
}
