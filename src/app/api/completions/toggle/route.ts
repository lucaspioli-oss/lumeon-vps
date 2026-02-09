import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { auth } from "@/lib/auth";
import { checkLevelUp, calculateLevel } from "@/lib/levels";
import { getServerDate } from "@/lib/server-date";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { habitId, date: clientDate, action } = body;

    const serverToday = getServerDate();
    const date = clientDate && /^\d{4}-\d{2}-\d{2}$/.test(clientDate) ? clientDate : serverToday;
    const isToday = date === serverToday;

    // Buscar hábito para saber a frequência diária
    const habit = await prisma.habit.findFirst({
      where: { id: habitId, userId: session.user.id },
      select: { dailyFrequency: true },
    });
    const freq = habit?.dailyFrequency ?? 1;

    const existing = await prisma.completion.findFirst({
      where: { habitId, date, userId: session.user.id },
    });

    const currentStats = await prisma.userStats.findUnique({
      where: { userId: session.user.id },
    });
    const previousXp = currentStats?.totalXp ?? 0;

    // Frequência simples (1): comportamento original — criar/deletar
    // With explicit action: "undo" always deletes, "increment" always creates
    const shouldDeleteSingle = action === "undo" ? !!existing : action === "increment" ? false : !!existing;
    if (freq <= 1) {
      if (shouldDeleteSingle) {
        await prisma.completion.delete({ where: { id: existing.id } });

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
          count: 0,
          dailyFrequency: freq,
          xp: isToday ? -REWARDS.HABIT_COMPLETE.xp : 0,
          coins: isToday ? -REWARDS.HABIT_COMPLETE.coins : 0,
          leveledUp: false,
        });
      } else {
        await prisma.completion.create({
          data: { habitId, date, count: 1, userId: session.user.id },
        });

        let levelUpInfo = { leveledUp: false, newLevel: 0, newTitle: "" };

        if (isToday) {
          const newXp = previousXp + REWARDS.HABIT_COMPLETE.xp;
          const { level, title } = calculateLevel(newXp);
          levelUpInfo = checkLevelUp(previousXp, newXp);
          await prisma.userStats.upsert({
            where: { userId: session.user.id },
            create: { userId: session.user.id, totalXp: REWARDS.HABIT_COMPLETE.xp, totalCoins: REWARDS.HABIT_COMPLETE.coins, globalStreak: 0, level, title },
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
          count: 1,
          dailyFrequency: freq,
          xp: isToday ? REWARDS.HABIT_COMPLETE.xp : 0,
          coins: isToday ? REWARDS.HABIT_COMPLETE.coins : 0,
          leveledUp: levelUpInfo.leveledUp,
          newLevel: levelUpInfo.newLevel,
          newTitle: levelUpInfo.newTitle,
        });
      }
    }

    // Multi-frequência (freq > 1)
    const currentCount = existing?.count ?? 0;

    // Decide direction: explicit action wins, otherwise fallback to old logic
    const shouldUndo = action === "undo"
      ? currentCount > 0  // only undo if there's something to undo
      : action === "increment"
        ? false
        : currentCount >= freq;

    if (shouldUndo) {
      // UNDO (decrement)
      if (currentCount <= 1) {
        await prisma.completion.delete({ where: { id: existing!.id } });
      } else {
        await prisma.completion.update({
          where: { id: existing!.id },
          data: { count: { decrement: 1 } },
        });
      }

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

      const newCount = currentCount - 1;
      return NextResponse.json({
        completed: newCount >= freq,
        count: newCount,
        dailyFrequency: freq,
        xp: isToday ? -REWARDS.HABIT_COMPLETE.xp : 0,
        coins: isToday ? -REWARDS.HABIT_COMPLETE.coins : 0,
        leveledUp: false,
      });
    } else {
      // Incrementar
      let newCount: number;
      if (!existing) {
        await prisma.completion.create({
          data: { habitId, date, count: 1, userId: session.user.id },
        });
        newCount = 1;
      } else {
        await prisma.completion.update({
          where: { id: existing.id },
          data: { count: { increment: 1 } },
        });
        newCount = currentCount + 1;
      }

      let levelUpInfo = { leveledUp: false, newLevel: 0, newTitle: "" };

      if (isToday) {
        const newXp = previousXp + REWARDS.HABIT_COMPLETE.xp;
        const { level, title } = calculateLevel(newXp);
        levelUpInfo = checkLevelUp(previousXp, newXp);
        await prisma.userStats.upsert({
          where: { userId: session.user.id },
          create: { userId: session.user.id, totalXp: REWARDS.HABIT_COMPLETE.xp, totalCoins: REWARDS.HABIT_COMPLETE.coins, globalStreak: 0, level, title },
          update: {
            totalXp: { increment: REWARDS.HABIT_COMPLETE.xp },
            totalCoins: { increment: REWARDS.HABIT_COMPLETE.coins },
            level,
            title,
          },
        });
      }

      return NextResponse.json({
        completed: newCount >= freq,
        count: newCount,
        dailyFrequency: freq,
        xp: isToday ? REWARDS.HABIT_COMPLETE.xp : 0,
        coins: isToday ? REWARDS.HABIT_COMPLETE.coins : 0,
        leveledUp: levelUpInfo.leveledUp,
        newLevel: levelUpInfo.newLevel,
        newTitle: levelUpInfo.newTitle,
      });
    }
  } catch (error) {
    console.error("Toggle error:", error);
    return NextResponse.json({ error: "Failed to toggle completion" }, { status: 500 });
  }
}
