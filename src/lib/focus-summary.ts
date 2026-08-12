/**
 * Modo Foco (iOS) — agregado da evolução do Lu (multi-device).
 *
 * Fonte de verdade do TEMPO DE FOCO CUMPRIDO (relógio de parede entre ativar
 * e desativar o foco), somado entre todos os devices do usuário por `userId`.
 * NÃO confundir com a loja de minutos (/shop/purchase-minutes), que debita coins.
 * Aqui não há débito nem valor em risco — o pior que um app adulterado faz é
 * inflar o próprio Lu (cosmético).
 *
 * Estratégia: agregação ON-THE-FLY (SUM total + GROUP BY day na janela), sem
 * rollup materializado — espelha WorkSession. O índice (userId, day) serve as
 * duas leituras. Volume por usuário é baixo (tempo de foco, poucos trechos/dia).
 */

import { prisma } from "@/lib/db";

// Janela do `daily` devolvido. O app só desenha os últimos 7 dias, mas guarda
// 14 de folga local; devolvemos 30 para cobrir fuso/atraso de sync da outbox.
// O `totalMinutes` NÃO é limitado pela janela — soma todos os trechos.
export const FOCUS_DAILY_WINDOW_DAYS = 30;

// Thresholds de estágio do Lu. ATENÇÃO: a fonte de verdade é o cliente
// (FocusLuStage.minMinutes); estes números são conveniência/paridade web e
// podem mudar. Se a web um dia consumir `stage`, sincronizar com o app.
export const FOCUS_STAGE_SOUL_MIN = 120;
export const FOCUS_STAGE_EVOLVED_MIN = 600;

export type FocusStage = "orb" | "soul" | "evolved";

export interface FocusSummary {
  totalMinutes: number;
  daily: Record<string, number>;
  stage: FocusStage;
}

export function deriveFocusStage(totalMinutes: number): FocusStage {
  if (totalMinutes >= FOCUS_STAGE_EVOLVED_MIN) return "evolved";
  if (totalMinutes >= FOCUS_STAGE_SOUL_MIN) return "soul";
  return "orb";
}

/**
 * Data de corte (yyyy-MM-dd) para a janela do `daily`. Como `day` é string
 * "yyyy-MM-dd", a comparação lexicográfica equivale à cronológica. Usamos UTC
 * com folga generosa — a janela só limita o tamanho do mapa, não a precisão.
 */
function dailyCutoffDay(): string {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - FOCUS_DAILY_WINDOW_DAYS);
  return cutoff.toISOString().slice(0, 10);
}

/**
 * Calcula { totalMinutes, daily, stage } para o usuário. Compartilhado entre
 * GET /api/focus/summary e a resposta do POST /api/focus/sessions.
 */
export async function getFocusSummary(userId: string): Promise<FocusSummary> {
  const cutoffDay = dailyCutoffDay();

  const [totalAgg, perDay] = await Promise.all([
    // Total full por usuário (multi-device, sem janela) — prefixo userId no índice.
    prisma.focusSession.aggregate({
      where: { userId },
      _sum: { minutes: true },
    }),
    // Daily na janela — range de day no índice (userId, day).
    prisma.focusSession.groupBy({
      by: ["day"],
      where: { userId, day: { gte: cutoffDay } },
      _sum: { minutes: true },
    }),
  ]);

  const totalMinutes = totalAgg._sum.minutes ?? 0;

  const daily: Record<string, number> = {};
  for (const row of perDay) {
    const minutes = row._sum.minutes ?? 0;
    // Só inclui dias com minutos > 0; o app preenche zeros nos demais.
    if (minutes > 0) daily[row.day] = minutes;
  }

  return { totalMinutes, daily, stage: deriveFocusStage(totalMinutes) };
}
