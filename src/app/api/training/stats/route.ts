import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// GET — get training statistics
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") || "week";

    // Calculate date range for the period
    const now = new Date();
    let periodStart: string;

    if (period === "week") {
      const dayOfWeek = now.getDay();
      const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(now);
      monday.setDate(now.getDate() + mondayOffset);
      monday.setHours(0, 0, 0, 0);
      periodStart = monday.toISOString().split("T")[0];
    } else if (period === "month") {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      periodStart = monthStart.toISOString().split("T")[0];
    } else {
      // "all" — use a very old date
      periodStart = "2000-01-01";
    }

    // Get ISO week start for weekSessions (always current week)
    const dayOfWeek = now.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const weekMonday = new Date(now);
    weekMonday.setDate(now.getDate() + mondayOffset);
    weekMonday.setHours(0, 0, 0, 0);
    const weekStart = weekMonday.toISOString().split("T")[0];
    const weekSunday = new Date(weekMonday);
    weekSunday.setDate(weekMonday.getDate() + 7);
    const weekEnd = weekSunday.toISOString().split("T")[0];

    // Total completed sessions in period
    const totalSessions = await prisma.workoutSession.count({
      where: {
        userId,
        status: "completed",
        date: { gte: periodStart },
      },
    });

    // Total sets in period
    const totalSets = await prisma.workoutSet.count({
      where: {
        session: {
          userId,
          status: "completed",
          date: { gte: periodStart },
        },
      },
    });

    // Total volume (sum of reps * weightKg) in period
    const setsForVolume = await prisma.workoutSet.findMany({
      where: {
        session: {
          userId,
          status: "completed",
          date: { gte: periodStart },
        },
        reps: { not: null },
        weightKg: { not: null },
      },
      select: { reps: true, weightKg: true },
    });
    const totalVolume = setsForVolume.reduce(
      (sum, s) => sum + (s.reps ?? 0) * (s.weightKg ?? 0),
      0
    );

    // Week sessions (current ISO week)
    const weekSessions = await prisma.workoutSession.count({
      where: {
        userId,
        status: "completed",
        date: { gte: weekStart, lt: weekEnd },
      },
    });

    // Current streak: consecutive weeks with 3+ sessions (going backwards)
    let currentStreak = 0;
    let checkWeekStart = new Date(weekMonday);

    // Check current week first — only count if 3+ done
    const currentWeekCount = weekSessions;
    if (currentWeekCount >= 3) {
      currentStreak = 1;
      checkWeekStart.setDate(checkWeekStart.getDate() - 7);

      // Check previous weeks
      for (let i = 0; i < 52; i++) {
        const wStart = checkWeekStart.toISOString().split("T")[0];
        const wEnd = new Date(checkWeekStart);
        wEnd.setDate(checkWeekStart.getDate() + 7);
        const wEndStr = wEnd.toISOString().split("T")[0];

        const count = await prisma.workoutSession.count({
          where: {
            userId,
            status: "completed",
            date: { gte: wStart, lt: wEndStr },
          },
        });

        if (count >= 3) {
          currentStreak++;
          checkWeekStart.setDate(checkWeekStart.getDate() - 7);
        } else {
          break;
        }
      }
    } else {
      // Current week not yet 3+, check if previous week had 3+ to show streak
      // (user may still be building this week)
      checkWeekStart.setDate(checkWeekStart.getDate() - 7);
      for (let i = 0; i < 52; i++) {
        const wStart = checkWeekStart.toISOString().split("T")[0];
        const wEnd = new Date(checkWeekStart);
        wEnd.setDate(checkWeekStart.getDate() + 7);
        const wEndStr = wEnd.toISOString().split("T")[0];

        const count = await prisma.workoutSession.count({
          where: {
            userId,
            status: "completed",
            date: { gte: wStart, lt: wEndStr },
          },
        });

        if (count >= 3) {
          currentStreak++;
          checkWeekStart.setDate(checkWeekStart.getDate() - 7);
        } else {
          break;
        }
      }
    }

    // Best exercise: most frequently done exercise name in period
    const exerciseCounts = await prisma.workoutSet.groupBy({
      by: ["exerciseName"],
      where: {
        session: {
          userId,
          status: "completed",
          date: { gte: periodStart },
        },
      },
      _count: { exerciseName: true },
      orderBy: { _count: { exerciseName: "desc" } },
      take: 1,
    });
    const bestExercise = exerciseCounts.length > 0 ? exerciseCounts[0].exerciseName : null;

    // Last workout date
    const lastSession = await prisma.workoutSession.findFirst({
      where: { userId, status: "completed" },
      orderBy: { finishedAt: "desc" },
      select: { date: true },
    });

    // Week goal from training plan (fallback to 4)
    const plan = await prisma.trainingPlan.findUnique({
      where: { userId },
      select: { frequency: true },
    });
    const weekGoal = plan?.frequency ?? 4;

    return NextResponse.json({
      totalSessions,
      totalSets,
      totalVolume: Math.round(totalVolume * 100) / 100,
      weekSessions,
      weekGoal,
      currentStreak,
      bestExercise,
      lastWorkoutDate: lastSession?.date || null,
    });
  } catch (error) {
    console.error("[Training] Error fetching stats:", error);
    return NextResponse.json({ error: "Failed to load stats" }, { status: 500 });
  }
}
