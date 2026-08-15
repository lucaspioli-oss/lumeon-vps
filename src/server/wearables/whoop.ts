/**
 * Cliente Whoop (API v2 — a v1 foi descontinuada, nascemos direto na v2).
 *
 * É a fonte que sozinha prova a tese: recovery, HRV, sono e strain no mesmo lugar.
 *
 * ⚠️ Só entra medição pontuada (`score_state === "SCORED"`). Leitura pendente ou
 * não pontuável tem os campos de score vazios; deixar isso virar zero envenenaria a
 * correlação inteira — um dia de "recovery 0" que nunca existiu.
 */

import type { SignalWrite } from "@/lib/signals/write";
import { toLocalDate } from "./local-date";
import type { ExternalWorkout } from "./types";

const WHOOP_API = "https://api.prod.whoop.com/developer";
const PAGE_LIMIT = 25; // teto da API

type ScoreState = "SCORED" | "PENDING_SCORE" | "UNSCORABLE";

interface WhoopPage<T> {
  records: T[];
  next_token?: string | null;
}

interface WhoopSleep {
  id: string;
  start: string;
  end: string;
  timezone_offset?: string | null;
  nap?: boolean;
  score_state: ScoreState;
  score?: {
    sleep_performance_percentage?: number | null;
    stage_summary?: {
      total_in_bed_time_milli?: number | null;
      total_awake_time_milli?: number | null;
    } | null;
  } | null;
}

interface WhoopRecovery {
  cycle_id: number | string;
  sleep_id: string;
  score_state: ScoreState;
  score?: {
    recovery_score?: number | null;
    resting_heart_rate?: number | null;
    hrv_rmssd_milli?: number | null;
  } | null;
}

interface WhoopCycle {
  id: number | string;
  start: string;
  end?: string | null;
  timezone_offset?: string | null;
  score_state: ScoreState;
  score?: { strain?: number | null } | null;
}

interface WhoopWorkout {
  id: string;
  start: string;
  end: string;
  timezone_offset?: string | null;
  sport_name?: string | null;
  score_state: ScoreState;
  score?: {
    strain?: number | null;
    average_heart_rate?: number | null;
    max_heart_rate?: number | null;
    kilojoule?: number | null;
    distance_meter?: number | null;
  } | null;
}

export interface WhoopProfile {
  externalUserId: string;
  firstName: string | null;
  lastName: string | null;
}

// ─── HTTP ────────────────────────────────────────────────────

async function whoopGet<T>(
  accessToken: string,
  path: string,
  params?: Record<string, string>
): Promise<T> {
  const url = new URL(`${WHOOP_API}${path}`);
  for (const [key, value] of Object.entries(params ?? {})) url.searchParams.set(key, value);

  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });

  if (!res.ok) {
    throw new Error(`[whoop] GET ${path} falhou (${res.status}): ${await res.text()}`);
  }

  return res.json() as Promise<T>;
}

/** Percorre a paginação por `next_token` até acabar (ou até o teto de segurança). */
async function whoopCollect<T>(
  accessToken: string,
  path: string,
  start: Date,
  end: Date
): Promise<T[]> {
  const records: T[] = [];
  let nextToken: string | null | undefined;
  let pages = 0;

  do {
    const params: Record<string, string> = {
      start: start.toISOString(),
      end: end.toISOString(),
      limit: String(PAGE_LIMIT),
    };
    if (nextToken) params.nextToken = nextToken;

    const page = await whoopGet<WhoopPage<T>>(accessToken, path, params);
    records.push(...(page.records ?? []));
    nextToken = page.next_token;
  } while (nextToken && ++pages < 40);

  return records;
}

export async function fetchWhoopProfile(accessToken: string): Promise<WhoopProfile> {
  const profile = await whoopGet<{
    user_id: number | string;
    first_name?: string | null;
    last_name?: string | null;
  }>(accessToken, "/v2/user/profile/basic");

  return {
    externalUserId: String(profile.user_id),
    firstName: profile.first_name ?? null,
    lastName: profile.last_name ?? null,
  };
}

// ─── Normalizações ───────────────────────────────────────────

/**
 * O campo se chama `hrv_rmssd_milli` mas a API entrega em segundos (0,0656 é um
 * valor típico). HRV humano vive na casa de 10–200 ms, então valor abaixo de 1 é
 * segundo e precisa de conversão. Sem isso, a série vira ruído numérico.
 */
function normalizeHrv(value: number): number {
  return value < 1 ? value * 1000 : value;
}

const SPORT_MAP: Record<string, string> = {
  running: "run",
  trail_running: "run",
  cycling: "bike",
  mountain_biking: "bike",
  walking: "walk",
  hiking: "hike",
  swimming: "swim",
};

function mapSport(sportName: string | null | undefined): string {
  if (!sportName) return "other";
  return SPORT_MAP[sportName.toLowerCase().replace(/\s+/g, "_")] ?? "other";
}

// ─── Coleta ──────────────────────────────────────────────────

export interface WhoopData {
  signals: SignalWrite[];
  workouts: ExternalWorkout[];
}

/**
 * Puxa a janela pedida e devolve tudo já normalizado.
 *
 * Convenção de dia (comentada aqui porque não é óbvia para quem mexer depois):
 *  - sono → dia em que o usuário ACORDOU (`end`), porque é o dia que ele vai viver
 *    com aquela noite;
 *  - recovery → mesmo dia do sono que o gerou (o recovery é consequência da noite);
 *  - strain → dia em que o ciclo fisiológico COMEÇOU (`start`), que é o dia vivido.
 */
export async function collectWhoopData(
  userId: string,
  accessToken: string,
  start: Date,
  end: Date
): Promise<WhoopData> {
  const [sleeps, recoveries, cycles, workouts] = await Promise.all([
    whoopCollect<WhoopSleep>(accessToken, "/v2/activity/sleep", start, end),
    whoopCollect<WhoopRecovery>(accessToken, "/v2/recovery", start, end),
    whoopCollect<WhoopCycle>(accessToken, "/v2/cycle", start, end),
    whoopCollect<WhoopWorkout>(accessToken, "/v2/activity/workout", start, end),
  ]);

  const signals: SignalWrite[] = [];
  const push = (date: string, signal: SignalWrite["signal"], value: number) => {
    if (Number.isFinite(value)) {
      signals.push({ userId, date, signal, value, source: "whoop" });
    }
  };

  // Sono — só o sono principal; cochilo não define o dia.
  const sleepDate = new Map<string, string>();
  for (const sleep of sleeps) {
    if (sleep.score_state !== "SCORED" || sleep.nap) continue;

    const date = toLocalDate(sleep.end, sleep.timezone_offset);
    sleepDate.set(sleep.id, date);

    const stages = sleep.score?.stage_summary;
    const inBed = stages?.total_in_bed_time_milli ?? null;
    const awake = stages?.total_awake_time_milli ?? 0;
    if (inBed != null && inBed > 0) {
      push(date, "sleep_hours", (inBed - awake) / 3_600_000);
    }

    const performance = sleep.score?.sleep_performance_percentage;
    if (performance != null) push(date, "sleep_quality", performance);
  }

  // Ciclo — strain do dia.
  const cycleDate = new Map<string, string>();
  for (const cycle of cycles) {
    const date = toLocalDate(cycle.start, cycle.timezone_offset);
    cycleDate.set(String(cycle.id), date);

    if (cycle.score_state !== "SCORED") continue;
    const strain = cycle.score?.strain;
    if (strain != null) push(date, "strain", strain);
  }

  // Recovery — herda o dia do sono que o gerou (fallback: dia do ciclo).
  for (const recovery of recoveries) {
    if (recovery.score_state !== "SCORED") continue;

    const date = sleepDate.get(recovery.sleep_id) ?? cycleDate.get(String(recovery.cycle_id));
    if (!date) continue;

    const score = recovery.score;
    if (score?.recovery_score != null) push(date, "recovery", score.recovery_score);
    if (score?.resting_heart_rate != null) push(date, "resting_hr", score.resting_heart_rate);
    if (score?.hrv_rmssd_milli != null) push(date, "hrv_ms", normalizeHrv(score.hrv_rmssd_milli));
  }

  const externalWorkouts: ExternalWorkout[] = workouts
    .filter((w) => w.start && w.end)
    .map((workout) => {
      const startedAt = new Date(workout.start);
      const finishedAt = new Date(workout.end);
      const kilojoule = workout.score?.kilojoule ?? null;

      return {
        externalId: String(workout.id),
        source: "whoop" as const,
        activityType: mapSport(workout.sport_name),
        date: toLocalDate(workout.start, workout.timezone_offset),
        startedAt,
        finishedAt,
        durationSec: Math.max(0, Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000)),
        distanceMeters: workout.score?.distance_meter ?? null,
        avgHeartRate: workout.score?.average_heart_rate ?? null,
        maxHeartRate: workout.score?.max_heart_rate ?? null,
        caloriesBurned: kilojoule != null ? Math.round(kilojoule / 4.184) : null,
        title: workout.sport_name ?? null,
      };
    });

  return { signals, workouts: externalWorkouts };
}
