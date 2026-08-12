import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel, checkLevelUp } from "@/lib/levels";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { normalizeDueTime, normalizeRecurrence } from "@/lib/validations/reminders";
import { requireActivePlan } from "@/lib/require-plan";

// PUT — resolver, editar ou restaurar lembrete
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

    const existing = await prisma.reminder.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Restaurar lembrete (do histórico de volta pra ativo)
    if (body.restore === true) {
      const updated = await prisma.reminder.update({
        where: { id },
        data: {
          resolved: false,
          resolvedAt: null,
          deletedAt: null,
        },
      });
      return NextResponse.json({ reminder: updated });
    }

    const isResolving = body.resolved === true && !existing.resolved;

    // Validate dueDate if provided
    let dueDateUpdate: Record<string, unknown> = {};
    if (body.dueDate !== undefined) {
      if (body.dueDate === null || body.dueDate === "") {
        dueDateUpdate = { dueDate: null };
      } else if (typeof body.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)) {
        dueDateUpdate = { dueDate: body.dueDate };
      }
    }

    // dueDate efetivo após este PUT (o que vai ficar gravado) — decide se hora/recorrência
    // sobrevivem. Consistente com dueDateUpdate: se a data foi setada (incl. null), usa ela;
    // senão, mantém a já gravada.
    const effectiveDueDate =
      "dueDate" in dueDateUpdate
        ? (dueDateUpdate.dueDate as string | null)
        : existing.dueDate;

    // Se a data caiu pra null neste PUT, zera hora/recorrência junto — mesmo que o cliente
    // não as tenha mandado (defensivo; o Flutter já zera os três juntos).
    const clearedDueDate = "dueDate" in dueDateUpdate && dueDateUpdate.dueDate === null;

    const timeRecurrenceUpdate: Record<string, unknown> = {};
    if (body.dueTime !== undefined) {
      timeRecurrenceUpdate.dueTime = normalizeDueTime(body.dueTime, !!effectiveDueDate);
    } else if (clearedDueDate) {
      timeRecurrenceUpdate.dueTime = null;
    }
    if (body.recurrence !== undefined) {
      timeRecurrenceUpdate.recurrence = normalizeRecurrence(body.recurrence, !!effectiveDueDate);
    } else if (clearedDueDate) {
      timeRecurrenceUpdate.recurrence = null;
    }

    const updated = await prisma.reminder.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.note !== undefined && { note: body.note }),
        ...(body.amount !== undefined && { amount: body.amount }),
        ...dueDateUpdate,
        ...timeRecurrenceUpdate,
        ...(body.urgent !== undefined && { urgent: body.urgent === true }),
        ...(body.resolved !== undefined && {
          resolved: body.resolved,
          resolvedAt: body.resolved ? new Date() : null,
        }),
      },
    });

    let xp = 0;
    let coins = 0;
    let leveledUp = false;
    let newLevel = 0;
    let newTitle = "";

    // Dar XP ao resolver
    if (isResolving) {
      xp = REWARDS.REMINDER_RESOLVE.xp;
      coins = REWARDS.REMINDER_RESOLVE.coins;

      const currentStats = await prisma.userStats.findUnique({
        where: { userId: session.user.id },
      });

      const previousXp = currentStats?.totalXp ?? 0;
      const updatedXp = previousXp + xp;
      const { level, title } = calculateLevel(updatedXp);
      const levelUp = checkLevelUp(previousXp, updatedXp);
      leveledUp = levelUp.leveledUp;
      newLevel = levelUp.newLevel;
      newTitle = levelUp.newTitle;

      await prisma.userStats.upsert({
        where: { userId: session.user.id },
        create: {
          userId: session.user.id,
          totalXp: xp,
          totalCoins: coins,
          globalStreak: 0,
          level,
          title,
        },
        update: {
          totalXp: { increment: xp },
          totalCoins: { increment: coins },
          level,
          title,
        },
      });

      logAudit({ userId: session.user.id, action: "xp_earn", amount: xp, field: "totalXp", before: previousXp, after: updatedXp, source: "reminder", detail: existing.title }).catch(() => {});
      if (leveledUp) {
        logAudit({ userId: session.user.id, action: "level_up", amount: newLevel, field: "level", before: currentStats?.level ?? 1, after: newLevel, source: "reminder", detail: `Level ${newLevel}: ${newTitle}`, snapshot: true }).catch(() => {});
      }
    }

    const newBadges = isResolving ? await checkBadges(session.user.id, "reminder") : [];

    return NextResponse.json({
      reminder: updated,
      xp,
      coins,
      leveledUp,
      newLevel,
      newTitle,
      newBadges: newBadges.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to update reminder" }, { status: 500 });
  }
}

// DELETE — soft delete (marca como excluído)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { id } = await params;

    const existing = await prisma.reminder.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await prisma.reminder.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Failed to delete reminder" }, { status: 500 });
  }
}
