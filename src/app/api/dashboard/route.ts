import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { calculateLevel } from "@/lib/levels";
import { getServerDate, getServerYesterday, getServerNow } from "@/lib/server-date";
import { calculateStreaks } from "@/lib/streak";
import { generateRecurringTasks } from "@/lib/recurring-tasks";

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

    const userId = session.user.id;

    // Check if user still exists in DB (handles post-reset sessions)
    const userExists = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!userExists) {
      return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 410 });
    }

    // SEGURANÇA: Ignora data do cliente, usa data do servidor
    const date = getServerDate();
    const now = getServerNow();
    const year = now.getFullYear();
    const month = now.getMonth();
    const monthNum = String(month + 1).padStart(2, "0");
    const startDate = `${year}-${monthNum}-01`;
    const endDate = `${year}-${monthNum}-31`;

    // Calcular data de ontem (do servidor)
    const yesterdayStr = getServerYesterday();

    // Verifica se há um check-in ativo de dia anterior (reset inteligente com janela de checkout)
    const [previousActiveDay, userSettings] = await Promise.all([
      prisma.day.findFirst({
        where: {
          userId,
          status: "active",
          date: { lt: date },
        },
      }),
      prisma.settings.findUnique({
        where: { userId },
        select: { checkOutTime: true, whatsappVerified: true },
      }),
    ]);

    let missedCheckoutWarning: string | null = null;
    let effectiveDate = date; // dia lógico (padrão: data do calendário)

    if (previousActiveDay) {
      const checkOutTime = userSettings?.checkOutTime ?? "22:00";
      const [coHour, coMinute] = checkOutTime.split(":").map(Number);
      const crossesMidnight = coHour < 6; // 00:00-05:59 = checkout pós-meia-noite
      const isYesterday = previousActiveDay.date === yesterdayStr;

      let shouldReset = true;

      if (isYesterday && crossesMidnight) {
        // Checkout cruza meia-noite — verifica se estamos dentro da janela
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();
        if (currentHour < coHour || (currentHour === coHour && currentMinute < coMinute)) {
          shouldReset = false; // Ainda dentro da janela válida
        }
      }

      if (shouldReset) {
        await prisma.day.update({
          where: { id: previousActiveDay.id },
          data: {
            status: "pending",
            checkOutAt: null,
          },
        });
        missedCheckoutWarning = `Você não fez check-out em ${previousActiveDay.date}`;
      } else {
        // Dia ativo de ontem ainda é válido — usar como dia lógico
        effectiveDate = previousActiveDay.date;
      }
    }

    // Gerar tarefas recorrentes para hoje (idempotente)
    await generateRecurringTasks(userId, effectiveDate).catch(console.error);

    // Buscar tudo em paralelo (Promise.all)
    const [stats, day, habits, completionsToday, completionsMonth, tasksToday, tasksYesterday, userProfile] = await Promise.all([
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

      // 2. Day (usa effectiveDate para encontrar o dia lógico)
      prisma.day.findFirst({
        where: { date: effectiveDate, userId }
      }),

      // 3. Habits (ordenados por position do usuário)
      prisma.habit.findMany({
        where: { userId },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      }),

      // 4. Completions do dia (usa effectiveDate)
      prisma.completion.findMany({
        where: { date: effectiveDate, userId },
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

      // 6. Tarefas de hoje (usa effectiveDate) — exclui templates recorrentes (só mostra instâncias)
      prisma.task.findMany({
        where: { userId, date: effectiveDate, NOT: { recurrence: { not: null }, parentTaskId: null } },
        include: { subtasks: { orderBy: { position: "asc" } } },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      }),

      // 7. Tarefas de dias anteriores não concluídas (relativo ao dia lógico)
      prisma.task.findMany({
        where: {
          userId,
          date: { lt: effectiveDate },
          completed: false,
        },
        orderBy: { date: "desc" },
      }),

      // 8. Perfil do usuário (nome + imagem)
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, image: true },
      }),
    ]);

    // Buscar completions p/ calcular streaks — janela mínima de 90 dias, esticada
    // conforme o streak atual. Sem isso, streaks 90+ travariam no tamanho da
    // janela: o walk-back de calculateStreaks pararia no fim dos dados carregados.
    const lookbackDays = Math.max(90, stats.globalStreak + 14);
    const lookbackStart = new Date(now);
    lookbackStart.setDate(lookbackStart.getDate() - lookbackDays);
    const lookbackStartStr = lookbackStart.toISOString().split("T")[0];
    const allCompletions = await prisma.completion.findMany({
      where: { userId, date: { gte: lookbackStartStr } },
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
      const today = effectiveDate;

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
        weekdays: habit.weekdays ? JSON.parse(habit.weekdays) : null,
        completedThisMonth,
        completedToday,
        completionCountToday,
        streak,
      };
    });

    // Recalcular streaks baseado em completions reais (não depende de checkout)
    const existingShieldedDates: string[] = JSON.parse(stats.shieldedDates || "[]");
    const streakResult = calculateStreaks(
      allCompletions.map(c => ({ habitId: c.habitId, date: c.date, count: c.count ?? 1, createdAt: c.createdAt })),
      habits.map(h => ({ id: h.id, dailyFrequency: h.dailyFrequency ?? 1 })),
      effectiveDate,
      existingShieldedDates,
      stats.streakShields,
      stats.bestStreak,
    );

    // Atualizar streaks no banco se mudaram
    const streakChanged =
      stats.globalStreak !== streakResult.activeStreak ||
      stats.perfectStreak !== streakResult.perfectStreak ||
      stats.bestStreak !== streakResult.bestStreak ||
      streakResult.shieldsUsed > 0;

    let updatedStats = stats;
    if (streakChanged) {
      updatedStats = await prisma.userStats.update({
        where: { userId },
        data: {
          globalStreak: streakResult.activeStreak,
          perfectStreak: streakResult.perfectStreak,
          bestStreak: streakResult.bestStreak,
          ...(streakResult.shieldsUsed > 0 && {
            streakShields: { decrement: streakResult.shieldsUsed },
            shieldedDates: JSON.stringify(streakResult.newShieldedDates),
          }),
        },
      });
    }

    return NextResponse.json({
      stats: updatedStats,
      day,
      habits: habitsWithProgress,
      completionsToday,
      completionsMonth,
      tasksToday: tasksToday.map((t: any) => ({ ...t, recurrence: t.recurrence ? JSON.parse(t.recurrence) : null })),
      tasksYesterday,
      missedCheckoutWarning,
      logicalDate: effectiveDate,
      shieldsUsed: streakResult.shieldsUsed,
      userName: userProfile?.name || null,
      userImage: userProfile?.image || null,
      whatsappVerified: !!userSettings?.whatsappVerified,
    });
  } catch (error) {
    console.error("Dashboard API error:", error);
    return NextResponse.json({ error: "Failed to fetch dashboard data" }, { status: 500 });
  }
}
