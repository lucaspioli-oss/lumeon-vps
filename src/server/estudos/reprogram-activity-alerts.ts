import { prisma } from "@/lib/db";

/**
 * Reprograma os ActivityAlert PENDENTES (sentAt null) de uma entrega/prova quando a
 * data-alvo pode ter mudado:
 *  - Atividade real (CourseActivity): chamado no upsert de atividades
 *    (realDb.syncActivities), que roda tanto no import quanto no resync.
 *  - Entrega/prova da EMENTA (CourseScheduleItem): chamado pelo sync de schedule
 *    items da reanálise (realDb.replaceScheduleItems via ai-core.planScheduleSync)
 *    quando o diff detecta data movida.
 *
 * Idempotente: recalcula sempre `scheduledFor = data - offset` a partir da data
 * atual — se não mudou, fica igual. Nunca toca em alertas já enviados (sentAt != null).
 * Quando o alvo perde a data (null), não recalcula: o worker suprime alertas sem
 * prazo (decideAlertAction → "suppress"), então não há disparo espúrio.
 *
 * Alertas são opt-in e raros, então a busca quase sempre volta vazia (os índices
 * @@unique([activityId|scheduleItemId, offsetMinutes]) cobrem os filtros).
 */

type AlertTarget = { activityId: string } | { scheduleItemId: string };

async function reprogramPending(target: AlertTarget, due: Date | null | undefined): Promise<void> {
  if (!due) return;

  const pending = await prisma.activityAlert.findMany({
    where: { ...target, sentAt: null },
    select: { id: true, offsetMinutes: true, scheduledFor: true },
  });
  if (pending.length === 0) return;

  const dueMs = due.getTime();
  for (const alert of pending) {
    const scheduledFor = new Date(dueMs - alert.offsetMinutes * 60_000);
    // Evita UPDATE redundante quando a data não mudou (caso comum no resync).
    if (scheduledFor.getTime() === alert.scheduledFor.getTime()) continue;
    await prisma.activityAlert.update({
      where: { id: alert.id },
      data: { scheduledFor },
    });
  }
}

/** Alertas de uma assign/quiz real após o sync possivelmente alterar o dueDate. */
export function reprogramPendingAlerts(
  activityId: string,
  dueDate: Date | null | undefined,
): Promise<void> {
  return reprogramPending({ activityId }, dueDate);
}

/** Alertas de uma entrega/prova da ementa após a reanálise mover a data do item. */
export function reprogramPendingScheduleItemAlerts(
  scheduleItemId: string,
  date: Date | null | undefined,
): Promise<void> {
  return reprogramPending({ scheduleItemId }, date);
}
