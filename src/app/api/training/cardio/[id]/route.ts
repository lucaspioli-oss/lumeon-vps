import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { getLevelInfo, checkLevelUp } from "@/lib/levels";
import { processTerritoryCaptureForSession } from "@/lib/strava-sync";
import { requireActivePlan } from "@/lib/require-plan";

// GET — get single cardio session detail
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

    const cardioSession = await prisma.cardioSession.findFirst({
      where: { id, userId },
    });

    if (!cardioSession) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json(cardioSession);
  } catch (error) {
    console.error("[Cardio] Error fetching session:", error);
    return NextResponse.json({ error: "Failed to load session" }, { status: 500 });
  }
}

// PUT — update session (complete, abandon, or edit)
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

    const existing = await prisma.cardioSession.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await request.json();
    const {
      status: newStatus,
      durationSec,
      distanceMeters,
      notes,
      title,
      finishedAt,
      encodedPolyline,
      avgPaceSec,
      bestPaceSec,
      avgHeartRate,
      maxHeartRate,
      elevationGain,
      caloriesBurned,
    } = body;

    // Validate status if provided
    if (newStatus && !["active", "completed", "abandoned"].includes(newStatus)) {
      return NextResponse.json({ error: "Status inválido" }, { status: 400 });
    }

    const isCompleting = newStatus === "completed" && existing.status === "active";

    const updated = await prisma.cardioSession.update({
      where: { id },
      data: {
        ...(newStatus && { status: newStatus }),
        ...(durationSec !== undefined && { durationSec: Number(durationSec) }),
        ...(distanceMeters !== undefined && { distanceMeters: Number(distanceMeters) }),
        ...(notes !== undefined && { notes: notes?.trim() || null }),
        ...(title !== undefined && { title: title?.trim() || null }),
        ...(finishedAt !== undefined && { finishedAt: finishedAt ? new Date(finishedAt) : null }),
        ...(encodedPolyline !== undefined && { encodedPolyline: encodedPolyline || null }),
        ...(avgPaceSec !== undefined && { avgPaceSec: avgPaceSec ? Number(avgPaceSec) : null }),
        ...(bestPaceSec !== undefined && { bestPaceSec: bestPaceSec ? Number(bestPaceSec) : null }),
        ...(avgHeartRate !== undefined && { avgHeartRate: avgHeartRate ? Number(avgHeartRate) : null }),
        ...(maxHeartRate !== undefined && { maxHeartRate: maxHeartRate ? Number(maxHeartRate) : null }),
        ...(elevationGain !== undefined && { elevationGain: elevationGain ? Number(elevationGain) : null }),
        ...(caloriesBurned !== undefined && { caloriesBurned: caloriesBurned ? Number(caloriesBurned) : null }),
      },
    });

    let xpEarned = 0;
    let coinsEarned = 0;
    let leveledUp = false;
    let newLevel = 0;
    let newTitle = "";
    let newBadges: Array<Record<string, unknown>> = [];

    // Award rewards when transitioning from active to completed
    if (isCompleting) {
      xpEarned += REWARDS.CARDIO_COMPLETE.xp;
      coinsEarned += REWARDS.CARDIO_COMPLETE.coins;

      // Distance bonuses (use updated value or existing)
      const dist = distanceMeters !== undefined
        ? Number(distanceMeters)
        : (existing.distanceMeters ?? 0);
      if (dist >= 10000) {
        xpEarned += REWARDS.CARDIO_10K.xp;
        coinsEarned += REWARDS.CARDIO_10K.coins;
      } else if (dist >= 5000) {
        xpEarned += REWARDS.CARDIO_5K.xp;
        coinsEarned += REWARDS.CARDIO_5K.coins;
      }

      // Award XP/coins
      const stats = await prisma.userStats.findUnique({ where: { userId } });
      const prevXp = stats?.totalXp ?? 0;
      const updatedXp = prevXp + xpEarned;
      const levelInfo = getLevelInfo(updatedXp);
      const levelUp = checkLevelUp(prevXp, updatedXp);
      leveledUp = levelUp.leveledUp;
      newLevel = levelUp.newLevel;
      newTitle = levelUp.newTitle;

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
        after: updatedXp,
        source: "cardio",
        detail: `Cardio: ${existing.activityType}${dist > 0 ? ` (${(dist / 1000).toFixed(1)}km)` : ""}`,
      }).catch(() => {});

      if (leveledUp) {
        logAudit({
          userId,
          action: "level_up",
          amount: newLevel,
          field: "level",
          before: stats?.level ?? 1,
          after: newLevel,
          source: "cardio",
          detail: `Level ${newLevel}: ${newTitle}`,
          snapshot: true,
        }).catch(() => {});
      }

      // Check cardio badges
      const badgeResults = await checkBadges(userId, "cardio");
      newBadges = badgeResults.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() }));

      // Process territory if polyline provided (updated or existing)
      const polyline = encodedPolyline !== undefined ? encodedPolyline : existing.encodedPolyline;
      if (polyline) {
        processTerritoryCaptureForSession(userId, updated.id, polyline).catch(err => {
          console.error("[Cardio] Territory capture failed:", err);
        });
      }
    }

    return NextResponse.json({
      session: updated,
      xp: xpEarned,
      coins: coinsEarned,
      leveledUp,
      newLevel,
      newTitle,
      newBadges,
    });
  } catch (error) {
    console.error("[Cardio] Error updating session:", error);
    return NextResponse.json({ error: "Failed to update session" }, { status: 500 });
  }
}

// DELETE — delete session (only manual source)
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

    const existing = await prisma.cardioSession.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (existing.source !== "manual") {
      return NextResponse.json(
        { error: "Apenas sessões manuais podem ser excluídas" },
        { status: 403 }
      );
    }

    await prisma.cardioSession.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[Cardio] Error deleting session:", error);
    return NextResponse.json({ error: "Failed to delete session" }, { status: 500 });
  }
}
