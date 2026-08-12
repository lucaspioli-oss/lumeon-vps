import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { REWARDS, getStreakMultiplier } from "@/lib/constants";
import { auth } from "@/lib/auth";
import { checkLevelUp, calculateLevel } from "@/lib/levels";
import { getActiveDate } from "@/lib/server-date";
import { getCheckOutMessage } from "@/lib/time-messages";
import { checkBadges } from "@/lib/badges";
import { createNotification } from "@/lib/in-app-notifications";
import { logAudit } from "@/lib/audit";
import { requireActivePlan } from "@/lib/require-plan";
import { refreshAppBadge } from "@/lib/push";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    // Usa dia lógico (active day) ao invés de data do calendário
    const date = await getActiveDate(session.user.id);

    const [habits, completions, currentStats, existingDay] = await Promise.all([
      prisma.habit.findMany({ where: { userId: session.user.id } }),
      prisma.completion.findMany({ where: { date, userId: session.user.id } }),
      prisma.userStats.findFirst({ where: { userId: session.user.id } }),
      prisma.day.findFirst({ where: { date, userId: session.user.id } }),
    ]);

    const allCompleted =
      habits.length > 0 && habits.every((h) => {
        const completion = completions.find((c) => c.habitId === h.id);
        if (!completion) return false;
        return (completion.count ?? 1) >= (h.dailyFrequency ?? 1);
      });

    const previousXp = currentStats?.totalXp ?? 0;

    const day = await prisma.day.update({
      where: { id: existingDay!.id },
      data: {
        checkOutAt: new Date(),
        status: "completed",
      },
    });

    // Streak multiplier
    const streakMultiplier = getStreakMultiplier(currentStats?.globalStreak ?? 0);

    // Calcula novo XP e level (com multiplicador)
    const baseBonusXp = allCompleted ? REWARDS.ALL_HABITS_BONUS.xp : 0;
    const baseBonusCoins = allCompleted ? REWARDS.ALL_HABITS_BONUS.coins : 0;
    const bonusXp = Math.round(baseBonusXp * streakMultiplier);
    const bonusCoins = Math.round(baseBonusCoins * streakMultiplier);
    const newXp = previousXp + bonusXp;
    const { level, title } = calculateLevel(newXp);
    const levelUpInfo = checkLevelUp(previousXp, newXp);

    await prisma.userStats.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        totalXp: bonusXp,
        totalCoins: bonusCoins,
        globalStreak: 0,
        level,
        title,
      },
      update: {
        level,
        title,
        ...(allCompleted && {
          totalXp: { increment: bonusXp },
          totalCoins: { increment: bonusCoins },
        }),
      },
    });

    if (allCompleted && bonusXp > 0) {
      logAudit({ userId: session.user.id, action: "xp_earn", amount: bonusXp, field: "totalXp", before: previousXp, after: newXp, source: "checkout", detail: `Bônus todos hábitos +${bonusXp}xp` }).catch(() => {});
      if (bonusCoins > 0) {
        logAudit({ userId: session.user.id, action: "coins_earn", amount: bonusCoins, field: "totalCoins", before: currentStats?.totalCoins ?? 0, after: (currentStats?.totalCoins ?? 0) + bonusCoins, source: "checkout", detail: `Bônus todos hábitos +${bonusCoins} coins` }).catch(() => {});
      }
    }
    if (levelUpInfo.leveledUp) {
      logAudit({ userId: session.user.id, action: "level_up", amount: levelUpInfo.newLevel, field: "level", before: currentStats?.level ?? 1, after: levelUpInfo.newLevel, source: "checkout", detail: `Level ${levelUpInfo.newLevel}: ${levelUpInfo.newTitle}`, snapshot: true }).catch(() => {});
    }

    // Gera mensagem IA baseada no horário configurado vs horário real + contexto do dia
    const [settings, tasks] = await Promise.all([
      prisma.settings.findUnique({ where: { userId: session.user.id } }),
      prisma.task.findMany({ where: { userId: session.user.id, date } }),
    ]);
    const checkOutTime = settings?.checkOutTime || "22:00";
    const now = new Date();
    const habitsCompleted = habits.filter((h) => {
      const c = completions.find((comp) => comp.habitId === h.id);
      return (c?.count ?? 0) >= (h.dailyFrequency ?? 1);
    }).length;
    const timeMessage = await getCheckOutMessage(now, checkOutTime, allCompleted, {
      streak: currentStats?.globalStreak ?? 0,
      level: currentStats?.level ?? 1,
      title: currentStats?.title ?? "Iniciante",
      habitsCompleted,
      habitsTotal: habits.length,
      tasksCompleted: tasks.filter((t) => t.completed).length,
      tasksTotal: tasks.length,
      bonusXp,
    });

    const newBadges = await checkBadges(session.user.id, "checkout", { allCompleted });

    // In-app notifications (non-blocking)
    const uid = session.user.id;
    if (levelUpInfo.leveledUp) {
      createNotification({
        userId: uid,
        type: "level_up",
        title: "Subiu de nível!",
        body: `Você subiu para o nível ${levelUpInfo.newLevel}: ${levelUpInfo.newTitle}!`,
        actionUrl: "/profile",
        metadata: { level: levelUpInfo.newLevel, title: levelUpInfo.newTitle },
      }).catch(() => {});
    }

    const streak = currentStats?.globalStreak ?? 0;
    if ([7, 14, 30, 60, 100, 365].includes(streak)) {
      createNotification({
        userId: uid,
        type: "streak_milestone",
        title: "Marco de streak!",
        body: `Incrível! Streak de ${streak} dias!`,
        actionUrl: "/month",
        metadata: { days: streak },
      }).catch(() => {});
    }

    if (allCompleted && habits.length > 0) {
      createNotification({
        userId: uid,
        type: "perfect_day",
        title: "Dia perfeito!",
        body: `Todos os ${habits.length} hábitos concluídos!`,
        actionUrl: "/",
      }).catch(() => {});
    }

    refreshAppBadge(uid);

    return NextResponse.json({
      day,
      allCompleted,
      streak: currentStats?.globalStreak ?? 0,
      leveledUp: levelUpInfo.leveledUp,
      newLevel: levelUpInfo.newLevel,
      newTitle: levelUpInfo.newTitle,
      timeMessage,
      bonusXp,
      bonusCoins,
      multiplier: streakMultiplier,
      newBadges: newBadges.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to check out" }, { status: 500 });
  }
}
