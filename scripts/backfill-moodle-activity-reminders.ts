/**
 * Backfill B-Reminder: migra os lembretes de prazo Moodle de `moodle_event:*` (calendário)
 * para `moodle_activity:*` (CourseActivity), a fonte canônica. Idempotente.
 *
 *   - Cria/atualiza `moodle_activity:{type}` para cada CourseActivity de disciplina
 *     importada com `dueDate > now` (respeita @@unique[userId,sourceType,sourceId]).
 *   - Soft-deleta os `moodle_event:*` da MESMA conexão cujo `instance` é coberto por uma
 *     CourseActivity (evita duplicata na "Hoje"). NÃO toca em lembretes manuais nem de
 *     outras origens, nem em moodle_event de cursos NÃO importados.
 *
 * Uso (DRY-RUN por padrão — não escreve nada):
 *   node --env-file=.env --import tsx scripts/backfill-moodle-activity-reminders.ts
 * Para aplicar de fato:
 *   node --env-file=.env --import tsx scripts/backfill-moodle-activity-reminders.ts --apply
 *
 * Observação: o resync diário (cron moodle-sync) já faz essa migração incrementalmente
 * após o deploy do B-Reminder; este script só adianta/garante o backfill de uma vez.
 */
import { prisma } from "@/lib/db";
import { buildActivityReminder, type ActivityReminderRow } from "@/server/moodle/sync-core";

const APPLY = process.argv.includes("--apply");

async function main() {
  const conns = await prisma.moodleConnection.findMany({ select: { id: true, userId: true } });
  let created = 0;
  let updated = 0;
  let removed = 0;

  for (const conn of conns) {
    const rows = await prisma.courseActivity.findMany({
      where: { connectionId: conn.id },
      select: {
        type: true,
        title: true,
        dueDate: true,
        moodleUrl: true,
        moodleInstanceId: true,
        studySubject: { select: { name: true, moodleCourse: { select: { shortName: true } } } },
      },
    });
    const acts: ActivityReminderRow[] = rows.map((a) => ({
      type: a.type,
      title: a.title,
      dueDate: a.dueDate ? a.dueDate.toISOString() : null,
      moodleUrl: a.moodleUrl,
      moodleInstanceId: a.moodleInstanceId,
      courseShortName: a.studySubject?.moodleCourse?.shortName ?? a.studySubject?.name ?? null,
    }));
    const covered = new Set(acts.map((a) => a.moodleInstanceId));
    const now = new Date();

    // 1. Materializa moodle_activity:* (prazos futuros).
    for (const a of acts) {
      const r = buildActivityReminder(a, conn.id, now);
      if (!r) continue;
      const existing = await prisma.reminder.findUnique({
        where: {
          userId_sourceType_sourceId: { userId: conn.userId, sourceType: r.sourceType, sourceId: r.sourceId },
        },
        select: { id: true },
      });
      if (existing) {
        if (APPLY) {
          await prisma.reminder.update({
            where: { id: existing.id },
            data: { title: r.title, dueDate: r.dueDate, sourceUrl: r.sourceUrl, deletedAt: null },
          });
        }
        updated++;
      } else {
        if (APPLY) {
          await prisma.reminder.create({
            data: {
              userId: conn.userId,
              title: r.title,
              dueDate: r.dueDate,
              sourceType: r.sourceType,
              sourceId: r.sourceId,
              sourceUrl: r.sourceUrl,
            },
          });
        }
        created++;
      }
    }

    // 2. Soft-delete dos moodle_event:* superados (mesmo instance de uma CourseActivity).
    const evs = await prisma.reminder.findMany({
      where: {
        userId: conn.userId,
        sourceType: { startsWith: "moodle_event" },
        sourceId: { startsWith: `${conn.id}:` },
        deletedAt: null,
      },
      select: { id: true, sourceId: true },
    });
    for (const e of evs) {
      const inst = Number(e.sourceId.split(":").pop());
      if (!Number.isFinite(inst) || !covered.has(inst)) continue;
      if (APPLY) {
        const ts = new Date();
        await prisma.reminder.update({
          where: { id: e.id },
          data: { deletedAt: ts, resolved: true, resolvedAt: ts },
        });
      }
      removed++;
    }
  }

  console.log(
    `${APPLY ? "APPLIED" : "DRY-RUN"}: connections=${conns.length} ` +
      `moodle_activity_created=${created} updated=${updated} moodle_event_softDeleted=${removed}`,
  );
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
