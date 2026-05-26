import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// GET — estatísticas de estudo (tempo total, semana, por matéria, revisões de hoje)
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
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    const sessionWhere = { userId, ...(planId ? { planId } : {}) };

    const [agg, weekAgg, perSubject, reviewsDue] = await Promise.all([
      prisma.studySession.aggregate({
        where: sessionWhere,
        _sum: { durationSec: true },
        _count: true,
      }),
      prisma.studySession.aggregate({
        where: { ...sessionWhere, date: { gte: weekAgo } },
        _sum: { durationSec: true },
        _count: true,
      }),
      prisma.studySession.groupBy({
        by: ["subjectId"],
        where: { ...sessionWhere, subjectId: { not: null } },
        _sum: { durationSec: true },
      }),
      prisma.studyReview.count({
        where: { userId, status: "pending", scheduledFor: { lte: endOfToday } },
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

    return NextResponse.json({
      totalSeconds: agg._sum.durationSec ?? 0,
      totalSessions: agg._count ?? 0,
      weekSeconds: weekAgg._sum.durationSec ?? 0,
      weekSessions: weekAgg._count ?? 0,
      reviewsDueToday: reviewsDue,
      perSubject: perSubject
        .map((p) => ({
          subjectId: p.subjectId,
          name: p.subjectId ? subjectMap.get(p.subjectId)?.name ?? "—" : "—",
          color: p.subjectId ? subjectMap.get(p.subjectId)?.color ?? null : null,
          seconds: p._sum.durationSec ?? 0,
        }))
        .sort((a, b) => b.seconds - a.seconds),
    });
  } catch (error) {
    console.error("[Estudos] Erro ao carregar stats:", error);
    return NextResponse.json({ error: "Falha ao carregar estatísticas" }, { status: 500 });
  }
}
