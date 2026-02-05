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
    const period = searchParams.get("period") || "week"; // week, month

    const now = new Date();
    let startDate: Date;

    switch (period) {
      case "week":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
        break;
      case "month":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
        break;
      default:
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    }

    const startDateStr = startDate.toISOString().split("T")[0];

    const meals = await prisma.meal.findMany({
      where: {
        userId: session.user.id,
        date: {
          gte: startDateStr,
        },
      },
      orderBy: {
        date: "asc",
      },
    });

    // Group by date
    const dailyData = new Map<string, {
      date: string;
      breakfast: boolean;
      lunch: boolean;
      dinner: boolean;
      snack: boolean;
      total: number;
      healthy: number;
      ok: number;
      heavy: number;
    }>();

    meals.forEach((meal) => {
      const existing = dailyData.get(meal.date) || {
        date: meal.date,
        breakfast: false,
        lunch: false,
        dinner: false,
        snack: false,
        total: 0,
        healthy: 0,
        ok: 0,
        heavy: 0,
      };

      if (meal.type === "breakfast") existing.breakfast = true;
      if (meal.type === "lunch") existing.lunch = true;
      if (meal.type === "dinner") existing.dinner = true;
      if (meal.type === "snack") existing.snack = true;

      existing.total++;
      if (meal.quality === "healthy") existing.healthy++;
      if (meal.quality === "ok") existing.ok++;
      if (meal.quality === "heavy") existing.heavy++;

      dailyData.set(meal.date, existing);
    });

    const chartData = Array.from(dailyData.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    // Type breakdown
    const typeBreakdown = {
      breakfast: meals.filter((m) => m.type === "breakfast").length,
      lunch: meals.filter((m) => m.type === "lunch").length,
      dinner: meals.filter((m) => m.type === "dinner").length,
      snack: meals.filter((m) => m.type === "snack").length,
    };

    // Quality breakdown
    const qualityBreakdown = {
      healthy: meals.filter((m) => m.quality === "healthy").length,
      ok: meals.filter((m) => m.quality === "ok").length,
      heavy: meals.filter((m) => m.quality === "heavy").length,
    };

    // Streak calculation (consecutive days with at least 1 meal)
    let currentStreak = 0;
    const sortedDates = Array.from(dailyData.keys()).sort().reverse();

    for (let i = 0; i < sortedDates.length; i++) {
      const currentDate = new Date(sortedDates[i]);
      const expectedDate = new Date(now);
      expectedDate.setDate(expectedDate.getDate() - i);

      if (currentDate.toISOString().split("T")[0] === expectedDate.toISOString().split("T")[0]) {
        currentStreak++;
      } else {
        break;
      }
    }

    // Average meals per day
    const totalDays = dailyData.size || 1;
    const avgMealsPerDay = meals.length / totalDays;

    return NextResponse.json({
      chartData,
      typeBreakdown,
      qualityBreakdown,
      currentStreak,
      avgMealsPerDay: Math.round(avgMealsPerDay * 10) / 10,
      totalMeals: meals.length,
    });
  } catch (error) {
    console.error("Error fetching meal analytics:", error);
    return NextResponse.json({ error: "Failed to fetch analytics" }, { status: 500 });
  }
}
