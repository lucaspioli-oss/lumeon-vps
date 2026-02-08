import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { getServerDate } from "@/lib/server-date";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { title, date, type, priority, time, completed } = body;

    const existing = await prisma.task.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const wasCompleted = existing.completed;
    const isNowCompleted = completed === true;

    // SEGURANÇA: Usa data do servidor
    const today = getServerDate();
    const isToday = existing.date === today;

    const task = await prisma.task.update({
      where: { id },
      data: {
        title,
        date,
        type,
        priority,
        time,
        completed,
        completedAt: isNowCompleted && !wasCompleted ? new Date() : existing.completedAt,
      },
    });

    let xp = 0;
    let coins = 0;

    // Só dá XP/coins se completar pela primeira vez E for tarefa de hoje
    if (isNowCompleted && !wasCompleted && isToday) {
      const currentStats = await prisma.userStats.findUnique({
        where: { userId: session.user.id },
      });
      const previousXp = currentStats?.totalXp ?? 0;
      const newXp = previousXp + REWARDS.TASK_COMPLETE.xp;
      const { level, title: levelTitle } = calculateLevel(newXp);

      await prisma.userStats.upsert({
        where: { userId: session.user.id },
        create: {
          userId: session.user.id,
          totalXp: REWARDS.TASK_COMPLETE.xp,
          totalCoins: REWARDS.TASK_COMPLETE.coins,
          globalStreak: 0,
          level,
          title: levelTitle,
        },
        update: {
          totalXp: { increment: REWARDS.TASK_COMPLETE.xp },
          totalCoins: { increment: REWARDS.TASK_COMPLETE.coins },
          level,
          title: levelTitle,
        },
      });

      xp = REWARDS.TASK_COMPLETE.xp;
      coins = REWARDS.TASK_COMPLETE.coins;
    }

    return NextResponse.json({ task, xp, coins });
  } catch (error) {
    console.error("Error updating task:", error);
    return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.task.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    await prisma.task.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting task:", error);
    return NextResponse.json({ error: "Failed to delete task" }, { status: 500 });
  }
}
