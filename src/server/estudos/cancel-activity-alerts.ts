import { prisma } from "@/lib/db";

/**
 * Cancela (deleta) os ActivityAlert push de uma entrega/prova Moodle quando o aluno mexe
 * direto no item materializado — deleta o Event/Task, ou resolve (completa) a Task. O
 * cascade da Fase 1 (onDelete: Cascade pela CourseActivity/CourseScheduleItem) só cobre o
 * DELETE da matéria/atividade/item; este helper cobre o caso de mexer pela Agenda/Tarefas,
 * onde o card de entrega não tem "desmarcar".
 *
 * Convenções de source:
 *  - Atividade real (Fase 1): sourceType = "moodle_activity:{type}" e
 *    sourceId = "{connectionId}:{moodleInstanceId}".
 *  - Entrega/prova da EMENTA: sourceType = "moodle_schedule:{type}" e
 *    sourceId = id do CourseScheduleItem (ver syllabus-activities-core.ts).
 * No-op silencioso para itens que não são de atividade Moodle (qualquer outro Event/Task)
 * ou com source malformado.
 */

const ACTIVITY_PREFIX = "moodle_activity:";
const SCHEDULE_PREFIX = "moodle_schedule:";

export async function cancelAlertsForSource(
  userId: string,
  sourceType: string | null | undefined,
  sourceId: string | null | undefined,
): Promise<void> {
  if (!userId || !sourceType || !sourceId) return;

  // Item da ementa: o sourceId É o id do CourseScheduleItem; o filtro por userId
  // garante que só apagamos alertas do próprio dono.
  if (sourceType.startsWith(SCHEDULE_PREFIX)) {
    await prisma.activityAlert.deleteMany({
      where: { scheduleItemId: sourceId, userId },
    });
    return;
  }

  if (!sourceType.startsWith(ACTIVITY_PREFIX)) return;

  const type = sourceType.slice(ACTIVITY_PREFIX.length);
  // connectionId é cuid (sem ":"), então o primeiro ":" separa do moodleInstanceId.
  const sep = sourceId.indexOf(":");
  if (!type || sep <= 0) return;

  const connectionId = sourceId.slice(0, sep);
  const moodleInstanceId = Number(sourceId.slice(sep + 1));
  if (!connectionId || !Number.isInteger(moodleInstanceId)) return;

  const activities = await prisma.courseActivity.findMany({
    where: { connectionId, moodleInstanceId, type },
    select: { id: true },
  });
  if (activities.length === 0) return;

  // Filtro por userId garante que só apagamos alertas do próprio dono (o userId já vem
  // denormalizado no ActivityAlert).
  await prisma.activityAlert.deleteMany({
    where: { activityId: { in: activities.map((a) => a.id) }, userId },
  });
}
