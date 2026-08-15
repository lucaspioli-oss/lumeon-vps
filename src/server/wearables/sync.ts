/**
 * Orquestra a sincronização de um wearable: puxa a janela, grava os sinais e
 * materializa os treinos como `CardioSession`.
 */

import { prisma } from "@/lib/db";
import { writeSignals } from "@/lib/signals/write";
import { awardCardioRewards } from "@/lib/cardio-rewards";
import { checkBadges } from "@/lib/badges";
import { getAuthedWearableClient } from "./tokens";
import { collectWhoopData } from "./whoop";
import { collectPolarData } from "./polar";
import type { ExternalWorkout, WearableProvider } from "./types";

/** Duas fontes descrevendo o MESMO treino: mesma largada com esta tolerância. */
const OVERLAP_WINDOW_MS = 10 * 60 * 1000;
/** …e duração dentro de 20% uma da outra. */
const DURATION_TOLERANCE = 0.8;

export interface SyncResult {
  signals: number;
  workouts: number;
}

function durationsMatch(a: number | null, b: number): boolean {
  if (!a || !b) return true; // sem duração para comparar, a janela de início decide
  const ratio = Math.min(a, b) / Math.max(a, b);
  return ratio >= DURATION_TOLERANCE;
}

/**
 * Grava o treino, sem duplicar o que outra fonte já registrou.
 *
 * XP é concedido UMA vez, na criação. Quando o treino já existe (mesma fonte) ou
 * quando outra marca já o registrou, a sessão é enriquecida com o que faltava e
 * nenhuma recompensa nova é paga — senão quem usa duas marcas ganharia XP dobrado
 * pela mesma corrida.
 */
async function upsertExternalWorkout(
  userId: string,
  workout: ExternalWorkout
): Promise<"created" | "updated" | "merged"> {
  const payload = {
    activityType: workout.activityType,
    durationSec: workout.durationSec || null,
    distanceMeters: workout.distanceMeters,
    avgHeartRate: workout.avgHeartRate,
    maxHeartRate: workout.maxHeartRate,
    caloriesBurned: workout.caloriesBurned,
    title: workout.title,
  };

  const existing = await prisma.cardioSession.findUnique({
    where: { source_externalId: { source: workout.source, externalId: workout.externalId } },
  });

  if (existing) {
    await prisma.cardioSession.update({ where: { id: existing.id }, data: payload });
    return "updated";
  }

  const overlapping = await prisma.cardioSession.findFirst({
    where: {
      userId,
      startedAt: {
        gte: new Date(workout.startedAt.getTime() - OVERLAP_WINDOW_MS),
        lte: new Date(workout.startedAt.getTime() + OVERLAP_WINDOW_MS),
      },
    },
    orderBy: { startedAt: "asc" },
  });

  if (overlapping && durationsMatch(overlapping.durationSec, workout.durationSec)) {
    // Enriquece só o que está faltando — a fonte que registrou primeiro continua
    // sendo a dona da sessão.
    await prisma.cardioSession.update({
      where: { id: overlapping.id },
      data: {
        distanceMeters: overlapping.distanceMeters ?? workout.distanceMeters,
        avgHeartRate: overlapping.avgHeartRate ?? workout.avgHeartRate,
        maxHeartRate: overlapping.maxHeartRate ?? workout.maxHeartRate,
        caloriesBurned: overlapping.caloriesBurned ?? workout.caloriesBurned,
        durationSec: overlapping.durationSec ?? workout.durationSec,
      },
    });
    return "merged";
  }

  await prisma.cardioSession.create({
    data: {
      userId,
      source: workout.source,
      externalId: workout.externalId,
      date: workout.date,
      startedAt: workout.startedAt,
      finishedAt: workout.finishedAt,
      status: "completed",
      ...payload,
    },
  });

  await awardCardioRewards(
    userId,
    workout.distanceMeters ?? 0,
    workout.title ?? workout.activityType,
    workout.source
  );

  await checkBadges(userId, "cardio", {
    activityType: workout.activityType,
    distanceMeters: workout.distanceMeters ?? 0,
    durationSec: workout.durationSec,
  }).catch((err) => console.error("[wearables] badge check (cardio) falhou:", err));

  return "created";
}

/**
 * Sincroniza `days` dias do provider para o usuário. Idempotente: rodar de novo na
 * mesma janela não duplica sinal nem sessão.
 */
export async function syncWearable(
  userId: string,
  provider: WearableProvider,
  days = 30
): Promise<SyncResult> {
  const client = await getAuthedWearableClient(userId, provider);
  if (!client) {
    console.warn(`[wearables] ${provider}: sem cliente autenticado para ${userId}`);
    return { signals: 0, workouts: 0 };
  }

  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);

  const data =
    provider === "whoop"
      ? await collectWhoopData(userId, client.accessToken, start, end)
      : await collectPolarData(userId, client.accessToken, start, end);

  const signals = await writeSignals(data.signals);

  let workouts = 0;
  for (const workout of data.workouts) {
    try {
      const outcome = await upsertExternalWorkout(userId, workout);
      if (outcome === "created") workouts++;
    } catch (err) {
      console.error(`[wearables] ${provider}: falha ao gravar treino ${workout.externalId}:`, err);
    }
  }

  await prisma.wearableIntegration
    .update({ where: { id: client.integrationId }, data: { lastSyncAt: new Date() } })
    .catch(() => {});

  console.log(
    `[wearables] ${provider}: ${userId} → ${signals} sinais, ${workouts} treinos novos (${days}d)`
  );

  return { signals, workouts };
}
