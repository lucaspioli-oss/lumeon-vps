import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { getServerYesterday } from "@/lib/server-date";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    // Busca o dia concluído mais recente (hoje ou ontem, para cobrir checkout pós-meia-noite)
    const existingDay = await prisma.day.findFirst({
      where: {
        userId: session.user.id,
        status: "completed",
        date: { gte: getServerYesterday() },
      },
      orderBy: { date: "desc" },
    });

    if (!existingDay) {
      return NextResponse.json({ error: "No completed day found" }, { status: 404 });
    }

    const date = existingDay.date;

    // Verifica se todos os hábitos foram completados (para saber se deve remover o bônus)
    const [habits, completions] = await Promise.all([
      prisma.habit.findMany({ where: { userId: session.user.id } }),
      prisma.completion.findMany({ where: { date, userId: session.user.id } }),
    ]);

    const allCompleted =
      habits.length > 0 && habits.every((h) => completions.some((c) => c.habitId === h.id));

    // Busca stats atual
    const currentStats = await prisma.userStats.findUnique({
      where: { userId: session.user.id },
    });

    if (currentStats) {
      const previousXp = currentStats.totalXp;

      // Remove o bônus de XP/coins se todos os hábitos foram completados
      const bonusXp = allCompleted ? REWARDS.ALL_HABITS_BONUS.xp : 0;
      const bonusCoins = allCompleted ? REWARDS.ALL_HABITS_BONUS.coins : 0;
      const newXp = Math.max(0, previousXp - bonusXp);
      const newCoins = Math.max(0, currentStats.totalCoins - bonusCoins);

      const { level, title } = calculateLevel(newXp);

      await prisma.userStats.update({
        where: { userId: session.user.id },
        data: {
          totalXp: newXp,
          totalCoins: newCoins,
          level,
          title,
        },
      });
    }

    // Volta o dia para o estado ativo (remove o checkout)
    const day = await prisma.day.update({
      where: { id: existingDay.id },
      data: {
        checkOutAt: null,
        status: "active",
      },
    });

    return NextResponse.json({ day });
  } catch (error) {
    console.error("Error undoing checkout:", error);
    return NextResponse.json({ error: "Failed to undo checkout" }, { status: 500 });
  }
}
