/**
 * Montagem de contexto: snapshot do usuário COM IDs (diferença-chave do legado,
 * que listava só nomes). IDs permitem resolução determinística de referências e
 * correções. Leitura pura — não muta nada.
 */

import { prisma } from "@/lib/db";
import { getServerDate } from "@/lib/server-date";
import { WATER_GOAL_ML } from "@/lib/constants";
import type { BotContext, ChatTurn, Lang, RecentEntity, UserSnapshot } from "./types";
import { getRecent } from "./memory";

function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase());
}

export async function buildSnapshot(userId: string, today: string): Promise<UserSnapshot> {
  const monthPrefix = today.slice(0, 7); // YYYY-MM

  const [user, stats, habits, completionsToday, tasksOpen, eventsUpcoming, remindersOpen, mealsToday, txns, accounts, categories, water] =
    await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
      prisma.userStats.findUnique({ where: { userId }, select: { level: true, totalXp: true, totalCoins: true, globalStreak: true } }),
      prisma.habit.findMany({ where: { userId }, select: { id: true, name: true, icon: true, category: true, dailyFrequency: true }, orderBy: { position: "asc" } }),
      prisma.completion.findMany({ where: { userId, date: today }, select: { habitId: true, count: true } }),
      prisma.task.findMany({ where: { userId, completed: false }, select: { id: true, title: true, date: true, priority: true }, orderBy: { date: "asc" }, take: 25 }),
      prisma.event.findMany({ where: { userId, startDate: { gte: today } }, select: { id: true, title: true, startDate: true, startTime: true, allDay: true }, orderBy: { startDate: "asc" }, take: 15 }),
      prisma.reminder.findMany({ where: { userId, resolved: false, deletedAt: null }, select: { id: true, title: true, dueDate: true, amount: true }, orderBy: { createdAt: "desc" }, take: 15 }),
      prisma.meal.findMany({ where: { userId, date: today }, select: { id: true, type: true, note: true } }),
      prisma.transaction.findMany({ where: { userId }, select: { type: true, amount: true, date: true } }),
      prisma.bankAccount.findMany({ where: { userId, archived: false }, select: { id: true, name: true } }),
      prisma.category.findMany({ where: { OR: [{ userId }, { isDefault: true }] }, select: { id: true, name: true } }),
      prisma.waterIntake.findFirst({ where: { userId, date: today }, select: { milliliters: true } }),
    ]);

  const doneByHabit = new Map<string, number>();
  for (const c of completionsToday) doneByHabit.set(c.habitId, (doneByHabit.get(c.habitId) ?? 0) + c.count);

  let monthExpense = 0,
    monthIncome = 0,
    balance = 0;
  for (const t of txns) {
    if (t.type === "income") balance += t.amount;
    else if (t.type === "expense") balance -= t.amount;
    if (t.date.startsWith(monthPrefix)) {
      if (t.type === "income") monthIncome += t.amount;
      else if (t.type === "expense") monthExpense += t.amount;
    }
  }

  return {
    isAdmin: isAdminEmail(user?.email),
    stats: stats ?? null,
    habits: habits.map((h) => ({
      id: h.id,
      name: h.name,
      icon: h.icon,
      category: h.category,
      dailyFrequency: h.dailyFrequency ?? 1,
      doneToday: doneByHabit.get(h.id) ?? 0,
    })),
    tasksOpen: tasksOpen.map((t) => ({ id: t.id, title: t.title, date: t.date, priority: t.priority })),
    eventsUpcoming: eventsUpcoming.map((e) => ({ id: e.id, title: e.title, startDate: e.startDate, startTime: e.allDay ? null : e.startTime })),
    remindersOpen: remindersOpen.map((r) => ({ id: r.id, title: r.title, dueDate: r.dueDate, amount: r.amount })),
    mealsToday: mealsToday.map((m) => ({ id: m.id, type: m.type, note: m.note })),
    finance: {
      balance,
      monthExpense,
      monthIncome,
      accounts: accounts.map((a) => ({ id: a.id, name: a.name })),
      categories: categories.map((c) => ({ id: c.id, name: c.name })),
    },
    waterToday: { ml: water?.milliliters ?? 0, goalMl: WATER_GOAL_ML },
  };
}

/** Monta o BotContext completo (snapshot + memória + histórico). */
export async function buildContext(opts: {
  userId: string;
  lang?: Lang;
  today?: string;
  history?: ChatTurn[];
  /** Memória de ações recentes (default: do store global). */
  recentActions?: RecentEntity[];
}): Promise<BotContext> {
  const today = opts.today ?? getServerDate();
  const snapshot = await buildSnapshot(opts.userId, today);
  return {
    userId: opts.userId,
    lang: opts.lang ?? "pt",
    today,
    snapshot,
    recentActions: opts.recentActions ?? getRecent(opts.userId),
    history: opts.history ?? [],
  };
}
