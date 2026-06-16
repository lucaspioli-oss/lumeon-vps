/**
 * Entry point de produção do sync Moodle. Liga as dependências reais (Prisma, push,
 * decryptToken, wrappers REST de `./client`) ao núcleo testável em `./sync-core`.
 *
 * Os route handlers (`/api/moodle/connections/[id]/sync`, `/api/cron/moodle-sync`)
 * importam DAQUI. A lógica em si — idempotência, classificação de status, dedup de
 * reminders, cleanup de órfãos, lock atômico — vive em `sync-core.ts` e é exercida
 * pelos testes com dependências fakes.
 *
 * Mapeamento ao schema (Fase 1, NÃO alterar): `MoodleSyncLog` só tem as colunas
 * `trigger/status/coursesSeen/reviewsCreated/errorMessage/durationMs`. Os contadores
 * extras (topics, reminders atualizados/removidos, grade items) vivem no objeto
 * `SyncResult` retornado — não há coluna para eles e não criamos schema novo.
 */

import { prisma } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { decryptToken } from "@/lib/crypto/moodle-token";
import { reprogramPendingAlerts } from "@/server/estudos/reprogram-activity-alerts";
import {
  getUsersCourses,
  getCourseContents,
  getCalendarEvents,
  getGradeItems,
} from "./client";
import {
  runSyncConnection,
  runSyncAllConnections,
  SyncAlreadyRunningError,
  type SyncDb,
  type SyncDeps,
  type SyncResult,
  type SyncAllResult,
} from "./sync-core";
import { materialContentChanged } from "./ai-core";

export { SyncAlreadyRunningError };
export type { SyncResult, SyncAllResult };

const realDb: SyncDb = {
  async acquireLock(connectionId) {
    const res = await prisma.moodleConnection.updateMany({
      where: { id: connectionId, lastSyncStatus: { not: "running" } },
      data: { lastSyncStatus: "running" },
    });
    return res.count > 0;
  },

  async finalizeStatus(connectionId, data) {
    await prisma.moodleConnection.update({
      where: { id: connectionId },
      data: {
        lastSyncStatus: data.lastSyncStatus,
        lastSyncError: data.lastSyncError,
        lastSyncAt: data.lastSyncAt,
      },
    });
  },

  async getConnection(connectionId) {
    return prisma.moodleConnection.findUnique({
      where: { id: connectionId },
      select: {
        id: true,
        userId: true,
        siteUrl: true,
        moodleUserId: true,
        encryptedToken: true,
      },
    });
  },

  async listSyncableConnectionIds() {
    const rows = await prisma.moodleConnection.findMany({
      where: { lastSyncStatus: { not: "invalid_token" } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  },

  async upsertCourse(connectionId, course, now) {
    await prisma.moodleCourse.upsert({
      where: {
        connectionId_moodleCourseId: {
          connectionId,
          moodleCourseId: course.moodleCourseId,
        },
      },
      update: {
        shortName: course.shortName,
        fullName: course.fullName,
        category: course.category,
        lastSyncedAt: now,
      },
      create: {
        connectionId,
        moodleCourseId: course.moodleCourseId,
        shortName: course.shortName,
        fullName: course.fullName,
        category: course.category,
        lastSyncedAt: now,
      },
    });
  },

  async listImportedCourses(connectionId) {
    const rows = await prisma.moodleCourse.findMany({
      where: { connectionId, studySubjectId: { not: null } },
      select: { id: true, moodleCourseId: true, studySubjectId: true },
    });
    return rows.map((r) => ({
      id: r.id,
      moodleCourseId: r.moodleCourseId,
      studySubjectId: r.studySubjectId as string,
    }));
  },

  async listActivitiesForReminders(connectionId) {
    // Toda CourseActivity tem connectionId e pertence a uma disciplina importada.
    const rows = await prisma.courseActivity.findMany({
      where: { connectionId },
      select: {
        type: true,
        title: true,
        dueDate: true,
        moodleUrl: true,
        moodleInstanceId: true,
        studySubject: {
          select: { name: true, moodleCourse: { select: { shortName: true } } },
        },
      },
    });
    return rows.map((a) => ({
      type: a.type,
      title: a.title,
      dueDate: a.dueDate ? a.dueDate.toISOString() : null,
      moodleUrl: a.moodleUrl,
      moodleInstanceId: a.moodleInstanceId,
      courseShortName: a.studySubject?.moodleCourse?.shortName ?? a.studySubject?.name ?? null,
    }));
  },

  async syncMaterials(subjectId, connectionId, moodleCourseId, materials) {
    // Idempotente por (studySubjectId, sourceKey). NÃO sobrescreve resultado de IA já
    // pronto; mas se o arquivo MUDOU (timemodified diferente) re-enfileira p/ a Etapa 2
    // (aiStatus→pending). Conteúdo idêntico apesar do timemodified novo é detectado
    // depois pelo hash e fecha sem custo (ver ai-core.processClaimedMaterial).
    for (const m of materials) {
      const existing = await prisma.courseMaterial.findUnique({
        where: { studySubjectId_sourceKey: { studySubjectId: subjectId, sourceKey: m.sourceKey } },
        select: { timemodified: true },
      });
      const changed = existing != null && materialContentChanged(existing.timemodified, m.timemodified);
      await prisma.courseMaterial.upsert({
        where: { studySubjectId_sourceKey: { studySubjectId: subjectId, sourceKey: m.sourceKey } },
        update: {
          kind: m.kind,
          title: m.title,
          sectionName: m.sectionName,
          sectionPos: m.sectionPos,
          position: m.position,
          fileUrl: m.fileUrl,
          fileName: m.fileName,
          filePath: m.filePath,
          mimeType: m.mimeType,
          fileSize: m.fileSize,
          moodleUrl: m.moodleUrl,
          timemodified: m.timemodified,
          // Arquivo alterado → reprocessar IA (limpa hash p/ não cair no atalho de dedup).
          ...(changed ? { aiStatus: "pending", aiProcessedAt: null, contentHash: null } : {}),
        },
        create: {
          studySubjectId: subjectId,
          connectionId,
          moodleCourseId,
          moodleModuleId: m.moodleModuleId,
          sourceKey: m.sourceKey,
          kind: m.kind,
          title: m.title,
          sectionName: m.sectionName,
          sectionPos: m.sectionPos,
          position: m.position,
          fileUrl: m.fileUrl,
          fileName: m.fileName,
          filePath: m.filePath,
          mimeType: m.mimeType,
          fileSize: m.fileSize,
          moodleUrl: m.moodleUrl,
          timemodified: m.timemodified,
        },
      });
    }
    return materials.length;
  },

  async syncActivities(subjectId, connectionId, moodleCourseId, activities) {
    // Idempotente por (studySubjectId, type, moodleInstanceId). NÃO toca em
    // description/submissionStatus (enrich/estado, populados à parte).
    for (const a of activities) {
      const saved = await prisma.courseActivity.upsert({
        where: {
          studySubjectId_type_moodleInstanceId: {
            studySubjectId: subjectId,
            type: a.type,
            moodleInstanceId: a.moodleInstanceId,
          },
        },
        update: {
          title: a.title,
          openDate: a.openDate,
          dueDate: a.dueDate,
          closeDate: a.closeDate,
          moodleUrl: a.moodleUrl,
        },
        create: {
          studySubjectId: subjectId,
          connectionId,
          moodleCourseId,
          moodleModuleId: a.moodleModuleId,
          moodleInstanceId: a.moodleInstanceId,
          type: a.type,
          title: a.title,
          openDate: a.openDate,
          dueDate: a.dueDate,
          closeDate: a.closeDate,
          moodleUrl: a.moodleUrl,
        },
        select: { id: true, dueDate: true },
      });
      // Fase 2: se o prazo mudou, reprograma os alertas push pendentes desta atividade
      // (no-op quando não há alertas opt-in, o caso comum).
      await reprogramPendingAlerts(saved.id, saved.dueDate);
    }
    return activities.length;
  },

  async markContentSynced(moodleCourseRowId, now) {
    await prisma.moodleCourse.update({
      where: { id: moodleCourseRowId },
      data: { contentSyncStatus: "ready", contentSyncedAt: now },
    });
  },

  async findReminder(userId, sourceType, sourceId) {
    return prisma.reminder.findUnique({
      where: { userId_sourceType_sourceId: { userId, sourceType, sourceId } },
      select: { id: true },
    });
  },

  async createReminder(userId, r) {
    await prisma.reminder.create({
      data: {
        userId,
        title: r.title,
        dueDate: r.dueDate,
        sourceType: r.sourceType,
        sourceId: r.sourceId,
        sourceUrl: r.sourceUrl,
      },
    });
  },

  async updateReminder(userId, r) {
    await prisma.reminder.update({
      where: {
        userId_sourceType_sourceId: {
          userId,
          sourceType: r.sourceType,
          sourceId: r.sourceId,
        },
      },
      // Reativa um prazo que reaparece no calendário (deletedAt:null); preserva
      // `resolved` (o user pode tê-lo marcado manualmente).
      data: { title: r.title, dueDate: r.dueDate, sourceUrl: r.sourceUrl, deletedAt: null },
    });
  },

  async listMoodleEventReminders(userId, connectionId) {
    const rows = await prisma.reminder.findMany({
      where: {
        userId,
        sourceType: { startsWith: "moodle_event" },
        sourceId: { startsWith: `${connectionId}:` },
        deletedAt: null,
      },
      select: { id: true, sourceId: true },
    });
    return rows.map((r) => ({ id: r.id, sourceId: r.sourceId as string }));
  },

  async softDeleteReminder(id, now) {
    await prisma.reminder.update({
      where: { id },
      data: { deletedAt: now, resolved: true, resolvedAt: now },
    });
  },

  async createSyncLog(input) {
    await prisma.moodleSyncLog.create({
      data: {
        connectionId: input.connectionId,
        trigger: input.trigger,
        status: input.status,
        coursesSeen: input.coursesUpserted,
        reviewsCreated: input.remindersCreated,
        errorMessage: input.errorMessage,
        durationMs: input.durationMs,
      },
    });
  },
};

const defaultDeps: SyncDeps = {
  db: realDb,
  moodle: { getUsersCourses, getCourseContents, getCalendarEvents, getGradeItems },
  decrypt: decryptToken,
  push: sendPushToUser,
  now: () => new Date(),
  // Fase opt-in: o sync NÃO materializa mais Reminder de prazo automaticamente. Entregas/
  // provas só viram lembrete/evento/tarefa quando o aluno seleciona (activities/schedule).
  materializeReminders: false,
};

/** Sincroniza uma connection (usado pelo endpoint on-demand e pelo batch do cron). */
export function syncConnection(
  connectionId: string,
  trigger: "cron" | "manual" = "manual",
): Promise<SyncResult> {
  return runSyncConnection(connectionId, trigger, defaultDeps);
}

/** Sincroniza todas as connections sincronizáveis (usado pelo cron). */
export function syncAllConnections(): Promise<SyncAllResult> {
  return runSyncAllConnections(defaultDeps);
}
