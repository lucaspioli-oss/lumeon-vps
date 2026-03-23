import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel, checkLevelUp } from "@/lib/levels";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";

// PUT — resolver, editar ou restaurar lembrete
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

    const updated = await prisma.reminder.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.note !== undefined && { note: body.note }),
        ...(body.amount !== undefined && { amount: body.amount }),
        ...dueDateUpdate,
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
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
