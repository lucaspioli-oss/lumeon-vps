import { prisma } from "@/lib/db";
import {
  getAuthedStravaClient,
  fetchStravaActivities,
  fetchStravaActivityDetail,
} from "@/lib/strava";
import type { StravaActivity } from "@/lib/strava";
import { polylineToH3Cells, captureHexes } from "@/lib/territory";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { createNotification } from "@/lib/in-app-notifications";
import { format } from "date-fns";

// ─── Activity Type Mapping ───────────────────────────────────

const STRAVA_TYPE_MAP: Record<string, string> = {
  Run: "run",
  Trail: "run",
  TrailRun: "run",
  VirtualRun: "run",
  Ride: "bike",
  VirtualRide: "bike",
  EBikeRide: "bike",
  GravelRide: "bike",
  MountainBikeRide: "bike",
  Walk: "walk",
  Hike: "hike",
  Swim: "swim",
};

function mapActivityType(stravaType: string): string {
  return STRAVA_TYPE_MAP[stravaType] ?? "run";
}

// ─── syncStravaActivity (webhook handler) ────────────────────

export async function syncStravaActivity(
  stravaAthleteId: number,
  stravaActivityId: number
): Promise<void> {
  // 1. Find the StravaIntegration by athleteId
  const integration = await prisma.stravaIntegration.findUnique({
    where: { stravaAthleteId },
  });

  if (!integration) {
    console.warn(`[strava-sync] No integration found for athlete ${stravaAthleteId}`);
    return;
  }

  const userId = integration.userId;

  // 2. Get authed client (auto-refresh token if needed)
  const client = await getAuthedStravaClient(userId);
  if (!client) {
    console.warn(`[strava-sync] Could not authenticate for user ${userId}`);
    return;
  }

  // 3. Check if already synced (dedup by stravaActivityId)
  const existing = await prisma.cardioSession.findUnique({
    where: { stravaActivityId: String(stravaActivityId) },
  });
  if (existing) {
    console.log(`[strava-sync] Activity ${stravaActivityId} already synced, skipping`);
    return;
  }

  // 4. Fetch activity detail from Strava API
  let activity;
  try {
    activity = await fetchStravaActivityDetail(client.accessToken, stravaActivityId);
  } catch (err) {
    console.error(`[strava-sync] Failed to fetch activity ${stravaActivityId}:`, err);
    return;
  }

  // 5. Upsert the CardioSession
  const session = await upsertCardioSession(userId, activity);

  // 6. Process territory capture if polyline is available
  const polyline = activity.map?.summary_polyline || activity.map?.polyline;
  let territoryResult = { captured: 0, stolen: 0 };
  if (polyline && polyline.length > 0) {
    try {
      territoryResult = await processTerritoryCaptureForSession(
        userId,
        session.id,
        polyline
      );
    } catch (err) {
      console.error(`[strava-sync] Territory capture failed for activity ${stravaActivityId}:`, err);
    }
  }

  // 7. Award XP/coins
  const rewards = await awardCardioRewards(
    userId,
    activity.distance,
    activity.name || mapActivityType(activity.type)
  );

  // 8. Check badges (trigger: "cardio")
  await checkBadges(userId, "cardio", {
    activityType: mapActivityType(activity.type),
    distanceMeters: activity.distance,
    durationSec: activity.moving_time,
  }).catch((err) =>
    console.error("[strava-sync] Badge check (cardio) failed:", err)
  );

  // 9. Check territory badges if hexes were captured
  if (territoryResult.captured > 0 || territoryResult.stolen > 0) {
    await checkBadges(userId, "territory", {
      hexesCaptured: territoryResult.captured,
      hexesStolen: territoryResult.stolen,
    }).catch((err) =>
      console.error("[strava-sync] Badge check (territory) failed:", err)
    );
  }

  // 10. Log audit
  await logAudit({
    userId,
    action: "xp_earn",
    amount: rewards.xp,
    field: "totalXp",
    source: "strava",
    detail: `Strava sync: ${activity.name} (${mapActivityType(activity.type)}, ${(activity.distance / 1000).toFixed(1)}km) — +${rewards.xp}XP +${rewards.coins} coins | Territory: ${territoryResult.captured} captured, ${territoryResult.stolen} stolen`,
  }).catch((err) => console.error("[strava-sync] Audit log failed:", err));

  // Update lastSyncAt
  await prisma.stravaIntegration.update({
    where: { id: integration.id },
    data: { lastSyncAt: new Date() },
  }).catch(() => {});

  console.log(
    `[strava-sync] Synced activity ${stravaActivityId} for user ${userId}: +${rewards.xp}XP +${rewards.coins}coins, ${territoryResult.captured} hexes captured`
  );
}

// ─── syncRecentActivities (initial connect / manual sync) ────

export async function syncRecentActivities(
  userId: string,
  days: number = 30
): Promise<number> {
  const client = await getAuthedStravaClient(userId);
  if (!client) {
    console.warn(`[strava-sync] Could not authenticate for user ${userId}`);
    return 0;
  }

  const after = Math.floor(Date.now() / 1000) - days * 24 * 60 * 60;
  let synced = 0;
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    let activities: StravaActivity[];
    try {
      activities = await fetchStravaActivities(client.accessToken, after, undefined, page);
    } catch (err) {
      console.error(`[strava-sync] Failed to fetch activities page ${page}:`, err);
      break;
    }

    if (activities.length === 0) {
      hasMore = false;
      break;
    }

    for (const activity of activities) {
      // Skip if already synced
      const existing = await prisma.cardioSession.findUnique({
        where: { stravaActivityId: String(activity.id) },
      });
      if (existing) continue;

      // Fetch full detail for polyline and splits
      let detail;
      try {
        detail = await fetchStravaActivityDetail(client.accessToken, activity.id);
      } catch {
        // Use the list-level data if detail fetch fails
        detail = activity;
      }

      // Upsert session
      const session = await upsertCardioSession(userId, detail);

      // Process territory
      const polyline =
        "map" in detail && detail.map
          ? detail.map.summary_polyline || detail.map.polyline
          : undefined;
      if (polyline && polyline.length > 0) {
        try {
          await processTerritoryCaptureForSession(userId, session.id, polyline);
        } catch (err) {
          console.error(`[strava-sync] Territory capture failed for activity ${activity.id}:`, err);
        }
      }

      // Award rewards
      await awardCardioRewards(
        userId,
        activity.distance,
        activity.name || mapActivityType(activity.type)
      );

      synced++;
    }

    // Strava returns max 50 per page
    if (activities.length < 50) {
      hasMore = false;
    } else {
      page++;
    }
  }

  // Update lastSyncAt
  if (synced > 0) {
    await prisma.stravaIntegration.update({
      where: { userId },
      data: { lastSyncAt: new Date() },
    }).catch(() => {});

    // Check badges once after bulk sync
    await checkBadges(userId, "cardio").catch(() => {});
    await checkBadges(userId, "territory").catch(() => {});

    await logAudit({
      userId,
      action: "xp_earn",
      source: "strava",
      detail: `Bulk sync: ${synced} activities imported (last ${days} days)`,
    }).catch(() => {});
  }

  console.log(`[strava-sync] Bulk sync for user ${userId}: ${synced} activities imported`);
  return synced;
}

// ─── upsertCardioSession (internal) ──────────────────────────

async function upsertCardioSession(
  userId: string,
  activity: StravaActivity
) {
  const activityType = mapActivityType(activity.type);
  const startDate = new Date(activity.start_date);
  const dateStr = format(startDate, "yyyy-MM-dd");

  // Compute average pace (sec/km) from average speed (m/s)
  const avgPaceSec =
    activity.average_speed > 0
      ? Math.round(1000 / activity.average_speed)
      : null;
  const bestPaceSec =
    activity.max_speed > 0
      ? Math.round(1000 / activity.max_speed)
      : null;

  const polyline = activity.map?.summary_polyline || activity.map?.polyline || null;

  return prisma.cardioSession.upsert({
    where: { stravaActivityId: String(activity.id) },
    create: {
      userId,
      source: "strava",
      stravaActivityId: String(activity.id),
      activityType,
      date: dateStr,
      startedAt: startDate,
      finishedAt: new Date(startDate.getTime() + activity.elapsed_time * 1000),
      durationSec: activity.moving_time,
      distanceMeters: activity.distance,
      avgPaceSec,
      bestPaceSec,
      avgHeartRate: activity.average_heartrate
        ? Math.round(activity.average_heartrate)
        : null,
      maxHeartRate: activity.max_heartrate
        ? Math.round(activity.max_heartrate)
        : null,
      elevationGain: activity.total_elevation_gain,
      caloriesBurned: activity.calories ?? null,
      encodedPolyline: polyline,
      title: activity.name || null,
      status: "completed",
    },
    update: {
      activityType,
      durationSec: activity.moving_time,
      distanceMeters: activity.distance,
      avgPaceSec,
      bestPaceSec,
      avgHeartRate: activity.average_heartrate
        ? Math.round(activity.average_heartrate)
        : null,
      maxHeartRate: activity.max_heartrate
        ? Math.round(activity.max_heartrate)
        : null,
      elevationGain: activity.total_elevation_gain,
      caloriesBurned: activity.calories ?? null,
      encodedPolyline: polyline,
      title: activity.name || null,
    },
  });
}

// ─── awardCardioRewards (internal) ───────────────────────────

async function awardCardioRewards(
  userId: string,
  distanceMeters: number,
  sessionTitle: string
): Promise<{ xp: number; coins: number }> {
  let xp = REWARDS.CARDIO_COMPLETE.xp;
  let coins = REWARDS.CARDIO_COMPLETE.coins;

  const distanceKm = distanceMeters / 1000;

  // Distance bonuses (cumulative)
  if (distanceKm >= 10) {
    xp += REWARDS.CARDIO_10K.xp;
    coins += REWARDS.CARDIO_10K.coins;
  } else if (distanceKm >= 5) {
    xp += REWARDS.CARDIO_5K.xp;
    coins += REWARDS.CARDIO_5K.coins;
  }

  // Apply rewards to UserStats
  const stats = await prisma.userStats.findUnique({ where: { userId } });
  if (!stats) return { xp: 0, coins: 0 };

  const previousXp = stats.totalXp;
  const newXp = previousXp + xp;
  const newCoins = stats.totalCoins + coins;

  // Check for level up
  const { level: newLevel, title: newTitle } = calculateLevel(newXp);
  const leveledUp = newLevel > stats.level;

  await prisma.userStats.update({
    where: { userId },
    data: {
      totalXp: newXp,
      totalCoins: newCoins,
      ...(leveledUp && { level: newLevel, title: newTitle }),
    },
  });

  // If leveled up, create notification
  if (leveledUp) {
    createNotification({
      userId,
      type: "level_up",
      title: "Novo nível!",
      body: `Você alcançou o nível ${newLevel} — ${newTitle}! Continue assim!`,
      metadata: { level: newLevel, title: newTitle, source: "cardio" },
    }).catch(() => {});

    logAudit({
      userId,
      action: "level_up",
      field: "level",
      before: stats.level,
      after: newLevel,
      source: "strava",
      detail: `Level up: ${stats.level} → ${newLevel} (${newTitle}) via cardio "${sessionTitle}"`,
      snapshot: true,
    }).catch(() => {});
  }

  return { xp, coins };
}

// ─── processTerritoryCaptureForSession ───────────────────────

export async function processTerritoryCaptureForSession(
  userId: string,
  sessionId: string,
  encodedPolyline: string
): Promise<{ captured: number; stolen: number }> {
  // 1. Get user's friend list (accepted friendships only)
  const friendships = await prisma.friendship.findMany({
    where: {
      status: "accepted",
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    },
    select: { requesterId: true, addresseeId: true },
  });

  const friendIds = friendships.map((f) =>
    f.requesterId === userId ? f.addresseeId : f.requesterId
  );

  // 2. Decode polyline to H3 cell indices
  const h3Cells = polylineToH3Cells(encodedPolyline);
  if (h3Cells.length === 0) return { captured: 0, stolen: 0 };

  // 3. Capture hexes (competitive — can steal from friends)
  // captureHexes already handles TerritoryStats updates for both attacker and victims
  const result = await captureHexes(userId, sessionId, h3Cells, friendIds);

  // 4. Update run count in TerritoryStats
  await prisma.territoryStats.upsert({
    where: { userId },
    create: { userId, totalRunCount: 1 },
    update: { totalRunCount: { increment: 1 } },
  });

  // 5. Notify victims if hexes were stolen
  if (result.stolen > 0 && Object.keys(result.victims).length > 0) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    const userName = user?.name || "Alguém";

    for (const [previousOwnerId, hexCount] of Object.entries(result.victims)) {
      createNotification({
        userId: previousOwnerId,
        actorId: userId,
        type: "territory_stolen",
        title: "⚔️ Território Invadido!",
        body: `${userName} conquistou ${hexCount} hexágono${hexCount > 1 ? "s" : ""} seu${hexCount > 1 ? "s" : ""}!`,
        icon: "map-pin",
        actionUrl: "/training?tab=cardio",
        metadata: { stolenBy: userId, hexCount, sessionId },
      }).catch(() => {});

      // Log for hex_steal badge tracking
      logAudit({
        userId,
        action: "hex_steal",
        source: "territory",
        detail: `Roubou ${hexCount} hexágonos de ${previousOwnerId}`,
      }).catch(() => {});
    }
  }

  // 6. Award territory-specific rewards
  const totalCaptured = result.captured + result.stolen;

  if (totalCaptured >= 50) {
    await prisma.userStats.update({
      where: { userId },
      data: {
        totalXp: { increment: REWARDS.TERRITORY_CAPTURE_50.xp },
        totalCoins: { increment: REWARDS.TERRITORY_CAPTURE_50.coins },
      },
    }).catch(() => {});
  } else if (totalCaptured >= 10) {
    await prisma.userStats.update({
      where: { userId },
      data: {
        totalXp: { increment: REWARDS.TERRITORY_CAPTURE_10.xp },
        totalCoins: { increment: REWARDS.TERRITORY_CAPTURE_10.coins },
      },
    }).catch(() => {});
  }

  if (result.stolen > 0) {
    await prisma.userStats.update({
      where: { userId },
      data: {
        totalXp: { increment: REWARDS.TERRITORY_STEAL.xp },
        totalCoins: { increment: REWARDS.TERRITORY_STEAL.coins },
      },
    }).catch(() => {});
  }

  return { captured: result.captured, stolen: result.stolen };
}
