import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel, checkLevelUp } from "@/lib/levels";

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

    const updated = await prisma.reminder.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.note !== undefined && { note: body.note }),
        ...(body.amount !== undefined && { amount: body.amount }),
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
    }

    return NextResponse.json({
      reminder: updated,
      xp,
      coins,
      leveledUp,
      newLevel,
      newTitle,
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
