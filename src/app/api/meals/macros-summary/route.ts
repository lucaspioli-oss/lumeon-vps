import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getActiveDate } from "@/lib/server-date";
import { format, subDays } from "date-fns";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dateParam = request.nextUrl.searchParams.get("date");
    const today = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : await getActiveDate(session.user.id);
    const userId = session.user.id;

    // Fetch meals for the target date
    const todayMeals = await prisma.meal.findMany({
      where: { userId, date: today },
      select: {
        type: true,
        caloriesKcal: true,
        proteinG: true,
        carbsG: true,
        fatG: true,
      },
    });

    // Today totals
    const todayTotals = {
      caloriesKcal: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
    };

    const byMealTypeToday: Record<string, typeof todayTotals> = {
      breakfast: { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
      lunch: { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
      dinner: { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
      snack: { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
    };

    for (const meal of todayMeals) {
      if (meal.caloriesKcal != null || meal.proteinG != null || meal.carbsG != null || meal.fatG != null) {
        const kcal = meal.caloriesKcal || 0;
        const prot = meal.proteinG || 0;
        const carbs = meal.carbsG || 0;
        const fat = meal.fatG || 0;

        todayTotals.caloriesKcal += kcal;
        todayTotals.proteinG += prot;
        todayTotals.carbsG += carbs;
        todayTotals.fatG += fat;

        if (byMealTypeToday[meal.type]) {
          byMealTypeToday[meal.type].caloriesKcal += kcal;
          byMealTypeToday[meal.type].proteinG += prot;
          byMealTypeToday[meal.type].carbsG += carbs;
          byMealTypeToday[meal.type].fatG += fat;
        }
      }
    }

    // Round totals
    todayTotals.caloriesKcal = Math.round(todayTotals.caloriesKcal);
    todayTotals.proteinG = Math.round(todayTotals.proteinG * 10) / 10;
    todayTotals.carbsG = Math.round(todayTotals.carbsG * 10) / 10;
    todayTotals.fatG = Math.round(todayTotals.fatG * 10) / 10;

    for (const key of Object.keys(byMealTypeToday)) {
      byMealTypeToday[key].caloriesKcal = Math.round(byMealTypeToday[key].caloriesKcal);
      byMealTypeToday[key].proteinG = Math.round(byMealTypeToday[key].proteinG * 10) / 10;
      byMealTypeToday[key].carbsG = Math.round(byMealTypeToday[key].carbsG * 10) / 10;
      byMealTypeToday[key].fatG = Math.round(byMealTypeToday[key].fatG * 10) / 10;
    }

    // Last 7 days (relative to target date)
    const baseDate = new Date(today + "T12:00:00");
    const dates: string[] = [];
    for (let i = 6; i >= 0; i--) {
      dates.push(format(subDays(baseDate, i), "yyyy-MM-dd"));
    }

    const last7DaysMeals = await prisma.meal.findMany({
      where: {
        userId,
        date: { in: dates },
        OR: [
          { caloriesKcal: { not: null } },
          { proteinG: { not: null } },
          { carbsG: { not: null } },
          { fatG: { not: null } },
        ],
      },
      select: {
        date: true,
        caloriesKcal: true,
        proteinG: true,
        carbsG: true,
        fatG: true,
      },
    });

    // Group by date
    const byDate: Record<string, { caloriesKcal: number; proteinG: number; carbsG: number; fatG: number }> = {};
    for (const d of dates) {
      byDate[d] = { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
    }

    for (const meal of last7DaysMeals) {
      if (byDate[meal.date]) {
        byDate[meal.date].caloriesKcal += meal.caloriesKcal || 0;
        byDate[meal.date].proteinG += meal.proteinG || 0;
        byDate[meal.date].carbsG += meal.carbsG || 0;
        byDate[meal.date].fatG += meal.fatG || 0;
      }
    }

    const last7Days = dates.map((d) => ({
      date: d,
      caloriesKcal: Math.round(byDate[d].caloriesKcal),
      proteinG: Math.round(byDate[d].proteinG * 10) / 10,
      carbsG: Math.round(byDate[d].carbsG * 10) / 10,
      fatG: Math.round(byDate[d].fatG * 10) / 10,
    }));

    // Check if there's any macros data at all
    const hasMacrosData = todayTotals.caloriesKcal > 0 || last7DaysMeals.length > 0;

    return NextResponse.json({
      todayTotals,
      byMealTypeToday,
      last7Days,
      hasMacrosData,
    });
  } catch (error) {
    console.error("Error fetching macros summary:", error);
    return NextResponse.json({ error: "Failed to fetch macros summary" }, { status: 500 });
  }
}
