/**
 * Núcleo puro do ciclo de estudos (sem I/O) — responde "o que estudar agora?".
 *
 * O ciclo é adaptativo: cada matéria tem uma fatia-alvo da semana proporcional
 * ao seu peso (1-5). A fila ordena por déficit (alvo − estudado na semana), de
 * modo que estudar uma matéria a move para o fim da fila naturalmente, sem
 * precisar de estado de "posição do ciclo" persistido. Robusto a estudar fora
 * de ordem.
 *
 * Também concentra os helpers de calendário BRT (semana de meta e streak),
 * compartilhados por /api/estudos/stats, /api/estudos/sessions e o cron de
 * revisões. BRT fixo UTC-3 (Brasil não tem horário de verão desde 2019).
 */

const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Segunda-feira 00:00 no horário de Brasília, como instante UTC. */
export function startOfWeekBrt(now: Date = new Date()): Date {
  const brt = new Date(now.getTime() - BRT_OFFSET_MS);
  const daysSinceMonday = (brt.getUTCDay() + 6) % 7;
  const monday = Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate() - daysSinceMonday);
  return new Date(monday + BRT_OFFSET_MS);
}

/** Chave YYYY-MM-DD do dia em BRT (para agrupar sessões por dia). */
export function dayKeyBrt(date: Date): string {
  return new Date(date.getTime() - BRT_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Dias consecutivos com pelo menos uma sessão, terminando hoje ou ontem
 * (estudar hoje ainda não é obrigatório para o streak de ontem continuar valendo).
 */
export function computeStreakDays(sessionDates: Date[], now: Date = new Date()): number {
  const days = new Set(sessionDates.map(dayKeyBrt));
  const cursor = new Date(now.getTime() - BRT_OFFSET_MS);
  if (!days.has(cursor.toISOString().slice(0, 10))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  let streak = 0;
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export interface CycleSubject {
  id: string;
  name: string;
  color: string | null;
  /** Peso 1-5 da matéria no plano. */
  weight: number;
  /** Ordem da matéria no ciclo (desempate). */
  position: number;
  /** Segundos estudados nesta matéria na semana corrente. */
  weekSeconds: number;
}

export type CycleReason = "no_study_yet" | "behind_target" | "on_track";

export interface CycleQueueItem {
  subjectId: string;
  name: string;
  color: string | null;
  position: number;
  /** Fatia-alvo da semana (0-1), proporcional ao peso. */
  targetPct: number;
  /** Fatia realmente estudada na semana (0-1). */
  studiedPct: number;
  /** Alvo − estudado; positivo = matéria "devendo". */
  deficitPct: number;
  reason: CycleReason;
}

/** Fila do ciclo ordenada por déficit (a primeira é a sugestão "estudar agora"). */
export function computeStudyQueue(subjects: CycleSubject[]): CycleQueueItem[] {
  if (subjects.length === 0) return [];

  const totalWeight = subjects.reduce((acc, s) => acc + Math.max(1, s.weight), 0);
  const totalSeconds = subjects.reduce((acc, s) => acc + Math.max(0, s.weekSeconds), 0);

  const items: CycleQueueItem[] = subjects.map((s) => {
    const targetPct = Math.max(1, s.weight) / totalWeight;
    const studiedPct = totalSeconds > 0 ? Math.max(0, s.weekSeconds) / totalSeconds : 0;
    const deficitPct = targetPct - studiedPct;
    const reason: CycleReason =
      s.weekSeconds === 0 ? "no_study_yet" : deficitPct > 0.01 ? "behind_target" : "on_track";
    return {
      subjectId: s.id,
      name: s.name,
      color: s.color,
      position: s.position,
      targetPct,
      studiedPct,
      deficitPct,
      reason,
    };
  });

  items.sort((a, b) => {
    if (Math.abs(b.deficitPct - a.deficitPct) > 0.0001) return b.deficitPct - a.deficitPct;
    return a.position - b.position;
  });

  return items;
}
