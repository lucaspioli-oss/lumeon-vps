import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { auth } from "@/lib/auth";
import { checkLevelUp, calculateLevel } from "@/lib/levels";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { habitId, date } = body;

    // Verifica se a data é hoje
    const today = new Date().toISOString().split("T")[0];
    const isToday = date === today;

    const existing = await prisma.completion.findFirst({
      where: { habitId, date, userId: session.user.id },
    });

    // Busca stats atual para verificar level up
    const currentStats = await prisma.userStats.findUnique({
      where: { userId: session.user.id },
    });
    const previousXp = currentStats?.totalXp ?? 0;

    if (existing) {
      // Removendo completion
      await prisma.completion.delete({
        where: { id: existing.id },
      });

      // Só remove XP/coins se for de hoje
      if (isToday) {
        const newXp = Math.max(0, previousXp - REWARDS.HABIT_COMPLETE.xp);
        const { level, title } = calculateLevel(newXp);

        await prisma.userStats.upsert({
          where: { userId: session.user.id },
          create: { userId: session.user.id, totalXp: 0, totalCoins: 0, globalStreak: 0, level: 1, title: "Iniciante" },
          update: {
            totalXp: { decrement: REWARDS.HABIT_COMPLETE.xp },
            totalCoins: { decrement: REWARDS.HABIT_COMPLETE.coins },
            level,
            title,
          },
        });
      }

      return NextResponse.json({
        completed: false,
        xp: isToday ? -REWARDS.HABIT_COMPLETE.xp : 0,
        coins: isToday ? -REWARDS.HABIT_COMPLETE.coins : 0,
        leveledUp: false,
      });
    } else {
      // Adicionando completion
      await prisma.completion.create({
        data: { habitId, date, userId: session.user.id },
      });

      let levelUpInfo = { leveledUp: false, newLevel: 0, newTitle: "" };

      // Só dá XP/coins se for de hoje
      if (isToday) {
        const newXp = previousXp + REWARDS.HABIT_COMPLETE.xp;
        const { level, title } = calculateLevel(newXp);
        levelUpInfo = checkLevelUp(previousXp, newXp);

        await prisma.userStats.upsert({
          where: { userId: session.user.id },
          create: {
            userId: session.user.id,
            totalXp: REWARDS.HABIT_COMPLETE.xp,
            totalCoins: REWARDS.HABIT_COMPLETE.coins,
            globalStreak: 0,
            level,
            title,
          },
          update: {
            totalXp: { increment: REWARDS.HABIT_COMPLETE.xp },
            totalCoins: { increment: REWARDS.HABIT_COMPLETE.coins },
            level,
            title,
          },
        });
      }

      return NextResponse.json({
        completed: true,
        xp: isToday ? REWARDS.HABIT_COMPLETE.xp : 0,
        coins: isToday ? REWARDS.HABIT_COMPLETE.coins : 0,
        leveledUp: levelUpInfo.leveledUp,
        newLevel: levelUpInfo.newLevel,
        newTitle: levelUpInfo.newTitle,
      });
    }
  } catch (error) {
    return NextResponse.json({ error: "Failed to toggle completion" }, { status: 500 });
  }
}
