import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);

async function isAdmin() {
  const session = await auth();
  return session?.user?.email && ADMIN_EMAILS.includes(session.user.email);
}

export async function GET(request: NextRequest) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const userId = request.nextUrl.searchParams.get("userId");
  if (!userId) return NextResponse.json({ error: "userId required" }, { status: 400 });

  const [completions, transactions, tasks, days, meals] = await Promise.all([
    prisma.completion.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        createdAt: true,
        habitId: true,
        habit: { select: { name: true, icon: true } },
      },
    }),
    prisma.transaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, note: true, amount: true, type: true, createdAt: true },
    }),
    prisma.task.findMany({
      where: { userId, completed: true },
      orderBy: { completedAt: "desc" },
      take: 8,
      select: { id: true, title: true, completedAt: true, createdAt: true },
    }),
    prisma.day.findMany({
      where: { userId, checkInAt: { not: null } },
      orderBy: { checkInAt: "desc" },
      take: 8,
      select: { id: true, date: true, checkInAt: true, checkOutAt: true },
    }),
    prisma.meal.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, type: true, quality: true, caloriesKcal: true, createdAt: true },
    }),
  ]);

  type Event = { id: string; type: string; label: string; detail: string; createdAt: string; color: string };
  const events: Event[] = [];

  const MEAL_TYPE_LABELS: Record<string, string> = {
    breakfast: "Cafe da manha",
    lunch: "Almoco",
    dinner: "Jantar",
    snack: "Lanche",
  };

  for (const c of completions) {
    events.push({
      id: c.id,
      type: "completion",
      label: "Habito",
      detail: `${c.habit.icon} ${c.habit.name}`,
      createdAt: c.createdAt.toISOString(),
      color: "green",
    });
  }

  for (const t of transactions) {
    const sign = t.type === "income" ? "+" : "-";
    const amount = `R$ ${Math.abs(t.amount).toFixed(2).replace(".", ",")}`;
    events.push({
      id: t.id,
      type: "transaction",
      label: t.type === "income" ? "Receita" : "Despesa",
      detail: `${sign}${amount}${t.note ? ` · ${t.note}` : ""}`,
      createdAt: t.createdAt.toISOString(),
      color: t.type === "income" ? "emerald" : "red",
    });
  }

  for (const t of tasks) {
    events.push({
      id: t.id,
      type: "task",
      label: "Tarefa",
      detail: t.title,
      createdAt: (t.completedAt ?? t.createdAt).toISOString(),
      color: "violet",
    });
  }

  for (const d of days) {
    if (d.checkInAt) {
      events.push({
        id: `day-${d.id}`,
        type: "checkin",
        label: "Check-in",
        detail: d.date,
        createdAt: d.checkInAt.toISOString(),
        color: "amber",
      });
    }
  }

  for (const m of meals) {
    const mealLabel = MEAL_TYPE_LABELS[m.type] ?? m.type;
    const cal = m.caloriesKcal ? ` · ${m.caloriesKcal} kcal` : "";
    events.push({
      id: m.id,
      type: "meal",
      label: "Refeicao",
      detail: `${mealLabel}${cal}`,
      createdAt: m.createdAt.toISOString(),
      color: "orange",
    });
  }

  events.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return NextResponse.json({ events: events.slice(0, 30) });
}
