/**
 * Leitura da camada de sinais + os quatro filtros. Devolve SÓ estatística —
 * nenhuma frase interpretando número sai daqui. A interpretação é do coach
 * (src/lib/ai-month-habits-analysis.ts), e ele só narra o que este arquivo achou.
 */

import { prisma } from "@/lib/db";
import { getServerDate } from "@/lib/server-date";
import { benjaminiHochberg, hasVariation, pValueTwoSided, spearman } from "./correlate";
import { SIGNAL_PAIRS } from "./pairs";
import { signalLabel, type SignalName } from "./vocabulary";

/** Abaixo disto o par não é "correlação fraca" — é SEM DADO, e é reportado como tal. */
export const MIN_PAIRED_DAYS = 21;
/** Abaixo disto é ruído com casa decimal: não dá para narrar honestamente. */
export const MIN_ABS_RHO = 0.5;
/** Taxa de falsa descoberta aceita no Benjamini-Hochberg. */
export const FDR_Q = 0.05;
/** Teto duro por resposta, mesmo que mais pares passem. */
export const MAX_REPORTED_PAIRS = 3;

export type InsufficientReason = "insufficient_days" | "no_variation";

export interface CorrelationHit {
  a: SignalName;
  b: SignalName;
  rho: number;
  n: number;
  pAdjusted: number;
}

export interface InsufficientPair {
  a: SignalName;
  b: SignalName;
  n: number;
  reason: InsufficientReason;
}

export interface CorrelationReport {
  window: { start: string; end: string; days: number };
  pairs: CorrelationHit[];
  insufficient: InsufficientPair[];
}

function shiftDate(date: string, deltaDays: number): string {
  const [y, m, d] = date.split("-").map(Number);
  // UTC aqui é seguro e proposital: aritmética de calendário sobre uma data-string,
  // sem hora envolvida. Nada disso escolhe o bucket de um sinal.
  const base = Date.UTC(y, m - 1, d);
  return new Date(base + deltaDays * 86400000).toISOString().slice(0, 10);
}

/**
 * Calcula as correlações do usuário na janela pedida.
 *
 * Os quatro filtros, nesta ordem:
 *  1. n >= MIN_PAIRED_DAYS (+ guarda de variação)
 *  2. |rho| >= MIN_ABS_RHO
 *  3. Benjamini-Hochberg sobre TODOS os pares testados (não só os que passaram no
 *     rho — usar m menor inflaria a taxa de descoberta)
 *  4. allowlist de pares com hipótese plausível (SIGNAL_PAIRS), + teto de 3
 */
export async function computeCorrelations(
  userId: string,
  days = 90
): Promise<CorrelationReport> {
  const end = getServerDate();
  const start = shiftDate(end, -(days - 1));

  const rows = await prisma.dailySignal.findMany({
    where: { userId, date: { gte: start, lte: end } },
    select: { date: true, signal: true, value: true },
  });

  const bySignal = new Map<string, Map<string, number>>();
  for (const row of rows) {
    let series = bySignal.get(row.signal);
    if (!series) {
      series = new Map<string, number>();
      bySignal.set(row.signal, series);
    }
    series.set(row.date, row.value);
  }

  const insufficient: InsufficientPair[] = [];
  const tested: Array<{ a: SignalName; b: SignalName; rho: number; n: number; p: number }> = [];

  for (const pair of SIGNAL_PAIRS) {
    const seriesA = bySignal.get(pair.a);
    const seriesB = bySignal.get(pair.b);

    const valuesA: number[] = [];
    const valuesB: number[] = [];

    if (seriesA && seriesB) {
      for (const [date, value] of seriesA) {
        const other = seriesB.get(date);
        if (other !== undefined) {
          valuesA.push(value);
          valuesB.push(other);
        }
      }
    }

    const n = valuesA.length;

    if (n < MIN_PAIRED_DAYS) {
      insufficient.push({ a: pair.a, b: pair.b, n, reason: "insufficient_days" });
      continue;
    }

    if (!hasVariation(valuesA) || !hasVariation(valuesB)) {
      insufficient.push({ a: pair.a, b: pair.b, n, reason: "no_variation" });
      continue;
    }

    const rho = spearman(valuesA, valuesB);
    tested.push({ a: pair.a, b: pair.b, rho, n, p: pValueTwoSided(rho, n) });
  }

  const adjusted = benjaminiHochberg(tested.map((t) => t.p));

  const pairs = tested
    .map((t, i) => ({ ...t, pAdjusted: adjusted[i] }))
    .filter((t) => Math.abs(t.rho) >= MIN_ABS_RHO && t.pAdjusted <= FDR_Q)
    .sort((x, y) => Math.abs(y.rho) - Math.abs(x.rho))
    .slice(0, MAX_REPORTED_PAIRS)
    .map(({ a, b, rho, n, pAdjusted }) => ({
      a,
      b,
      rho: Math.round(rho * 1000) / 1000,
      n,
      pAdjusted: Math.round(pAdjusted * 10000) / 10000,
    }));

  return { window: { start, end, days }, pairs, insufficient };
}

// ─── Ponte para o coach ──────────────────────────────────────

export interface CorrelationBrief {
  /** Rótulo em pt-BR do primeiro sinal. */
  a: string;
  /** Rótulo em pt-BR do segundo sinal. */
  b: string;
  /** "mesma direção" (sobe junto) ou "direção oposta" (um sobe, o outro cai). */
  direction: "mesma direção" | "direção oposta";
  /** Força qualitativa. Nunca sai daqui um número — o prompt não recebe rho nem n. */
  strength: "forte" | "muito forte";
}

/**
 * Traduz a correlação vencedora para o mínimo que o redator precisa saber.
 *
 * Propositalmente SEM `rho` e SEM `n`: o que não entra no prompt não vaza para o
 * texto do usuário. O modelo aqui é redator, não estatístico.
 */
export function briefTopCorrelation(report: CorrelationReport): CorrelationBrief | null {
  const top = report.pairs[0];
  if (!top) return null;

  return {
    a: signalLabel(top.a),
    b: signalLabel(top.b),
    direction: top.rho >= 0 ? "mesma direção" : "direção oposta",
    strength: Math.abs(top.rho) >= 0.7 ? "muito forte" : "forte",
  };
}
