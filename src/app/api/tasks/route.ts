import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { getActiveDate } from "@/lib/server-date";
import { touchLastSeen } from "@/lib/last-seen";
import { requireActivePlan } from "@/lib/require-plan";
import { refreshAppBadge } from "@/lib/push";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    touchLastSeen(session.user.id);

    const { searchParams } = new URL(request.url);
    const week = searchParams.get("week");
    const queryDate = searchParams.get("date"); // filtro de data específica (YYYY-MM-DD)
    // Usa dia lógico (active day) como fallback
    const activeDate = await getActiveDate(session.user.id);
    const effectiveDate = queryDate || activeDate;

    // Gera instâncias de tarefas recorrentes para a data solicitada
    const { generateRecurringTasks } = await import("@/lib/recurring-tasks");
    await generateRecurringTasks(session.user.id, effectiveDate).catch(() => {});

    let whereClause: any = {
      userId: session.user.id,
      // Exclui templates recorrentes — só mostra instâncias e tarefas normais
      NOT: { recurrence: { not: null }, parentTaskId: null },
    };

    if (week) {
      const [year, weekNum] = week.split("-W");
      const firstDayOfYear = new Date(parseInt(year), 0, 1);
      const daysOffset = (parseInt(weekNum) - 1) * 7;
      const startDate = new Date(firstDayOfYear.getTime() + daysOffset * 24 * 60 * 60 * 1000);
      const endDate = new Date(startDate.getTime() + 6 * 24 * 60 * 60 * 1000);

      whereClause.date = {
        gte: startDate.toISOString().split("T")[0],
        lte: endDate.toISOString().split("T")[0],
      };

      // Gera instâncias para todos os dias da semana
      for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
        await generateRecurringTasks(session.user.id, d.toISOString().split("T")[0]).catch(() => {});
      }
    } else {
      whereClause.date = effectiveDate;
    }

    const tasks = await prisma.task.findMany({
      where: whereClause,
      include: { subtasks: { orderBy: { position: "asc" } } },
      orderBy: [
        { date: "asc" },
        { position: "asc" },
      ],
    });

    return NextResponse.json(
      tasks.map((t) => ({
        ...t,
        recurrence: t.recurrence ? JSON.parse(t.recurrence) : null,
      }))
    );
  } catch (error) {
    console.error("Error fetching tasks:", error);
    return NextResponse.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const { title, type, priority, time, description, tag, subtasks, recurrence } = body;
    // Permite data do cliente para tarefas/eventos futuros, fallback para dia lógico
    const activeDate = await getActiveDate(session.user.id);
    const date = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) && body.date >= activeDate
      ? body.date
      : activeDate;

    if (!title) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const existingTasks = await prisma.task.findMany({
      where: { userId: session.user.id, date },
      orderBy: { position: "desc" },
      take: 1,
    });

    const nextPosition = existingTasks.length > 0 ? (existingTasks[0].position ?? 0) + 1 : 0;

    const task = await prisma.task.create({
      data: {
        title,
        date,
        type: type || "normal",
        priority: priority || "medium",
        time,
        description: description || null,
        tag: tag || null,
        recurrence: recurrence ? JSON.stringify(recurrence) : null,
        position: nextPosition,
        completed: false,
        userId: session.user.id,
        ...(subtasks?.length > 0 && {
          subtasks: {
            create: subtasks.map((s: { text: string }, i: number) => ({
              text: s.text,
              position: i,
            })),
          },
        }),
      },
      include: { subtasks: { orderBy: { position: "asc" } } },
    });

    refreshAppBadge(session.user.id);

    return NextResponse.json({
      ...task,
      recurrence: task.recurrence ? JSON.parse(task.recurrence) : null,
    });
  } catch (error) {
    console.error("Error creating task:", error);
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}
