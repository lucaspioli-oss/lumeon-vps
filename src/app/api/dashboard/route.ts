import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { calculateLevel } from "@/lib/levels";

/**
 * Endpoint agregado para Dashboard (Home)
 * Retorna todos os dados necessários em uma única request
 * Reduz de ~10 requests para 1
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    if (!date) {
      return NextResponse.json({ error: "Date is required" }, { status: 400 });
    }

    const userId = session.user.id;
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const monthNum = String(month + 1).padStart(2, "0");
    const startDate = `${year}-${monthNum}-01`;
    const endDate = `${year}-${monthNum}-31`;

    // Buscar tudo em paralelo (Promise.all)
    const [stats, day, habits, completionsToday, completionsMonth] = await Promise.all([
      // 1. Stats
      prisma.userStats.findUnique({
        where: { userId },
      }).then(async (stats) => {
        if (!stats) {
          return await prisma.userStats.create({
            data: { 
              userId, 
              totalXp: 0, 
              totalCoins: 0, 
              globalStreak: 0,
              level: 1,
              title: "Iniciante"
            },
          });
        }
        // Recalcula nível
        const { level, title } = calculateLevel(stats.totalXp);
        if (stats.level !== level || stats.title !== title) {
          return await prisma.userStats.update({
            where: { userId },
            data: { level, title },
          });
        }
        return stats;
      }),

      // 2. Day
      prisma.day.findFirst({ 
        where: { date, userId } 
      }),

      // 3. Habits
      prisma.habit.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),

      // 4. Completions do dia
      prisma.completion.findMany({
        where: { date, userId },
      }),

      // 5. Completions do mês (para streak)
      prisma.completion.findMany({
        where: {
          userId,
          date: {
            gte: startDate,
            lte: endDate,
          },
        },
      }),
    ]);

    // Buscar TODAS as completions de uma vez para calcular streaks (otimização)
    const allCompletions = await prisma.completion.findMany({
      where: { userId },
      orderBy: { date: "desc" },
    });

    // Processar em memória (sem queries adicionais)
    const habitsWithProgress = habits.map((habit) => {
      const completedThisMonth = completionsMonth.filter(c => c.habitId === habit.id).length;
      const completedToday = completionsToday.some(c => c.habitId === habit.id);

      // Calcular streak do hábito
      const habitCompletions = allCompletions
        .filter(c => c.habitId === habit.id)
        .map(c => c.date)
        .sort((a, b) => b.localeCompare(a));

      let streak = 0;
      const today = new Date().toISOString().split("T")[0];

      if (habitCompletions.length > 0) {
        let expectedDate = today;
        for (const date of habitCompletions) {
          if (date === expectedDate) {
            streak++;
            const d = new Date(date);
            d.setDate(d.getDate() - 1);
            expectedDate = d.toISOString().split("T")[0];
          } else {
            break;
          }
        }
      }

      return {
        ...habit,
        completedThisMonth,
        completedToday,
        streak,
      };
    });

    return NextResponse.json({
      stats,
      day,
      habits: habitsWithProgress,
      completionsToday,
      completionsMonth,
    });
  } catch (error) {
    console.error("Dashboard API error:", error);
    return NextResponse.json({ error: "Failed to fetch dashboard data" }, { status: 500 });
  }
}
