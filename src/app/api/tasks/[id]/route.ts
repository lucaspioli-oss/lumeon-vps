import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { getActiveDate } from "@/lib/server-date";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { cancelAlertsForSource } from "@/server/estudos/cancel-activity-alerts";
import { requireActivePlan } from "@/lib/require-plan";
import { refreshAppBadge } from "@/lib/push";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { id } = await params;
    const body = await request.json();
    const { title, date, type, priority, time, completed, description, tag, recurrence, subtasks } = body;

    const existing = await prisma.task.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const wasCompleted = existing.completed;
    const isNowCompleted = completed === true;

    // Usa dia lógico (active day)
    const today = await getActiveDate(session.user.id);
    const isToday = existing.date === today;

    // Para completar tarefas do dia lógico, exigir check-in (Day não pode estar "pending")
    if (isToday && isNowCompleted && !wasCompleted) {
      const dayRecord = await prisma.day.findFirst({
        where: { date: today, userId: session.user.id },
        select: { status: true },
      });
      if (!dayRecord || dayRecord.status === "pending") {
        return NextResponse.json(
          { error: "CHECK_IN_REQUIRED", message: "Faça check-in antes de completar tarefas de hoje" },
          { status: 403 }
        );
      }
    }

    // Sync subtasks if provided
    if (subtasks !== undefined) {
      await prisma.subtask.deleteMany({ where: { taskId: id } });
      if (subtasks?.length > 0) {
        await prisma.subtask.createMany({
          data: subtasks.map((s: { text: string; completed?: boolean }, i: number) => ({
            text: s.text,
            completed: s.completed || false,
            position: i,
            taskId: id,
          })),
        });
      }
    }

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
        description: description !== undefined ? (description || null) : undefined,
        tag: tag !== undefined ? (tag || null) : undefined,
        recurrence: recurrence !== undefined ? (recurrence ? JSON.stringify(recurrence) : null) : undefined,
      },
      include: { subtasks: { orderBy: { position: "asc" } } },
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

      logAudit({ userId: session.user.id, action: "xp_earn", amount: xp, field: "totalXp", before: previousXp, after: newXp, source: "task", detail: existing.title }).catch(() => {});
    } else if (!isNowCompleted && wasCompleted && isToday) {
      // Desmarcar tarefa de hoje estorna o XP/coins ganho (espelha o undo de
      // hábitos em completions/toggle). Sem isso, marcar/desmarcar farma XP.
      const currentStats = await prisma.userStats.findUnique({
        where: { userId: session.user.id },
      });
      const previousXp = currentStats?.totalXp ?? 0;
      const newXp = Math.max(0, previousXp - REWARDS.TASK_COMPLETE.xp);
      const { level, title: levelTitle } = calculateLevel(newXp);

      await prisma.userStats.upsert({
        where: { userId: session.user.id },
        create: { userId: session.user.id, totalXp: 0, totalCoins: 0, globalStreak: 0, level: 1, title: "Iniciante" },
        update: {
          totalXp: { decrement: REWARDS.TASK_COMPLETE.xp },
          totalCoins: { decrement: REWARDS.TASK_COMPLETE.coins },
          level,
          title: levelTitle,
        },
      });

      xp = -REWARDS.TASK_COMPLETE.xp;
      coins = -REWARDS.TASK_COMPLETE.coins;

      logAudit({ userId: session.user.id, action: "xp_lose", amount: xp, field: "totalXp", before: previousXp, after: newXp, source: "task", detail: `Undo: ${existing.title} ${xp}xp` }).catch(() => {});
    }

    // Resolver (completar) uma entrega/prova Moodle materializada cancela seus alertas
    // push agendados — o aluno já deu conta do recado (no-op para tarefas comuns).
    if (isNowCompleted && !wasCompleted) {
      await cancelAlertsForSource(session.user.id, existing.sourceType, existing.sourceId);
    }

    const newBadges = (isNowCompleted && !wasCompleted) ? await checkBadges(session.user.id, "task", { date: existing.date }) : [];

    refreshAppBadge(session.user.id);

    return NextResponse.json({
      task: { ...task, recurrence: task.recurrence ? JSON.parse(task.recurrence) : null },
      xp,
      coins,
      newBadges: newBadges.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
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
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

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

    // Cancela alertas push de uma entrega/prova Moodle materializada (no-op p/ tarefas comuns).
    await cancelAlertsForSource(session.user.id, existing.sourceType, existing.sourceId);

    refreshAppBadge(session.user.id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting task:", error);
    return NextResponse.json({ error: "Failed to delete task" }, { status: 500 });
  }
}
