/**
 * Recompensa de sessão de cardio (XP + coins + level up).
 *
 * Extraído de `strava-sync.ts` sem mudança de comportamento para que a ingestão de
 * wearable use exatamente a mesma régua — duas tabelas de recompensa para a mesma
 * corrida seria a primeira coisa a gerar reclamação.
 */

import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { logAudit } from "@/lib/audit";
import { createNotification } from "@/lib/in-app-notifications";

export async function awardCardioRewards(
  userId: string,
  distanceMeters: number,
  sessionTitle: string,
  source = "strava"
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

  const newXp = stats.totalXp + xp;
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
      source,
      detail: `Level up: ${stats.level} → ${newLevel} (${newTitle}) via cardio "${sessionTitle}"`,
      snapshot: true,
    }).catch(() => {});
  }

  return { xp, coins };
}
