import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// GET — get cardio stats
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    // Calculate Monday of current week (ISO week: Mon-Sun)
    const now = new Date();
    const dow = now.getDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset);
    monday.setHours(0, 0, 0, 0);
    const mondayStr = monday.toISOString().split("T")[0];

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 7);
    const sundayStr = sunday.toISOString().split("T")[0];

    const completedWhere = { userId, status: "completed" as const };

    // Run all queries in parallel for efficiency
    const [
      totalSessions,
      totalDistanceAgg,
      weekDistanceAgg,
      weekSessions,
      avgPaceAgg,
      bestPaceAgg,
      totalDurationAgg,
      lastSession,
    ] = await Promise.all([
      // Total completed sessions
      prisma.cardioSession.count({
        where: completedWhere,
      }),

      // Total distance (all time)
      prisma.cardioSession.aggregate({
        where: completedWhere,
        _sum: { distanceMeters: true },
      }),

      // Week distance
      prisma.cardioSession.aggregate({
        where: {
          ...completedWhere,
          date: { gte: mondayStr, lt: sundayStr },
        },
        _sum: { distanceMeters: true },
      }),

      // Week sessions count
      prisma.cardioSession.count({
        where: {
          ...completedWhere,
          date: { gte: mondayStr, lt: sundayStr },
        },
      }),

      // Average pace across all completed sessions (that have pace data)
      prisma.cardioSession.aggregate({
        where: {
          ...completedWhere,
          avgPaceSec: { not: null },
        },
        _avg: { avgPaceSec: true },
      }),

      // Best pace (minimum avgPaceSec = fastest)
      prisma.cardioSession.aggregate({
        where: {
          ...completedWhere,
          avgPaceSec: { not: null },
        },
        _min: { avgPaceSec: true },
      }),

      // Total duration
      prisma.cardioSession.aggregate({
        where: completedWhere,
        _sum: { durationSec: true },
      }),

      // Last session date
      prisma.cardioSession.findFirst({
        where: completedWhere,
        orderBy: { startedAt: "desc" },
        select: { date: true },
      }),
    ]);

    return NextResponse.json({
      totalSessions,
      totalDistanceM: totalDistanceAgg._sum.distanceMeters ?? 0,
      weekDistanceM: weekDistanceAgg._sum.distanceMeters ?? 0,
      weekSessions,
      avgPaceSec: avgPaceAgg._avg.avgPaceSec
        ? Math.round(avgPaceAgg._avg.avgPaceSec)
        : null,
      bestPaceSec: bestPaceAgg._min.avgPaceSec ?? null,
      totalDurationSec: totalDurationAgg._sum.durationSec ?? 0,
      lastRunDate: lastSession?.date ?? null,
    });
  } catch (error) {
    console.error("[Cardio] Error fetching stats:", error);
    return NextResponse.json({ error: "Failed to load stats" }, { status: 500 });
  }
}
