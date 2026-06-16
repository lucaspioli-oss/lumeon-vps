/**
 * Núcleo puro (sem `@/`, sem I/O) da Fase 2 do Moodle "opt-in de prazos": decide o que
 * fazer com cada ActivityAlert pendente e monta o texto do push. Determinístico — recebe
 * `now` em vez de chamar `new Date()` — então é exercido por activity-alerts-core.test.ts
 * com `node --test`. A fiação com Prisma / sendUserChannels / NotificationLog vive no route
 * handler (src/app/api/cron/activity-alerts/route.ts).
 */

/** Offsets aceitos (minutos antes do prazo) → rótulo humano pt-BR. Espelha o schedule. */
export const OFFSET_LABELS: Record<number, string> = {
  60: "1 hora",
  300: "5 horas",
  1440: "1 dia",
  10080: "1 semana",
};

export function offsetLabel(offsetMinutes: number): string {
  return OFFSET_LABELS[offsetMinutes] ?? "em breve";
}

export type AlertAction = "send" | "suppress" | "defer";

/**
 * Decide a ação de um alerta pendente já vencido (scheduledFor <= now):
 *  - "suppress": sem prazo ou prazo já passado → marca sentAt sem enviar (não spammar
 *    "vence em X" depois do prazo, nem disparar quando o sync removeu o dueDate).
 *  - "defer":    dentro da janela silenciosa do usuário → deixa pendente; como o cron
 *    roda a cada poucos minutos, dispara sozinho assim que a janela fecha.
 *  - "send":     prazo futuro e fora da janela → envia agora.
 */
export function decideAlertAction(input: {
  dueDate: Date | null;
  now: Date;
  inQuietHours: boolean;
}): AlertAction {
  const { dueDate, now, inQuietHours } = input;
  if (!dueDate || dueDate.getTime() <= now.getTime()) return "suppress";
  if (inQuietHours) return "defer";
  return "send";
}

/** Minutos desde a meia-noite em BRT (UTC-3) para um instante. */
function brtMinutes(now: Date): number {
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes() - 180;
  return mins < 0 ? mins + 1440 : mins;
}

function parseHHMM(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Janela silenciosa do usuário (Settings.notifQuietStart/End, "HH:MM") avaliada em BRT.
 * `now` injetado p/ determinismo. Suporta janela overnight (ex.: 22:00–07:00). Ausente ou
 * malformada ⇒ sem janela (false). Mesma semântica do isInQuietHours do notification-engine,
 * porém com `now` explícito p/ ser testável e sem acoplar o cron àquele módulo pesado.
 */
export function isInQuietHours(
  quietStart: string | null | undefined,
  quietEnd: string | null | undefined,
  now: Date,
): boolean {
  if (!quietStart || !quietEnd) return false;
  const start = parseHHMM(quietStart);
  const end = parseHHMM(quietEnd);
  if (start == null || end == null) return false;
  const cur = brtMinutes(now);
  if (start <= end) return cur >= start && cur < end;
  return cur >= start || cur < end; // overnight
}

/**
 * Monta título/corpo/data do push do alerta. data é Record<string,string> (FCM exige).
 * `eventKind` ajusta o fraseado: "due" (default) p/ entregas ("vence em") e "exam" p/
 * provas da ementa ("é em" — prova não "vence"). `activityId` é o id que o app conhece
 * pela aba de entregas: CourseActivity.id OU CourseScheduleItem.id (itens da ementa).
 */
export function buildAlertMessage(input: {
  subject: string;
  activityTitle: string;
  moodleUrl: string | null;
  activityId: string;
  offsetMinutes: number;
  eventKind?: "due" | "exam";
}): { title: string; body: string; data: Record<string, string> } {
  const { subject, activityTitle, moodleUrl, activityId, offsetMinutes, eventKind } = input;
  const verb = eventKind === "exam" ? "é em" : "vence em";
  return {
    title: subject,
    body: `${activityTitle} ${verb} ${offsetLabel(offsetMinutes)}`,
    data: {
      kind: "moodle_activity_alert",
      activityId,
      url: moodleUrl ?? "",
    },
  };
}
