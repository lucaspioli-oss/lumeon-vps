import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { decryptToken } from "@/lib/crypto/moodle-token";
import { getCourseContents, MoodleError, MoodleTokenInvalidError } from "@/server/moodle/client";
import { tokenAad } from "@/server/moodle/sync-core";
import { decideImport, buildSubjectBase } from "@/server/moodle/import-core";
import { mapModulesToMaterials, mapModulesToActivities } from "@/server/moodle/content-core";
import { importCourseSchema } from "@/server/moodle/schemas";
import { serializeSubject } from "@/server/estudos/serialize";
import { resolveSubjectCover } from "@/server/estudos/cover";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * POST /api/moodle/connections/[id]/courses/[moodleCourseId]/import
 * Importa um curso Moodle como StudySubject num plano do usuário (opt-in).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; moodleCourseId: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id, moodleCourseId: moodleCourseIdRaw } = await params;
    const moodleCourseId = Number(moodleCourseIdRaw);
    if (!Number.isInteger(moodleCourseId)) {
      return NextResponse.json({ error: "Curso inválido" }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = importCourseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const { planId } = parsed.data;

    // Ownership 1: connection é do user.
    const connection = await prisma.moodleConnection.findFirst({
      where: { id, userId },
      select: { id: true, userId: true, siteUrl: true, moodleUserId: true, encryptedToken: true },
    });
    if (!connection) {
      return NextResponse.json({ error: "Conexão não encontrada" }, { status: 404 });
    }

    const course = await prisma.moodleCourse.findFirst({
      where: { connectionId: id, moodleCourseId },
      select: { id: true, shortName: true, fullName: true, studySubjectId: true },
    });
    if (!course) {
      return NextResponse.json({ error: "Curso não encontrado" }, { status: 404 });
    }

    // Plano: busca SEM escopo de user para distinguir 404 (inexistente) de 403 (alheio).
    const plan = await prisma.studyPlan.findUnique({
      where: { id: planId },
      select: { id: true, userId: true, _count: { select: { subjects: true } } },
    });

    const decision = decideImport({
      planOwnerId: plan?.userId ?? null,
      sessionUserId: userId,
      existingStudySubjectId: course.studySubjectId,
    });
    if (!decision.ok) {
      const payload: Record<string, unknown> = { error: decision.error };
      if (decision.studySubjectId) payload.studySubjectId = decision.studySubjectId;
      return NextResponse.json(payload, { status: decision.status });
    }

    // Busca conteúdo do curso no Moodle (fora da transação).
    let contents: unknown[];
    try {
      const token = decryptToken(connection.encryptedToken, tokenAad(userId, connection.siteUrl));
      contents = await getCourseContents(connection.siteUrl, token, moodleCourseId);
    } catch (err) {
      if (err instanceof MoodleTokenInvalidError) {
        return NextResponse.json(
          { error: "Sessão Moodle inválida. Reconecte a conta." },
          { status: 400 },
        );
      }
      if (err instanceof MoodleError) {
        return NextResponse.json({ error: "Não conseguimos falar com o Moodle agora." }, { status: 502 });
      }
      throw err;
    }

    const position = plan?._count.subjects ?? 0;
    const subjectBase = buildSubjectBase(
      { fullName: course.fullName, shortName: course.shortName },
      position,
    );

    // Etapa 1 (estruturação, SEM IA): classifica os módulos do get_contents por
    // modname. Prazos de assign/quiz saem de module.dates[] (sem mod_assign/mod_quiz).
    const materials = mapModulesToMaterials(contents);
    const activities = mapModulesToActivities(contents);

    // create do subject (SEM StudyTopic Moodle) + materiais/atividades + ponte
    // studySubjectId, tudo numa transação (sem matéria órfã, sem conteúdo órfão).
    const created = await prisma.$transaction(async (tx) => {
      const subject = await tx.studySubject.create({
        data: {
          planId,
          name: subjectBase.name,
          color: subjectBase.color,
          position: subjectBase.position,
        },
        include: { topics: { orderBy: { position: "asc" } }, cover: { select: { url: true } } },
      });

      if (materials.length > 0) {
        await tx.courseMaterial.createMany({
          data: materials.map((m) => ({
            ...m,
            studySubjectId: subject.id,
            connectionId: connection.id,
            moodleCourseId,
          })),
        });
      }
      if (activities.length > 0) {
        await tx.courseActivity.createMany({
          data: activities.map((a) => ({
            studySubjectId: subject.id,
            connectionId: connection.id,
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
        data: {
          studySubjectId: subject.id,
          contentSyncStatus: "ready",
          contentSyncedAt: new Date(),
        },
      });
      return subject;
    });

    // Rede de segurança: normalmente quem resolve a capa é o fim da Etapa 2 (com o
    // tema que a IA extraiu do plano de ensino). Este disparo cobre o curso sem
    // material analisável, em que a Etapa 2 nunca chega a rodar. Idempotente — se a
    // Etapa 2 chegar primeiro, o resolve sai no `already_linked`.
    void resolveSubjectCover(created.id).catch((err) => {
      console.error("[Moodle] resolveSubjectCover falhou:", err);
    });

    return NextResponse.json(serializeSubject(created), { status: 201 });
  } catch (error) {
    console.error("[Moodle] Erro ao importar curso:", error);
    return NextResponse.json({ error: "Falha ao importar curso" }, { status: 500 });
  }
}
