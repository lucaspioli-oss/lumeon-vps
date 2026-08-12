import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { getLevelInfo, checkLevelUp } from "@/lib/levels";
import { processTerritoryCaptureForSession } from "@/lib/strava-sync";
import { requireActivePlan } from "@/lib/require-plan";

// GET — list cardio sessions with pagination and filters
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));
    const type = searchParams.get("type");
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const where = {
      userId,
      ...(type && { activityType: type }),
      ...((from || to) && {
        date: {
          ...(from && { gte: from }),
          ...(to && { lte: to }),
        },
      }),
    };

    const [sessions, total] = await Promise.all([
      prisma.cardioSession.findMany({
        where,
        orderBy: { startedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.cardioSession.count({ where }),
    ]);

    return NextResponse.json({
      sessions,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error("[Cardio] Error listing sessions:", error);
    return NextResponse.json({ error: "Failed to load sessions" }, { status: 500 });
  }
}

// POST — create manual cardio session
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    const body = await request.json();
    const {
      activityType,
      date,
      startedAt,
      durationSec,
      distanceMeters,
      notes,
      title,
      encodedPolyline,
      status: sessionStatus,
      avgPaceSec,
      bestPaceSec,
      avgHeartRate,
      maxHeartRate,
      elevationGain,
      caloriesBurned,
    } = body;

    // Validate required fields
    if (!activityType || !["run", "walk", "bike", "swim", "hike"].includes(activityType)) {
      return NextResponse.json({ error: "Tipo de atividade inválido" }, { status: 400 });
    }
    if (!date || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: "Data obrigatória (YYYY-MM-DD)" }, { status: 400 });
    }
    if (!startedAt) {
      return NextResponse.json({ error: "Horário de início obrigatório" }, { status: 400 });
    }

    const status = sessionStatus || "active";
    if (!["active", "completed", "abandoned"].includes(status)) {
      return NextResponse.json({ error: "Status inválido" }, { status: 400 });
    }

    const cardioSession = await prisma.cardioSession.create({
      data: {
        userId,
        source: "manual",
        activityType,
        date,
        startedAt: new Date(startedAt),
        durationSec: durationSec ? Number(durationSec) : null,
        distanceMeters: distanceMeters ? Number(distanceMeters) : null,
        avgPaceSec: avgPaceSec ? Number(avgPaceSec) : null,
        bestPaceSec: bestPaceSec ? Number(bestPaceSec) : null,
        avgHeartRate: avgHeartRate ? Number(avgHeartRate) : null,
        maxHeartRate: maxHeartRate ? Number(maxHeartRate) : null,
        elevationGain: elevationGain ? Number(elevationGain) : null,
        caloriesBurned: caloriesBurned ? Number(caloriesBurned) : null,
        encodedPolyline: encodedPolyline || null,
        notes: notes?.trim() || null,
        title: title?.trim() || null,
        status,
      },
    });

    let xpEarned = 0;
    let coinsEarned = 0;
    let leveledUp = false;
    let newLevel = 0;
    let newTitle = "";
    let newBadges: Array<Record<string, unknown>> = [];

    // Award rewards if created as completed
    if (status === "completed") {
      xpEarned += REWARDS.CARDIO_COMPLETE.xp;
      coinsEarned += REWARDS.CARDIO_COMPLETE.coins;

      // Distance bonuses
      const dist = distanceMeters ? Number(distanceMeters) : 0;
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
        detail: `Cardio: ${activityType}${dist > 0 ? ` (${(dist / 1000).toFixed(1)}km)` : ""}`,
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

      // Process territory if polyline provided
      if (encodedPolyline) {
        processTerritoryCaptureForSession(userId, cardioSession.id, encodedPolyline).catch(err => {
          console.error("[Cardio] Territory capture failed:", err);
        });
      }
    }

    return NextResponse.json({
      session: cardioSession,
      xp: xpEarned,
      coins: coinsEarned,
      leveledUp,
      newLevel,
      newTitle,
      newBadges,
    });
  } catch (error) {
    console.error("[Cardio] Error creating session:", error);
    return NextResponse.json({ error: "Failed to create session" }, { status: 500 });
  }
}
