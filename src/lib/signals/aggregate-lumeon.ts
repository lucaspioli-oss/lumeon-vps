/**
 * Agregação do lado Lumeon: transforma o que JÁ está gravado (hábitos, finanças,
 * refeições, água, foco) em sinais diários. Nenhuma tabela nova deste lado — é
 * leitura agregada, não captura nova.
 *
 * ⚠️ FUSO: as tabelas de origem já gravam `date` como string no horário LOCAL do
 * usuário (`Completion.date`, `Transaction.date`, `Meal.date`, `WaterIntake.date`,
 * `FocusSession.day`, `WorkSession.date`). O dia do sinal é essa mesma string, sem
 * reinterpretação. Nunca usar `getTodayString()` (src/lib/utils.ts:12) aqui — ela
 * devolve UTC e deslocaria o dia inteiro entre 21h e 23h59 BRT.
 *
 * ⚠️ ZERO NÃO É AUSÊNCIA: um dia sem transação registrada pode significar "não
 * gastei" (zero real) ou "não usei o app" (dado ausente). Tratar tudo como zero
 * encheria a série de zeros e inflaria correlação com qualquer coisa. Regra: o
 * zero só é preenchido dentro do intervalo em que o usuário demonstrou usar aquele
 * módulo, e só se o uso for regular (>= MIN_ACTIVE_DAYS dias com registro na
 * janela). Exceção: `habits_completion`, onde 0 é dado real — havia hábito devido
 * e ele não foi feito.
 */

import { prisma } from "@/lib/db";
import { format } from "date-fns";
import { writeSignals, type SignalWrite } from "./write";
import type { SignalName } from "./vocabulary";

/** Abaixo disto o módulo não é usado com regularidade: não preenche zeros. */
const MIN_ACTIVE_DAYS = 10;

type DayMap = Map<string, Map<string, number>>; // userId → date → value

interface AggregateOptions {
  start: string; // "YYYY-MM-DD"
  end: string; // "YYYY-MM-DD"
  userIds?: string[];
}

// ─── Helpers ─────────────────────────────────────────────────

function put(map: DayMap, userId: string, date: string, value: number): void {
  let byDate = map.get(userId);
  if (!byDate) {
    byDate = new Map<string, number>();
    map.set(userId, byDate);
  }
  byDate.set(date, (byDate.get(date) ?? 0) + value);
}

function eachDate(start: string, end: string): string[] {
  const dates: string[] = [];
  const [ys, ms, ds] = start.split("-").map(Number);
  const [ye, me, de] = end.split("-").map(Number);
  let cursor = Date.UTC(ys, ms - 1, ds);
  const last = Date.UTC(ye, me - 1, de);
  while (cursor <= last) {
    dates.push(new Date(cursor).toISOString().slice(0, 10));
    cursor += 86400000;
  }
  return dates;
}

function isoWeekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = domingo
  return dow === 0 ? 7 : dow;
}

/** Preenche zeros entre o primeiro e o último registro — ver a nota no topo. */
function densify(map: DayMap): void {
  for (const byDate of map.values()) {
    if (byDate.size < MIN_ACTIVE_DAYS) continue;
    const dates = [...byDate.keys()].sort();
    for (const date of eachDate(dates[0], dates[dates.length - 1])) {
      if (!byDate.has(date)) byDate.set(date, 0);
    }
  }
}

function toWrites(map: DayMap, signal: SignalName): SignalWrite[] {
  const writes: SignalWrite[] = [];
  for (const [userId, byDate] of map) {
    for (const [date, value] of byDate) {
      writes.push({ userId, date, signal, value, source: "lumeon" });
    }
  }
  return writes;
}

/** `WHERE` extra + params para restringir a um conjunto de usuários. */
function userFilter(userIds: string[] | undefined, column: string, paramIndex: number) {
  return userIds?.length
    ? { clause: ` AND ${column} = ANY($${paramIndex})`, params: [userIds] }
    : { clause: "", params: [] as unknown[] };
}

// ─── Agregações ──────────────────────────────────────────────

async function aggregateSpend({ start, end, userIds }: AggregateOptions) {
  const filter = userFilter(userIds, 't."userId"', 3);
  const rows = await prisma.$queryRawUnsafe<
    Array<{ userId: string; date: string; total: number; discretionary: number }>
  >(
    `SELECT t."userId" AS "userId",
            t.date      AS date,
            SUM(t.amount)::float8 AS total,
            SUM(CASE WHEN c.name IN ('Lazer', 'Compras') THEN t.amount ELSE 0 END)::float8 AS discretionary
       FROM "Transaction" t
       JOIN "Category" c ON c.id = t."categoryId"
      WHERE t.type = 'expense' AND t.date >= $1 AND t.date <= $2${filter.clause}
      GROUP BY 1, 2`,
    start,
    end,
    ...filter.params
  );

  const total: DayMap = new Map();
  const discretionary: DayMap = new Map();
  for (const row of rows) {
    put(total, row.userId, row.date, row.total);
    put(discretionary, row.userId, row.date, row.discretionary);
  }

  densify(total);
  densify(discretionary);

  return [...toWrites(total, "spend_total"), ...toWrites(discretionary, "spend_discretionary")];
}

async function aggregateMeals({ start, end, userIds }: AggregateOptions) {
  const filter = userFilter(userIds, '"userId"', 3);
  const rows = await prisma.$queryRawUnsafe<
    Array<{ userId: string; date: string; kcal: number; protein: number }>
  >(
    `SELECT "userId", date,
            SUM(COALESCE("caloriesKcal", 0))::float8 AS kcal,
            SUM(COALESCE("proteinG", 0))::float8     AS protein
       FROM "Meal"
      WHERE date >= $1 AND date <= $2${filter.clause}
      GROUP BY 1, 2`,
    start,
    end,
    ...filter.params
  );

  const calories: DayMap = new Map();
  const protein: DayMap = new Map();
  for (const row of rows) {
    // Refeição sem estimativa nutricional não vira caloria zero — vira ausência.
    if (row.kcal > 0) put(calories, row.userId, row.date, row.kcal);
    if (row.protein > 0) put(protein, row.userId, row.date, row.protein);
  }

  densify(calories);
  densify(protein);

  return [...toWrites(calories, "calories_kcal"), ...toWrites(protein, "protein_g")];
}

async function aggregateWater({ start, end, userIds }: AggregateOptions) {
  const filter = userFilter(userIds, '"userId"', 3);
  const rows = await prisma.$queryRawUnsafe<
    Array<{ userId: string; date: string; ml: number }>
  >(
    `SELECT "userId", date, SUM(milliliters)::float8 AS ml
       FROM "WaterIntake"
      WHERE date >= $1 AND date <= $2${filter.clause}
      GROUP BY 1, 2`,
    start,
    end,
    ...filter.params
  );

  const water: DayMap = new Map();
  for (const row of rows) put(water, row.userId, row.date, row.ml);

  densify(water);
  return toWrites(water, "water_ml");
}

async function aggregateFocus({ start, end, userIds }: AggregateOptions) {
  const focusFilter = userFilter(userIds, '"userId"', 3);
  const workFilter = userFilter(userIds, '"userId"', 3);

  const [focusRows, workRows] = await Promise.all([
    prisma.$queryRawUnsafe<Array<{ userId: string; date: string; minutes: number }>>(
      `SELECT "userId", day AS date, SUM(minutes)::float8 AS minutes
         FROM "FocusSession"
        WHERE day >= $1 AND day <= $2${focusFilter.clause}
        GROUP BY 1, 2`,
      start,
      end,
      ...focusFilter.params
    ),
    prisma.$queryRawUnsafe<Array<{ userId: string; date: string; minutes: number }>>(
      `SELECT "userId", date, (SUM("workSeconds") / 60.0)::float8 AS minutes
         FROM "WorkSession"
        WHERE date >= $1 AND date <= $2${workFilter.clause}
        GROUP BY 1, 2`,
      start,
      end,
      ...workFilter.params
    ),
  ]);

  // Modo Foco (iOS) e cronômetro de trabalho medem a mesma intenção — somam no
  // mesmo sinal em vez de virar dois pares quase idênticos na allowlist.
  const focus: DayMap = new Map();
  for (const row of [...focusRows, ...workRows]) {
    if (row.minutes > 0) put(focus, row.userId, row.date, row.minutes);
  }

  densify(focus);
  return toWrites(focus, "focus_minutes");
}

async function aggregateHabits({ start, end, userIds }: AggregateOptions) {
  const where = userIds?.length ? { userId: { in: userIds } } : {};

  const [habits, completions] = await Promise.all([
    prisma.habit.findMany({
      where,
      select: {
        id: true,
        userId: true,
        weekdays: true,
        dailyFrequency: true,
        createdAt: true,
      },
    }),
    prisma.completion.findMany({
      where: { ...where, date: { gte: start, lte: end } },
      select: { userId: true, habitId: true, date: true, count: true },
    }),
  ]);

  const habitsByUser = new Map<string, typeof habits>();
  for (const habit of habits) {
    const list = habitsByUser.get(habit.userId) ?? [];
    list.push(habit);
    habitsByUser.set(habit.userId, list);
  }

  const doneByUserDate = new Map<string, Map<string, number>>(); // userId|date → habitId → count
  for (const c of completions) {
    const key = `${c.userId}|${c.date}`;
    const byHabit = doneByUserDate.get(key) ?? new Map<string, number>();
    byHabit.set(c.habitId, c.count ?? 1);
    doneByUserDate.set(key, byHabit);
  }

  const dates = eachDate(start, end);
  const writes: SignalWrite[] = [];

  for (const [userId, userHabits] of habitsByUser) {
    for (const date of dates) {
      const weekday = isoWeekday(date);

      // Hábito só conta no dia em que já existia E estava agendado para aquele dia
      // da semana — senão o histórico anterior à criação viraria uma sequência de
      // falhas que nunca aconteceram.
      const due = userHabits.filter((h) => {
        if (format(h.createdAt, "yyyy-MM-dd") > date) return false;
        if (!h.weekdays) return true;
        try {
          return (JSON.parse(h.weekdays) as number[]).includes(weekday);
        } catch {
          return true; // weekdays corrompido = todo dia (mesma tolerância do notification-engine)
        }
      });

      if (due.length === 0) continue;

      const byHabit = doneByUserDate.get(`${userId}|${date}`);
      const done = due.filter(
        (h) => (byHabit?.get(h.id) ?? 0) >= (h.dailyFrequency ?? 1)
      ).length;

      // Aqui o zero é dado real: havia hábito devido e ele não foi cumprido.
      writes.push({
        userId,
        date,
        signal: "habits_completion",
        value: done / due.length,
        source: "lumeon",
      });
    }
  }

  return writes;
}

// ─── Entrada ─────────────────────────────────────────────────

/**
 * Recalcula os sinais do lado Lumeon para a janela pedida e grava.
 * Idempotente: rodar duas vezes no mesmo intervalo produz o mesmo estado.
 */
export async function aggregateLumeonSignals(options: AggregateOptions): Promise<number> {
  const [spend, meals, water, focus, habits] = await Promise.all([
    aggregateSpend(options),
    aggregateMeals(options),
    aggregateWater(options),
    aggregateFocus(options),
    aggregateHabits(options),
  ]);

  const writes = [...spend, ...meals, ...water, ...focus, ...habits];
  if (writes.length === 0) return 0;

  return writeSignals(writes);
}
