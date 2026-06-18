/**
 * Helpers de normalização dos campos novos de lembrete (estilo Lembretes do iOS).
 * Compartilhados entre POST /api/reminders e PUT /api/reminders/[id].
 *
 * Invariante: `dueTime` e `recurrence` só fazem sentido quando há `dueDate`.
 * Hora ou recorrência sem data são silenciosamente descartadas (viram null) —
 * rejeição silenciosa, nunca 400, pra não quebrar clientes que mandem lixo.
 */

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/; // 00:00..23:59
const RECURRENCES = ["daily", "weekly", "monthly", "yearly"] as const;

/** Normaliza "HH:mm" 24h. Retorna null se não houver data ou se o formato for inválido. */
export function normalizeDueTime(raw: unknown, hasDueDate: boolean): string | null {
  if (!hasDueDate) return null; // hora sem data não vale
  if (typeof raw !== "string" || raw.trim() === "") return null;
  return TIME_RE.test(raw) ? raw : null;
}

/** Normaliza recorrência. Retorna null se não houver data ou se o valor for desconhecido. */
export function normalizeRecurrence(raw: unknown, hasDueDate: boolean): string | null {
  if (!hasDueDate) return null; // recorrência sem data não vale
  if (typeof raw !== "string") return null;
  return (RECURRENCES as readonly string[]).includes(raw) ? raw : null;
}
