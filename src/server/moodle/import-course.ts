/**
 * Importa UM curso Moodle (já upsertado em MoodleCourse pelo sync) como StudySubject de
 * um plano. Extraído para ser reusado pelo bootstrap de um clique (loop nos cursos
 * escolhidos na tela de revisão). Espelha a Etapa 1 do import opt-in por curso
 * (`/api/moodle/connections/[id]/courses/[moodleCourseId]/import`): estrutura materiais
 * (aiStatus="pending" → o cron `moodle-ai` drena a Etapa 2) e atividades, SEM IA aqui.
 *
 * Idempotente por curso: se o MoodleCourse já está vinculado a um StudySubject, devolve
 * `already_imported` (o bootstrap simplesmente ignora). O fetch do conteúdo roda FORA da
 * transação; a criação (subject + materiais + atividades + ponte studySubjectId) DENTRO.
 */

import { prisma } from "@/lib/db";
import { decryptToken } from "@/lib/crypto/moodle-token";
import { getCourseContents } from "./client";
import { tokenAad } from "./sync-core";
import { buildSubjectBase } from "./import-core";
import { mapModulesToMaterials, mapModulesToActivities } from "./content-core";

export interface ImportConnCtx {
  id: string;
  userId: string;
  siteUrl: string;
  encryptedToken: string;
}

export type ImportCourseResult =
  | { ok: true; subjectId: string }
  | { ok: false; reason: "course_not_found" | "already_imported" };

export async function importCourseToPlan(
  conn: ImportConnCtx,
  moodleCourseId: number,
  planId: string,
  position: number,
): Promise<ImportCourseResult> {
  const course = await prisma.moodleCourse.findFirst({
    where: { connectionId: conn.id, moodleCourseId },
    select: { id: true, shortName: true, fullName: true, studySubjectId: true },
  });
  if (!course) return { ok: false, reason: "course_not_found" };
  // Já vinculado a uma matéria (deste ou de outro plano) → idempotente, não duplica.
  if (course.studySubjectId) return { ok: false, reason: "already_imported" };

  // Fetch do conteúdo fora da transação (pode lançar MoodleError/MoodleTokenInvalidError;
  // o chamador trata — token inválido aborta o bootstrap, erro pontual pula o curso).
  const token = decryptToken(conn.encryptedToken, tokenAad(conn.userId, conn.siteUrl));
  const contents = await getCourseContents(conn.siteUrl, token, moodleCourseId);

  const subjectBase = buildSubjectBase(
    { fullName: course.fullName, shortName: course.shortName },
    position,
  );
  const materials = mapModulesToMaterials(contents);
  const activities = mapModulesToActivities(contents);

  const subject = await prisma.$transaction(async (tx) => {
    const s = await tx.studySubject.create({
      data: {
        planId,
        name: subjectBase.name,
        color: subjectBase.color,
        position: subjectBase.position,
      },
    });

    if (materials.length > 0) {
      await tx.courseMaterial.createMany({
        data: materials.map((m) => ({
          ...m,
          studySubjectId: s.id,
          connectionId: conn.id,
          moodleCourseId,
        })),
      });
    }
    if (activities.length > 0) {
      await tx.courseActivity.createMany({
        data: activities.map((a) => ({
          studySubjectId: s.id,
          connectionId: conn.id,
          moodleCourseId,
          moodleModuleId: a.moodleModuleId,
          moodleInstanceId: a.moodleInstanceId,
          type: a.type,
          title: a.title,
          openDate: a.openDate,
          dueDate: a.dueDate,
          closeDate: a.closeDate,
          moodleUrl: a.moodleUrl,
        })),
      });
    }

    await tx.moodleCourse.update({
      where: { id: course.id },
      data: { studySubjectId: s.id, contentSyncStatus: "ready", contentSyncedAt: new Date() },
    });
    return s;
  });

  return { ok: true, subjectId: subject.id };
}
