import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { REWARDS, getStreakMultiplier } from "@/lib/constants";
import { checkLevelUp, calculateLevel } from "@/lib/levels";
import { getActiveDate } from "@/lib/server-date";
import { touchLastSeen } from "@/lib/last-seen";
import { calculateStreaks } from "@/lib/streak";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { requireActivePlan } from "@/lib/require-plan";
import { refreshAppBadge } from "@/lib/push";

export async function POST(request: NextRequest) {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;

    touchLastSeen(session.user.id);

    const body = await request.json();
    const { habitId, date: clientDate, action } = body;

    const activeDate = await getActiveDate(session.user.id);
    const date = clientDate && /^\d{4}-\d{2}-\d{2}$/.test(clientDate) ? clientDate : activeDate;
    const isToday = date === activeDate;

    // Buscar tudo em paralelo (incluindo day record)
    const [habit, existing, currentStats, dayRecord] = await Promise.all([
      prisma.habit.findFirst({
        where: { id: habitId, userId: session.user.id },
        select: { dailyFrequency: true, category: true, name: true },
      }),
      prisma.completion.findFirst({
        where: { habitId, date, userId: session.user.id },
      }),
      prisma.userStats.findUnique({
        where: { userId: session.user.id },
      }),
      isToday
        ? prisma.day.findFirst({
            where: { date: activeDate, userId: session.user.id },
            select: { status: true },
          })
        : null,
    ]);
    const freq = habit?.dailyFrequency ?? 1;
    const isMedicine = habit?.category === "medicine";
    const previousXp = currentStats?.totalXp ?? 0;

    // Remédios não exigem check-in; hábitos gerais sim
    if (isToday && !isMedicine) {
      if (!dayRecord || dayRecord.status === "pending") {
        return NextResponse.json(
          { error: "CHECK_IN_REQUIRED", message: "Faça check-in antes de registrar hábitos de hoje" },
          { status: 403 }
        );
      }
    }

    // Streak multiplier (aplica no ganho, não no undo)
    const streakMultiplier = getStreakMultiplier(currentStats?.globalStreak ?? 0);
    const multipliedXp = Math.round(REWARDS.HABIT_COMPLETE.xp * streakMultiplier);
    const multipliedCoins = Math.round(REWARDS.HABIT_COMPLETE.coins * streakMultiplier);

    // Frequência simples (1): comportamento original — criar/deletar
    const shouldDeleteSingle = action === "undo" ? !!existing : action === "increment" ? false : !!existing;
    if (freq <= 1) {
      // Guard: don't create duplicate for freq=1 if already completed
      if (action === "increment" && existing) {
        return NextResponse.json({
          completed: true,
          count: 1,
          dailyFrequency: freq,
          xp: 0,
          coins: 0,
          leveledUp: false,
          multiplier: 1,
        });
      }
      if (shouldDeleteSingle) {
        await prisma.completion.delete({ where: { id: existing.id } });

        if (isToday) {
          const newXp = Math.max(0, previousXp - multipliedXp);
          const { level, title } = calculateLevel(newXp);
          await prisma.userStats.upsert({
            where: { userId: session.user.id },
            create: { userId: session.user.id, totalXp: 0, totalCoins: 0, globalStreak: 0, level: 1, title: "Iniciante" },
            update: {
              totalXp: { decrement: multipliedXp },
              totalCoins: { decrement: multipliedCoins },
              level,
              title,
            },
          });
          logAudit({ userId: session.user.id, action: "xp_lose", amount: -multipliedXp, field: "totalXp", before: previousXp, after: newXp, source: "habit", detail: `Undo: ${habit?.name} -${multipliedXp}xp` }).catch(() => {});
        }

        if (isToday) { recalcStreaks(session.user.id, activeDate); refreshAppBadge(session.user.id); }
        return NextResponse.json({
          completed: false,
          count: 0,
          dailyFrequency: freq,
          xp: isToday ? -multipliedXp : 0,
          coins: isToday ? -multipliedCoins : 0,
          leveledUp: false,
          multiplier: streakMultiplier,
        });
      } else {
        await prisma.completion.create({
          data: { habitId, date, count: 1, userId: session.user.id },
        });

        let levelUpInfo = { leveledUp: false, newLevel: 0, newTitle: "" };

        if (isToday) {
          const newXp = previousXp + multipliedXp;
          const { level, title } = calculateLevel(newXp);
          levelUpInfo = checkLevelUp(previousXp, newXp);
          await prisma.userStats.upsert({
            where: { userId: session.user.id },
            create: { userId: session.user.id, totalXp: multipliedXp, totalCoins: multipliedCoins, globalStreak: 0, level, title },
            update: {
              totalXp: { increment: multipliedXp },
              totalCoins: { increment: multipliedCoins },
              level,
              title,
            },
          });
          logAudit({ userId: session.user.id, action: "xp_earn", amount: multipliedXp, field: "totalXp", before: previousXp, after: newXp, source: "habit", detail: `${habit?.name} +${multipliedXp}xp` }).catch(() => {});
          if (multipliedCoins > 0) {
            logAudit({ userId: session.user.id, action: "coins_earn", amount: multipliedCoins, field: "totalCoins", before: currentStats?.totalCoins ?? 0, after: (currentStats?.totalCoins ?? 0) + multipliedCoins, source: "habit", detail: `${habit?.name} +${multipliedCoins} coins` }).catch(() => {});
          }
          if (levelUpInfo.leveledUp) {
            logAudit({ userId: session.user.id, action: "level_up", amount: levelUpInfo.newLevel, field: "level", before: currentStats?.level ?? 1, after: levelUpInfo.newLevel, source: "habit", detail: `Level ${levelUpInfo.newLevel}: ${levelUpInfo.newTitle}`, snapshot: true }).catch(() => {});
          }
        }

        // Non-blocking: streaks + badges
        if (isToday) { recalcStreaks(session.user.id, activeDate); refreshAppBadge(session.user.id); }
        checkBadges(session.user.id, "habit", { date }).then((newBadges) => {
          if (newBadges.length > 0) {
            console.log(`[badges] ${newBadges.length} new badge(s) for ${session.user!.id}`);
          }
        }).catch((err) => console.error("[badges] Error:", err));

        return NextResponse.json({
          completed: true,
          count: 1,
          dailyFrequency: freq,
          xp: isToday ? multipliedXp : 0,
          coins: isToday ? multipliedCoins : 0,
          leveledUp: levelUpInfo.leveledUp,
          newLevel: levelUpInfo.newLevel,
          newTitle: levelUpInfo.newTitle,
          multiplier: streakMultiplier,
        });
      }
    }

    // Multi-frequência (freq > 1)
    const currentCount = existing?.count ?? 0;

    const shouldUndo = action === "undo"
      ? currentCount > 0
      : action === "increment"
        ? false
        : currentCount >= freq;

    // Guard: don't allow incrementing beyond daily frequency
    if (action === "increment" && currentCount >= freq) {
      return NextResponse.json({
        completed: true,
        count: currentCount,
        dailyFrequency: freq,
        xp: 0,
        coins: 0,
        leveledUp: false,
        multiplier: 1,
      });
    }

    if (shouldUndo) {
      if (currentCount <= 1) {
        await prisma.completion.delete({ where: { id: existing!.id } });
      } else {
        await prisma.completion.update({
          where: { id: existing!.id },
          data: { count: { decrement: 1 } },
        });
      }

      if (isToday) {
        const newXp = Math.max(0, previousXp - multipliedXp);
        const { level, title } = calculateLevel(newXp);
        await prisma.userStats.upsert({
          where: { userId: session.user.id },
          create: { userId: session.user.id, totalXp: 0, totalCoins: 0, globalStreak: 0, level: 1, title: "Iniciante" },
          update: {
            totalXp: { decrement: multipliedXp },
            totalCoins: { decrement: multipliedCoins },
            level,
            title,
          },
        });
        logAudit({ userId: session.user.id, action: "xp_lose", amount: -multipliedXp, field: "totalXp", before: previousXp, after: newXp, source: "habit", detail: `Undo multi: ${habit?.name} -${multipliedXp}xp` }).catch(() => {});
      }

      const newCount = currentCount - 1;
      if (isToday) { recalcStreaks(session.user.id, activeDate); refreshAppBadge(session.user.id); }
      return NextResponse.json({
        completed: newCount >= freq,
        count: newCount,
        dailyFrequency: freq,
        xp: isToday ? -multipliedXp : 0,
        coins: isToday ? -multipliedCoins : 0,
        leveledUp: false,
        multiplier: streakMultiplier,
      });
    } else {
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
        const newXp = previousXp + multipliedXp;
        const { level, title } = calculateLevel(newXp);
        levelUpInfo = checkLevelUp(previousXp, newXp);
        await prisma.userStats.upsert({
          where: { userId: session.user.id },
          create: { userId: session.user.id, totalXp: multipliedXp, totalCoins: multipliedCoins, globalStreak: 0, level, title },
          update: {
            totalXp: { increment: multipliedXp },
            totalCoins: { increment: multipliedCoins },
            level,
            title,
          },
        });
        logAudit({ userId: session.user.id, action: "xp_earn", amount: multipliedXp, field: "totalXp", before: previousXp, after: newXp, source: "habit", detail: `${habit?.name} (multi ${newCount}/${freq}) +${multipliedXp}xp` }).catch(() => {});
        if (multipliedCoins > 0) {
          logAudit({ userId: session.user.id, action: "coins_earn", amount: multipliedCoins, field: "totalCoins", before: currentStats?.totalCoins ?? 0, after: (currentStats?.totalCoins ?? 0) + multipliedCoins, source: "habit", detail: `${habit?.name} +${multipliedCoins} coins` }).catch(() => {});
        }
        if (levelUpInfo.leveledUp) {
          logAudit({ userId: session.user.id, action: "level_up", amount: levelUpInfo.newLevel, field: "level", before: currentStats?.level ?? 1, after: levelUpInfo.newLevel, source: "habit", detail: `Level ${levelUpInfo.newLevel}: ${levelUpInfo.newTitle}`, snapshot: true }).catch(() => {});
        }
      }

      // Non-blocking: streaks (só para hoje) + badges
      if (isToday) { recalcStreaks(session.user.id, activeDate); refreshAppBadge(session.user.id); }
      checkBadges(session.user.id, "habit", { date }).then((newBadges) => {
        if (newBadges.length > 0) {
          console.log(`[badges] ${newBadges.length} new badge(s) for ${session.user!.id}`);
        }
      }).catch((err) => console.error("[badges] Error:", err));

      return NextResponse.json({
        completed: newCount >= freq,
        count: newCount,
        dailyFrequency: freq,
        xp: isToday ? multipliedXp : 0,
        coins: isToday ? multipliedCoins : 0,
        leveledUp: levelUpInfo.leveledUp,
        newLevel: levelUpInfo.newLevel,
        newTitle: levelUpInfo.newTitle,
        multiplier: streakMultiplier,
      });
    }
  } catch (error) {
    console.error("Toggle error:", error);
    return NextResponse.json({ error: "Failed to toggle completion" }, { status: 500 });
  }
}

async function recalcStreaks(userId: string, today: string) {
  try {
    // Stats primeiro: o tamanho da janela de completions depende do streak atual.
    // Janela mínima de 90 dias, esticada conforme o streak — sem isso, streaks 90+
    // travariam no tamanho da janela (walk-back pararia no fim dos dados).
    const stats = await prisma.userStats.findUnique({ where: { userId } });
    if (!stats) return;

    const lookbackDays = Math.max(90, stats.globalStreak + 14);
    const windowStart = new Date(today);
    windowStart.setDate(windowStart.getDate() - lookbackDays);
    const minDate = windowStart.toISOString().slice(0, 10);

    const [allCompletions, habits] = await Promise.all([
      prisma.completion.findMany({ where: { userId, date: { gte: minDate } }, orderBy: { date: "desc" } }),
      prisma.habit.findMany({ where: { userId }, select: { id: true, dailyFrequency: true } }),
    ]);

    if (habits.length === 0) return;

    const existingShieldedDates: string[] = JSON.parse(stats.shieldedDates || "[]");
    const result = calculateStreaks(
      allCompletions.map(c => ({ habitId: c.habitId, date: c.date, count: c.count ?? 1, createdAt: c.createdAt })),
      habits.map(h => ({ id: h.id, dailyFrequency: h.dailyFrequency ?? 1 })),
      today,
      existingShieldedDates,
      stats.streakShields,
      stats.bestStreak,
    );

    const safeBestStreak = Math.max(stats.bestStreak, result.bestStreak);

    const changed =
      stats.globalStreak !== result.activeStreak ||
      stats.perfectStreak !== result.perfectStreak ||
      stats.bestStreak !== safeBestStreak ||
      result.shieldsUsed > 0;

    if (changed) {
      await prisma.userStats.update({
        where: { userId },
        data: {
          globalStreak: result.activeStreak,
          perfectStreak: result.perfectStreak,
          bestStreak: safeBestStreak,
          ...(result.shieldsUsed > 0 && {
            streakShields: { decrement: result.shieldsUsed },
            shieldedDates: JSON.stringify(result.newShieldedDates),
          }),
        },
      });
      if (result.shieldsUsed > 0) {
        logAudit({ userId, action: "shield_use", amount: -result.shieldsUsed, field: "streakShields", before: stats.streakShields, after: stats.streakShields - result.shieldsUsed, source: "streak", detail: `Auto-use ${result.shieldsUsed} shield(s)` }).catch(() => {});
      }
      if (stats.globalStreak !== result.activeStreak) {
        logAudit({ userId, action: "streak_update", amount: result.activeStreak, field: "globalStreak", before: stats.globalStreak, after: result.activeStreak, source: "streak" }).catch(() => {});
      }
    }
  } catch (err) {
    console.error("Streak recalc error:", err);
  }
}
