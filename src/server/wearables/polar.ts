/**
 * Cliente Polar (AccessLink v3).
 *
 * Traz sono, recuperação noturna e exercícios — não tem recovery/strain no nível do
 * Whoop, e isso está certo assim: `recovery` e `strain` são escalas proprietárias e
 * misturar réguas diferentes no mesmo sinal produziria correlação plausível e
 * errada (ver SIGNAL_OWNERS em vocabulary.ts).
 *
 * ⚠️ O Polar só enxerga o que o usuário sincronizou para o Polar Flow. Dado que não
 * chega é NORMAL, não é erro: sem sincronizar, não existe. Nada aqui trata ausência
 * como falha.
 */

import type { SignalWrite } from "@/lib/signals/write";
import { toLocalDate } from "./local-date";
import type { ExternalWorkout } from "./types";

const POLAR_API = "https://www.polaraccesslink.com";

interface PolarSleepNight {
  date?: string | null; // data do DESPERTAR — a convenção do Polar já é a nossa
  sleep_start_time?: string | null;
  sleep_end_time?: string | null;
  sleep_score?: number | null;
  light_sleep?: number | null; // segundos
  deep_sleep?: number | null;
  rem_sleep?: number | null;
  total_interruption_duration?: number | null;
}

interface PolarNightlyRecharge {
  date?: string | null;
  heart_rate_avg?: number | null;
  heart_rate_variability_avg?: number | null;
}

interface PolarExercise {
  id?: number | string;
  start_time?: string | null; // hora local, sem offset
  start_time_utc_offset?: number | null; // MINUTOS
  duration?: string | null; // ISO 8601, ex "PT1H2M3S"
  distance?: number | null;
  calories?: number | null;
  sport?: string | null;
  detailed_sport_info?: string | null;
  heart_rate?: { average?: number | null; maximum?: number | null } | null;
}

export interface PolarProfile {
  externalUserId: string;
  firstName: string | null;
  lastName: string | null;
}

// ─── HTTP ────────────────────────────────────────────────────

async function polarGet<T>(
  accessToken: string,
  path: string,
  params?: Record<string, string>
): Promise<T | null> {
  const url = new URL(`${POLAR_API}${path}`);
  for (const [key, value] of Object.entries(params ?? {})) url.searchParams.set(key, value);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
  });

  // 204 = "não há dado nessa janela". Situação esperada no Polar, não erro.
  if (res.status === 204 || res.status === 404) return null;

  if (!res.ok) {
    throw new Error(`[polar] GET ${path} falhou (${res.status}): ${await res.text()}`);
  }

  return res.json() as Promise<T>;
}

/**
 * Registra o usuário no AccessLink. Sem este passo o Polar não entrega NADA — é o
 * erro silencioso clássico da integração. 409 = já registrado, o que é sucesso.
 */
export async function registerPolarUser(
  accessToken: string,
  memberId: string
): Promise<PolarProfile> {
  const res = await fetch(`${POLAR_API}/v3/users`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ "member-id": memberId }),
  });

  if (res.status === 409) {
    return { externalUserId: memberId, firstName: null, lastName: null };
  }

  if (!res.ok) {
    throw new Error(`[polar] registro do usuário falhou (${res.status}): ${await res.text()}`);
  }

  const body = (await res.json()) as {
    "polar-user-id"?: number | string;
    first_name?: string | null;
    last_name?: string | null;
  };

  return {
    externalUserId: body["polar-user-id"] != null ? String(body["polar-user-id"]) : memberId,
    firstName: body.first_name ?? null,
    lastName: body.last_name ?? null,
  };
}

// ─── Normalizações ───────────────────────────────────────────

/** "PT1H2M3S" → segundos. */
function parseIsoDuration(duration: string | null | undefined): number {
  if (!duration) return 0;
  const match = /^P(?:([\d.]+)D)?T(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?$/.exec(duration);
  if (!match) return 0;
  const [, d, h, m, s] = match;
  return (
    Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0)
  );
}

/** O Polar manda offset em minutos; o nosso conversor de dia local fala "+HH:MM". */
function offsetFromMinutes(minutes: number | null | undefined): string | null {
  if (minutes == null || !Number.isFinite(minutes)) return null;
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${sign}${hh}:${mm}`;
}

const SPORT_MAP: Record<string, string> = {
  RUNNING: "run",
  TRAIL_RUNNING: "run",
  JOGGING: "run",
  CYCLING: "bike",
  ROAD_BIKING: "bike",
  MOUNTAIN_BIKING: "bike",
  WALKING: "walk",
  HIKING: "hike",
  SWIMMING: "swim",
  POOL_SWIMMING: "swim",
  OPEN_WATER_SWIMMING: "swim",
};

function mapSport(sport: string | null | undefined): string {
  if (!sport) return "other";
  return SPORT_MAP[sport.toUpperCase()] ?? "other";
}

function dateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// ─── Coleta ──────────────────────────────────────────────────

export interface PolarData {
  signals: SignalWrite[];
  workouts: ExternalWorkout[];
}

export async function collectPolarData(
  userId: string,
  accessToken: string,
  start: Date,
  end: Date
): Promise<PolarData> {
  const from = dateOnly(start);
  const to = dateOnly(end);

  const [sleep, recharge, exercises] = await Promise.all([
    polarGet<{ nights?: PolarSleepNight[] }>(accessToken, "/v3/users/sleep", { from, to }),
    polarGet<{ recharges?: PolarNightlyRecharge[] }>(accessToken, "/v3/users/nightly-recharge", {
      from,
      to,
    }),
    polarGet<PolarExercise[]>(accessToken, "/v3/exercises"),
  ]);

  const signals: SignalWrite[] = [];
  const push = (date: string, signal: SignalWrite["signal"], value: number) => {
    if (Number.isFinite(value)) {
      signals.push({ userId, date, signal, value, source: "polar" });
    }
  };

  for (const night of sleep?.nights ?? []) {
    // `date` do Polar já é o dia do despertar — mesma convenção que usamos.
    const date = night.date ?? (night.sleep_end_time ? toLocalDate(night.sleep_end_time, null) : null);
    if (!date) continue;

    const stages =
      (night.light_sleep ?? 0) + (night.deep_sleep ?? 0) + (night.rem_sleep ?? 0);

    if (stages > 0) {
      push(date, "sleep_hours", stages / 3600);
    } else if (night.sleep_start_time && night.sleep_end_time) {
      const span =
        (Date.parse(night.sleep_end_time) - Date.parse(night.sleep_start_time)) / 1000 -
        (night.total_interruption_duration ?? 0);
      if (span > 0) push(date, "sleep_hours", span / 3600);
    }

    if (night.sleep_score != null) push(date, "sleep_quality", night.sleep_score);
  }

  for (const item of recharge?.recharges ?? []) {
    if (!item.date) continue;
    if (item.heart_rate_variability_avg != null) {
      push(item.date, "hrv_ms", item.heart_rate_variability_avg);
    }
    // FC média da noite como proxy de FC de repouso — é o que o Polar expõe.
    if (item.heart_rate_avg != null) push(item.date, "resting_hr", item.heart_rate_avg);
  }

  const startMs = start.getTime();
  const endMs = end.getTime();

  const workouts: ExternalWorkout[] = (exercises ?? [])
    .filter((exercise) => exercise.id != null && exercise.start_time)
    .map((exercise) => {
      const offset = offsetFromMinutes(exercise.start_time_utc_offset);
      // `start_time` vem SEM offset (é hora local); anexá-lo é o que torna o
      // instante absoluto correto.
      const startedAt = new Date(`${exercise.start_time}${offset ?? ""}`);
      const durationSec = parseIsoDuration(exercise.duration);

      return {
        externalId: String(exercise.id),
        source: "polar" as const,
        activityType: mapSport(exercise.detailed_sport_info ?? exercise.sport),
        date: toLocalDate(startedAt, offset),
        startedAt,
        finishedAt: new Date(startedAt.getTime() + durationSec * 1000),
        durationSec,
        distanceMeters: exercise.distance ?? null,
        avgHeartRate: exercise.heart_rate?.average ?? null,
        maxHeartRate: exercise.heart_rate?.maximum ?? null,
        caloriesBurned: exercise.calories ?? null,
        title: exercise.detailed_sport_info ?? exercise.sport ?? null,
      };
    })
    .filter(
      (workout) =>
        Number.isFinite(workout.startedAt.getTime()) &&
        workout.startedAt.getTime() >= startMs &&
        workout.startedAt.getTime() <= endMs
    );

  return { signals, workouts };
}
