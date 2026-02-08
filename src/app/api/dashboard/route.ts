import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { calculateLevel } from "@/lib/levels";
import { getServerDate, getServerYesterday, getServerNow } from "@/lib/server-date";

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

    // SEGURANÇA: Ignora data do cliente, usa data do servidor
    const date = getServerDate();

    const userId = session.user.id;
    const now = getServerNow();
    const year = now.getFullYear();
    const month = now.getMonth();
    const monthNum = String(month + 1).padStart(2, "0");
    const startDate = `${year}-${monthNum}-01`;
    const endDate = `${year}-${monthNum}-31`;

    // Calcular data de ontem (do servidor)
    const yesterdayStr = getServerYesterday();

    // Verifica se há um check-in ativo de dia anterior (reset automático à meia-noite)
    const previousActiveDay = await prisma.day.findFirst({
      where: {
        userId,
        status: "active",
        date: { lt: date }, // Dia anterior ainda ativo
      },
    });

    let missedCheckoutWarning: string | null = null;
    if (previousActiveDay) {
      // Reset automático: marca como "completed" sem check-out
      await prisma.day.update({
        where: { id: previousActiveDay.id },
        data: {
          status: "pending", // Reseta para pending (dia não foi concluído corretamente)
          checkOutAt: null,
        },
      });
      missedCheckoutWarning = `Você não fez check-out em ${previousActiveDay.date}`;
    }

    // Buscar tudo em paralelo (Promise.all)
    const [stats, day, habits, completionsToday, completionsMonth, tasksToday, tasksYesterday] = await Promise.all([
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

      // 6. Tarefas de hoje
      prisma.task.findMany({
        where: { userId, date },
        orderBy: { createdAt: "asc" },
      }),

      // 7. Tarefas de dias anteriores não concluídas (não só ontem)
      prisma.task.findMany({
        where: {
          userId,
          date: { lt: date },
          completed: false,
        },
        orderBy: { date: "desc" },
      }),
    ]);

    // Buscar TODAS as completions de uma vez para calcular streaks (otimização)
    const allCompletions = await prisma.completion.findMany({
      where: { userId },
      orderBy: { date: "desc" },
    });

    // Processar em memória (sem queries adicionais)
    const habitsWithProgress = habits.map((habit) => {
      const freq = habit.dailyFrequency ?? 1;

      // completedThisMonth: soma proporcional (parciais contam como fração do dia)
      const completedThisMonth = completionsMonth
        .filter(c => c.habitId === habit.id)
        .reduce((sum, c) => {
          const count = c.count ?? 1;
          return sum + Math.min(count / freq, 1);
        }, 0);

      // completionCountToday: count real do dia
      const todayCompletion = completionsToday.find(c => c.habitId === habit.id);
      const completionCountToday = todayCompletion?.count ?? 0;
      const completedToday = completionCountToday >= freq;

      // Calcular streak do hábito (apenas dias fully done)
      const habitCompletions = allCompletions
        .filter(c => c.habitId === habit.id && (c.count ?? 1) >= freq)
        .map(c => c.date)
        .sort((a, b) => b.localeCompare(a));

      let streak = 0;
      const today = getServerDate();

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
        completionCountToday,
        streak,
      };
    });

    // Ordenar: hábitos com horário primeiro (por horário ASC), depois sem horário (ordem de criação)
    habitsWithProgress.sort((a, b) => {
      if (a.time && b.time) return a.time.localeCompare(b.time);
      if (a.time && !b.time) return -1;
      if (!a.time && b.time) return 1;
      return 0;
    });

    return NextResponse.json({
      stats,
      day,
      habits: habitsWithProgress,
      completionsToday,
      completionsMonth,
      tasksToday,
      tasksYesterday,
      missedCheckoutWarning,
    });
  } catch (error) {
    console.error("Dashboard API error:", error);
    return NextResponse.json({ error: "Failed to fetch dashboard data" }, { status: 500 });
  }
}
