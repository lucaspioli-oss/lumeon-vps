import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") || "week";

    const now = new Date();
    const days = period === "month" ? 30 : 7;
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);
    const startDateStr = startDate.toISOString().split("T")[0];

    const [waterRecords, settings] = await Promise.all([
      prisma.waterIntake.findMany({
        where: {
          userId: session.user.id,
          date: { gte: startDateStr },
        },
        orderBy: { date: "asc" },
      }),
      prisma.settings.findUnique({
        where: { userId: session.user.id },
        select: { waterGoalMl: true },
      }),
    ]);

    const goalMl = settings?.waterGoalMl || 2500;

    const dailyData = waterRecords.map((r) => ({
      date: r.date,
      milliliters: r.milliliters,
      goalReached: r.goalReached,
    }));

    const totalMl = waterRecords.reduce((sum, r) => sum + r.milliliters, 0);
    const daysTracked = waterRecords.filter((r) => r.milliliters > 0).length;
    const daysGoalReached = waterRecords.filter((r) => r.goalReached).length;
    const avgMlPerDay = days > 0 ? Math.round(totalMl / days) : 0;

    let bestDay: { date: string; milliliters: number } | null = null;
    if (waterRecords.length > 0) {
      const best = waterRecords.reduce((max, r) =>
        r.milliliters > max.milliliters ? r : max
      );
      bestDay = { date: best.date, milliliters: best.milliliters };
    }

    const goalReachedRate = days > 0 ? Math.round((daysGoalReached / days) * 100) : 0;

    return NextResponse.json({
      dailyData,
      totalMl,
      avgMlPerDay,
      daysTracked,
      daysGoalReached,
      goalMl,
      bestDay,
      goalReachedRate,
      periodDays: days,
    });
  } catch (error) {
    console.error("Error fetching water analytics:", error);
    return NextResponse.json(
      { error: "Failed to fetch water analytics" },
      { status: 500 }
    );
  }
}
