import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getTodayString } from "@/lib/utils";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date") || getTodayString();

    const meals = await prisma.meal.findMany({
      where: {
        userId: session.user.id,
        date,
      },
    });

    const mealsToday = meals.length;
    const healthyCount = meals.filter((m) => m.quality === "healthy").length;
    const okCount = meals.filter((m) => m.quality === "ok").length;
    const heavyCount = meals.filter((m) => m.quality === "heavy").length;

    return NextResponse.json({
      mealsToday,
      healthyCount,
      okCount,
      heavyCount,
    });
  } catch (error) {
    console.error("Error fetching meal summary:", error);
    return NextResponse.json({ error: "Failed to fetch summary" }, { status: 500 });
  }
}
