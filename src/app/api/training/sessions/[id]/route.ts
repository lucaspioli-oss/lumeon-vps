import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { getLevelInfo, checkLevelUp } from "@/lib/levels";
import { requireActivePlan } from "@/lib/require-plan";

// GET — get session with all sets
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id } = await params;

    const workoutSession = await prisma.workoutSession.findFirst({
      where: { id, userId },
      include: {
        sets: {
          orderBy: [{ exerciseName: "asc" }, { setNumber: "asc" }],
        },
      },
    });

    if (!workoutSession) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json(workoutSession);
  } catch (error) {
    console.error("[Training] Error fetching session:", error);
    return NextResponse.json({ error: "Failed to load session" }, { status: 500 });
  }
}

// DELETE — descarta a sessão por completo (sair sem salvar).
// Remove a sessão e suas séries (cascade). Usado pelo botão "voltar/sair sem salvar".
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id } = await params;

    const existing = await prisma.workoutSession.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await prisma.workoutSession.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Training] Error deleting session:", error);
    return NextResponse.json({ error: "Failed to delete session" }, { status: 500 });
  }
}

// PUT — update session (finish or abandon)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id } = await params;

    const existing = await prisma.workoutSession.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await request.json();
    const { status: newStatus, notes, durationSec: providedDuration } = body;

    if (!newStatus || !["completed", "abandoned"].includes(newStatus)) {
      return NextResponse.json({ error: "Status invalido" }, { status: 400 });
    }

    const now = new Date();

    if (newStatus === "abandoned") {
      const updated = await prisma.workoutSession.update({
        where: { id },
        data: {
          status: "abandoned",
          finishedAt: now,
          durationSec: providedDuration ?? Math.round((now.getTime() - existing.startedAt.getTime()) / 1000),
          ...(notes !== undefined && { notes }),
        },
        include: { sets: true },
      });
      return NextResponse.json({ session: updated, xp: 0, coins: 0, newBadges: [] });
    }

    // status === "completed"
    const finishedAt = now;
    const durationSec = providedDuration ?? Math.round((finishedAt.getTime() - existing.startedAt.getTime()) / 1000);

    // Update session
    const updatedSession = await prisma.workoutSession.update({
      where: { id },
      data: {
        status: "completed",
        finishedAt,
        durationSec,
        ...(notes !== undefined && { notes }),
      },
      include: { sets: true },
    });

    // Calculate XP/coins
    let xpEarned = REWARDS.WORKOUT_COMPLETE.xp;
    let coinsEarned = REWARDS.WORKOUT_COMPLETE.coins;

    // Check if all planned sets are completed (compare with template targets)
    if (existing.templateId) {
      const templateExercises = await prisma.workoutExercise.findMany({
        where: { templateId: existing.templateId },
        select: { targetSets: true },
      });

      if (templateExercises.length > 0) {
        const totalTargetSets = templateExercises.reduce((sum, ex) => sum + ex.targetSets, 0);
        const completedSets = updatedSession.sets.filter(s => !s.isWarmup).length;

        if (completedSets >= totalTargetSets) {
          xpEarned += REWARDS.WORKOUT_ALL_SETS_BONUS.xp;
          coinsEarned += REWARDS.WORKOUT_ALL_SETS_BONUS.coins;
        }
      }
    }

    // Award XP/coins
    const stats = await prisma.userStats.findUnique({ where: { userId } });
    const prevXp = stats?.totalXp ?? 0;
    const newXp = prevXp + xpEarned;
    const levelInfo = getLevelInfo(newXp);
    const levelUp = checkLevelUp(prevXp, newXp);

    await prisma.userStats.upsert({
      where: { userId },
      create: {
        userId,
        totalXp: xpEarned,
        totalCoins: coinsEarned,
        level: levelInfo.level,
        title: levelInfo.title,
        globalStreak: 0,
      },
      update: {
        totalXp: { increment: xpEarned },
        totalCoins: { increment: coinsEarned },
        level: levelInfo.level,
        title: levelInfo.title,
      },
    });

    // Audit log
    logAudit({
      userId,
      action: "xp_earn",
      amount: xpEarned,
      field: "totalXp",
      before: prevXp,
      after: newXp,
      source: "training",
      detail: `Treino: ${existing.templateName || "Livre"}`,
    }).catch(() => {});

    if (levelUp.leveledUp) {
      logAudit({
        userId,
        action: "level_up",
        amount: levelUp.newLevel,
        field: "level",
        before: stats?.level ?? 1,
        after: levelUp.newLevel,
        source: "training",
        detail: `Level ${levelUp.newLevel}: ${levelUp.newTitle}`,
        snapshot: true,
      }).catch(() => {});
    }

    // Check training badges
    const newBadges = await checkBadges(userId, "training");

    return NextResponse.json({
      session: updatedSession,
      xp: xpEarned,
      coins: coinsEarned,
      leveledUp: levelUp.leveledUp,
      newLevel: levelUp.newLevel,
      newTitle: levelUp.newTitle,
      newBadges: newBadges.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("[Training] Error updating session:", error);
    return NextResponse.json({ error: "Failed to update session" }, { status: 500 });
  }
}
