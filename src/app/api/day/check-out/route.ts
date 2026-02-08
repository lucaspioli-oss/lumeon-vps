import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { auth } from "@/lib/auth";
import { checkLevelUp, calculateLevel } from "@/lib/levels";
import { getServerDate, getServerYesterday } from "@/lib/server-date";
import { getCheckOutMessage } from "@/lib/time-messages";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // SEGURANÇA: Ignora data do cliente, usa data do servidor
    const date = getServerDate();

    const [habits, completions] = await Promise.all([
      prisma.habit.findMany({ where: { userId: session.user.id } }),
      prisma.completion.findMany({ where: { date, userId: session.user.id } }),
    ]);

    const allCompleted =
      habits.length > 0 && habits.every((h) => {
        const completion = completions.find((c) => c.habitId === h.id);
        if (!completion) return false;
        return (completion.count ?? 1) >= (h.dailyFrequency ?? 1);
      });

    const yesterdayStr = getServerYesterday();
    const yesterdayDay = await prisma.day.findFirst({ 
      where: { date: yesterdayStr, userId: session.user.id } 
    });

    const currentStats = await prisma.userStats.findFirst({ 
      where: { userId: session.user.id } 
    });
    const previousXp = currentStats?.totalXp ?? 0;
    let newStreak = 1;

    if (yesterdayDay?.status === "completed") {
      newStreak = (currentStats?.globalStreak ?? 0) + 1;
    }

    const existingDay = await prisma.day.findFirst({
      where: { date, userId: session.user.id }
    });

    const day = await prisma.day.update({
      where: { id: existingDay!.id },
      data: {
        checkOutAt: new Date(),
        status: "completed",
      },
    });

    // Calcula novo XP e level
    const bonusXp = allCompleted ? REWARDS.ALL_HABITS_BONUS.xp : 0;
    const newXp = previousXp + bonusXp;
    const { level, title } = calculateLevel(newXp);
    const levelUpInfo = checkLevelUp(previousXp, newXp);

    await prisma.userStats.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        totalXp: bonusXp,
        totalCoins: allCompleted ? REWARDS.ALL_HABITS_BONUS.coins : 0,
        globalStreak: newStreak,
        level,
        title,
      },
      update: {
        globalStreak: newStreak,
        level,
        title,
        ...(allCompleted && {
          totalXp: { increment: REWARDS.ALL_HABITS_BONUS.xp },
          totalCoins: { increment: REWARDS.ALL_HABITS_BONUS.coins },
        }),
      },
    });

    // Gera mensagem baseada no horário configurado vs horário real
    const settings = await prisma.settings.findUnique({
      where: { userId: session.user.id },
    });
    const checkOutTime = settings?.checkOutTime || "22:00";
    const now = new Date();
    const timeMessage = getCheckOutMessage(now, checkOutTime, allCompleted);

    return NextResponse.json({
      day,
      allCompleted,
      streak: newStreak,
      leveledUp: levelUpInfo.leveledUp,
      newLevel: levelUpInfo.newLevel,
      newTitle: levelUpInfo.newTitle,
      timeMessage,
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to check out" }, { status: 500 });
  }
}
