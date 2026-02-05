import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");

    let whereClause: any = { userId: session.user.id };
    if (date) {
      whereClause.date = date;
    }

    const meals = await prisma.meal.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(meals);
  } catch (error) {
    console.error("Error fetching meals:", error);
    return NextResponse.json({ error: "Failed to fetch meals" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { date, type, quality, time, note } = body;

    if (!date || !type || !quality) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const meal = await prisma.meal.create({
      data: {
        date,
        type,
        quality,
        time,
        note,
        userId: session.user.id,
      },
    });

    const currentStats = await prisma.userStats.findUnique({
      where: { userId: session.user.id },
    });
    const previousXp = currentStats?.totalXp ?? 0;
    const newXp = previousXp + REWARDS.MEAL_REGISTER.xp;
    const { level, title } = calculateLevel(newXp);

    await prisma.userStats.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        totalXp: REWARDS.MEAL_REGISTER.xp,
        totalCoins: REWARDS.MEAL_REGISTER.coins,
        globalStreak: 0,
        level,
        title,
      },
      update: {
        totalXp: { increment: REWARDS.MEAL_REGISTER.xp },
        totalCoins: { increment: REWARDS.MEAL_REGISTER.coins },
        level,
        title,
      },
    });

    return NextResponse.json({
      meal,
      xp: REWARDS.MEAL_REGISTER.xp,
      coins: REWARDS.MEAL_REGISTER.coins,
    });
  } catch (error) {
    console.error("Error creating meal:", error);
    return NextResponse.json({ error: "Failed to create meal" }, { status: 500 });
  }
}
