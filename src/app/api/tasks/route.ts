import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { getServerDate } from "@/lib/server-date";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const week = searchParams.get("week");
    // SEGURANÇA: Usa data do servidor
    const date = getServerDate();

    let whereClause: any = { userId: session.user.id };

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
    } else {
      whereClause.date = date;
    }

    const tasks = await prisma.task.findMany({
      where: whereClause,
      orderBy: [
        { date: "asc" },
        { position: "asc" },
      ],
    });

    return NextResponse.json(tasks);
  } catch (error) {
    console.error("Error fetching tasks:", error);
    return NextResponse.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { title, type, priority, time } = body;
    // Permite data do cliente para tarefas/eventos futuros, fallback para data do servidor
    const serverDate = getServerDate();
    const date = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) && body.date >= serverDate
      ? body.date
      : serverDate;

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
        position: nextPosition,
        completed: false,
        userId: session.user.id,
      },
    });

    return NextResponse.json(task);
  } catch (error) {
    console.error("Error creating task:", error);
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}
