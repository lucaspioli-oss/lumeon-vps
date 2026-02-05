"use server";

import { prisma } from "./db";
import { getTodayString, formatDate } from "./utils";
import { REWARDS } from "./constants";
import { revalidatePath } from "next/cache";
import { auth } from "./auth";

async function getUserId() {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }
  return session.user.id;
}

// ============ HABITS ============

export async function getHabits() {
  const userId = await getUserId();
  return prisma.habit.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
}

export async function createHabit(data: { name: string; icon: string; monthlyGoal: number }) {
  const userId = await getUserId();
  const habit = await prisma.habit.create({
    data: {
      name: data.name,
      icon: data.icon,
      monthlyGoal: data.monthlyGoal,
      userId,
    },
  });
  revalidatePath("/");
  revalidatePath("/habits");
  return habit;
}

export async function updateHabit(id: string, data: { name: string; icon: string; monthlyGoal: number }) {
  const userId = await getUserId();
  const existing = await prisma.habit.findFirst({ where: { id, userId } });
  if (!existing) throw new Error("Habit not found");
  
  const habit = await prisma.habit.update({
    where: { id },
    data: {
      name: data.name,
      icon: data.icon,
      monthlyGoal: data.monthlyGoal,
    },
  });
  revalidatePath("/");
  revalidatePath("/habits");
  return habit;
}

export async function deleteHabit(id: string) {
  const userId = await getUserId();
  const existing = await prisma.habit.findFirst({ where: { id, userId } });
  if (!existing) throw new Error("Habit not found");
  
  await prisma.habit.delete({ where: { id } });
  revalidatePath("/");
  revalidatePath("/habits");
}

// ============ COMPLETIONS ============

export async function getCompletionsForMonth(year: number, month: number) {
  const userId = await getUserId();
  const startDate = year + "-" + String(month + 1).padStart(2, "0") + "-01";
  const endDate = year + "-" + String(month + 1).padStart(2, "0") + "-31";

  return prisma.completion.findMany({
    where: {
      userId,
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
  });
}

export async function getCompletionsForDate(date: string) {
  const userId = await getUserId();
  return prisma.completion.findMany({
    where: { date, userId },
  });
}

export async function toggleHabitCompletion(habitId: string, date: string) {
  const userId = await getUserId();
  
  const existing = await prisma.completion.findFirst({
    where: { habitId, date, userId },
  });

  let result: { completed: boolean; xp: number; coins: number };

  if (existing) {
    await prisma.completion.delete({
      where: { id: existing.id },
    });
    await prisma.userStats.upsert({
      where: { userId },
      create: { userId, totalXp: 0, totalCoins: 0, globalStreak: 0 },
      update: {
        totalXp: { decrement: REWARDS.HABIT_COMPLETE.xp },
        totalCoins: { decrement: REWARDS.HABIT_COMPLETE.coins },
      },
    });
    result = { completed: false, xp: -REWARDS.HABIT_COMPLETE.xp, coins: -REWARDS.HABIT_COMPLETE.coins };
  } else {
    await prisma.completion.create({
      data: { habitId, date, userId },
    });
    await prisma.userStats.upsert({
      where: { userId },
      create: {
        userId,
        totalXp: REWARDS.HABIT_COMPLETE.xp,
        totalCoins: REWARDS.HABIT_COMPLETE.coins,
        globalStreak: 0,
      },
      update: {
        totalXp: { increment: REWARDS.HABIT_COMPLETE.xp },
        totalCoins: { increment: REWARDS.HABIT_COMPLETE.coins },
      },
    });
    result = { completed: true, xp: REWARDS.HABIT_COMPLETE.xp, coins: REWARDS.HABIT_COMPLETE.coins };
  }

  revalidatePath("/");
  revalidatePath("/month");
  revalidatePath("/analytics");
  return result;
}

// ============ DAY ============

export async function getDay(date: string) {
  const userId = await getUserId();
  return prisma.day.findFirst({ where: { date, userId } });
}

export async function checkIn(date: string) {
  const userId = await getUserId();
  
  const existing = await prisma.day.findFirst({ where: { date, userId } });
  
  let day;
  if (existing) {
    day = await prisma.day.update({
      where: { id: existing.id },
      data: {
        checkInAt: new Date(),
        status: "active",
      },
    });
  } else {
    day = await prisma.day.create({
      data: {
        date,
        userId,
        checkInAt: new Date(),
        status: "active",
      },
    });
  }
  
  revalidatePath("/");
  return day;
}

export async function checkOut(date: string) {
  const userId = await getUserId();
  
  const [habits, completions] = await Promise.all([
    prisma.habit.findMany({ where: { userId } }),
    prisma.completion.findMany({ where: { date, userId } }),
  ]);

  const allCompleted = habits.length > 0 && habits.every((h) => completions.some((c) => c.habitId === h.id));

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = formatDate(yesterday);
  const yesterdayDay = await prisma.day.findFirst({ where: { date: yesterdayStr, userId } });

  const currentStats = await prisma.userStats.findFirst({ where: { userId } });
  let newStreak = 1;

  if (yesterdayDay?.status === "completed") {
    newStreak = (currentStats?.globalStreak ?? 0) + 1;
  }

  const existingDay = await prisma.day.findFirst({ where: { date, userId } });
  const day = await prisma.day.update({
    where: { id: existingDay!.id },
    data: {
      checkOutAt: new Date(),
      status: "completed",
    },
  });

  await prisma.userStats.upsert({
    where: { userId },
    create: {
      userId,
      totalXp: allCompleted ? REWARDS.ALL_HABITS_BONUS.xp : 0,
      totalCoins: allCompleted ? REWARDS.ALL_HABITS_BONUS.coins : 0,
      globalStreak: newStreak,
    },
    update: {
      globalStreak: newStreak,
      ...(allCompleted && {
        totalXp: { increment: REWARDS.ALL_HABITS_BONUS.xp },
        totalCoins: { increment: REWARDS.ALL_HABITS_BONUS.coins },
      }),
    },
  });

  revalidatePath("/");
  return { day, allCompleted, streak: newStreak };
}

// ============ STATS ============

export async function getUserStats() {
  const userId = await getUserId();
  return prisma.userStats.upsert({
    where: { userId },
    create: { userId, totalXp: 0, totalCoins: 0, globalStreak: 0 },
    update: {},
  });
}

// ============ SETTINGS ============

export async function getSettings() {
  const userId = await getUserId();
  return prisma.settings.upsert({
    where: { userId },
    create: { userId, checkInTime: "06:00", checkOutTime: "22:00" },
    update: {},
  });
}

export async function updateSettings(data: { checkInTime: string; checkOutTime: string }) {
  const userId = await getUserId();
  const settings = await prisma.settings.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
  revalidatePath("/settings");
  return settings;
}

// ============ ANALYTICS ============

export async function getHabitStreak(habitId: string): Promise<number> {
  const userId = await getUserId();
  const completions = await prisma.completion.findMany({
    where: { habitId, userId },
    orderBy: { date: "desc" },
  });

  if (completions.length === 0) return 0;

  let streak = 0;
  let currentDate = new Date();
  const today = getTodayString();

  if (completions[0].date !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (completions[0].date !== formatDate(yesterday)) {
      return 0;
    }
    currentDate = yesterday;
  }

  for (const completion of completions) {
    const expectedDate = formatDate(currentDate);
    if (completion.date === expectedDate) {
      streak++;
      currentDate.setDate(currentDate.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

export async function getMonthlyAnalytics(year: number, month: number) {
  const userId = await getUserId();
  const [habits, completions] = await Promise.all([
    prisma.habit.findMany({ where: { userId } }),
    getCompletionsForMonth(year, month),
  ]);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const daysElapsed = isCurrentMonth ? today.getDate() : daysInMonth;

  const totalPossible = habits.length * daysElapsed;
  const totalCompleted = completions.length;
  const percentage = totalPossible > 0 ? (totalCompleted / totalPossible) * 100 : 0;

  const dailyCounts: Record<string, number> = {};
  for (let day = 1; day <= daysElapsed; day++) {
    const dateStr = year + "-" + String(month + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
    dailyCounts[dateStr] = completions.filter((c) => c.date === dateStr).length;
  }

  const habitProgress = habits.map((habit) => {
    const completed = completions.filter((c) => c.habitId === habit.id).length;
    const expectedPace = (habit.monthlyGoal / daysInMonth) * daysElapsed;
    return {
      ...habit,
      completed,
      expectedPace: Math.round(expectedPace),
      isOnTrack: completed >= expectedPace * 0.8,
    };
  });

  return {
    totalPossible,
    totalCompleted,
    percentage,
    dailyCounts,
    habitsAtRisk: habitProgress.filter((h) => !h.isOnTrack),
    habitsOnTrack: habitProgress.filter((h) => h.isOnTrack),
  };
}
