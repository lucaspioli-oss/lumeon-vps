import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { deriveContentStatus } from "@/server/moodle/ai-core";
import {
  mergeSyllabusActivities,
  scheduleSourceType,
  scheduleTypeToActivityType,
  SCHEDULE_SOURCE_PREFIX,
} from "@/server/estudos/syllabus-activities-core";
import type {
  MoodleSubjectContentDTO,
  MoodleContentStatus,
  CourseMaterialDTO,
  CourseActivityDTO,
  CourseScheduleItemDTO,
  MaterialKind,
  MaterialAiStatus,
  CourseActivityType,
  ScheduleItemType,
  ScheduleItemSource,
} from "@/types/estudos";

/**
 * GET /api/estudos/subjects/[id]/moodle-content
 *
 * Contrato v1 (B1) do conteúdo estruturado de uma matéria importada do Moodle:
 * Materiais (slides/leituras/plano de ensino), Tarefas/Avaliações (assign/quiz com
 * prazo) e Cronograma (extraído por IA, B2). Substitui o checklist de StudyTopic.
 * Datas em ISO 8601. Apenas leitura — não dispara sync.
 *
 * `activities[]` FUNDE (aditivo/retrocompatível) as entregas/provas qualificadas da
 * EMENTA (CourseScheduleItem deadline/exam de alta confiança, deduplicadas contra as
 * assign/quiz reais — ver syllabus-activities-core.ts): aparecem com origin="syllabus",
 * id do schedule item e placeholders nos campos exclusivos do Moodle. O cronograma
 * (`schedule[]`) segue completo p/ o calendário — a fusão NÃO remove itens de lá.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: subjectId } = await params;

    // Ownership via plano (404 não vaza existência). Traz o status da estruturação.
    const subject = await prisma.studySubject.findFirst({
      where: { id: subjectId, plan: { userId } },
      select: {
        id: true,
        moodleCourse: { select: { moodleCourseId: true, contentSyncStatus: true } },
      },
    });
    if (!subject) {
      return NextResponse.json({ error: "Matéria não encontrada" }, { status: 404 });
    }
    if (!subject.moodleCourse) {
      return NextResponse.json(
        { error: "Matéria não vinculada a um curso Moodle" },
        { status: 404 },
      );
    }

    const [materials, activities, scheduleItems] = await Promise.all([
      prisma.courseMaterial.findMany({
        where: { studySubjectId: subjectId },
        orderBy: [{ sectionPos: "asc" }, { position: "asc" }],
      }),
      prisma.courseActivity.findMany({
        where: { studySubjectId: subjectId },
        orderBy: [{ dueDate: "asc" }],
      }),
      prisma.courseScheduleItem.findMany({
        where: { studySubjectId: subjectId },
        orderBy: [{ date: "asc" }],
      }),
    ]);

    // Entregas/provas da EMENTA qualificadas p/ a aba de entregas (deadline/exam de
    // alta confiança), deduplicadas contra as assign/quiz reais (estas prevalecem).
    const syllabusActivities = mergeSyllabusActivities(
      scheduleItems.map((s) => ({
        id: s.id,
        type: s.type,
        title: s.title,
        date: s.date,
        description: s.description,
        source: s.source,
        confidence: s.confidence,
      })),
      activities.map((a) => ({ title: a.title, dueDate: a.dueDate })),
    );

    // #5: estado de agendamento opt-in por atividade — Event/Task materializados (casados
    // por (sourceType, sourceId), a mesma chave da rota schedule) + alertas gravados.
    // Itens da ementa usam sourceType "moodle_schedule:{type}" + sourceId = id do item.
    const actSourceIds = activities.map((a) => `${a.connectionId}:${a.moodleInstanceId}`);
    const activityIds = activities.map((a) => a.id);
    const syllabusIds = syllabusActivities.map((s) => s.id);
    const sourceConds = [
      ...(activities.length
        ? [{ sourceType: { startsWith: "moodle_activity:" }, sourceId: { in: actSourceIds } }]
        : []),
      ...(syllabusIds.length
        ? [{ sourceType: { startsWith: SCHEDULE_SOURCE_PREFIX }, sourceId: { in: syllabusIds } }]
        : []),
    ];
    const alertConds = [
      ...(activityIds.length ? [{ activityId: { in: activityIds } }] : []),
      ...(syllabusIds.length ? [{ scheduleItemId: { in: syllabusIds } }] : []),
    ];
    const [events, tasks, alerts] = await Promise.all([
      sourceConds.length
        ? prisma.event.findMany({
            where: { userId, OR: sourceConds },
            select: { sourceType: true, sourceId: true },
          })
        : Promise.resolve([] as { sourceType: string | null; sourceId: string | null }[]),
      sourceConds.length
        ? prisma.task.findMany({
            where: { userId, OR: sourceConds },
            select: { sourceType: true, sourceId: true },
          })
        : Promise.resolve([] as { sourceType: string | null; sourceId: string | null }[]),
      alertConds.length
        ? prisma.activityAlert.findMany({
            where: { OR: alertConds },
            select: { activityId: true, scheduleItemId: true, offsetMinutes: true },
          })
        : Promise.resolve(
            [] as { activityId: string | null; scheduleItemId: string | null; offsetMinutes: number }[],
          ),
    ]);
    // Chave (sourceType|sourceId) p/ não confundir assignment e quiz de mesmo instanceId.
    const eventKeys = new Set(events.map((e) => `${e.sourceType}|${e.sourceId}`));
    const taskKeys = new Set(tasks.map((t) => `${t.sourceType}|${t.sourceId}`));
    // Offsets por alvo (id da CourseActivity OU do CourseScheduleItem — nunca colidem).
    const alertsByTarget = new Map<string, number[]>();
    for (const al of alerts) {
      const target = al.activityId ?? al.scheduleItemId;
      if (!target) continue;
      const arr = alertsByTarget.get(target) ?? [];
      arr.push(al.offsetMinutes);
      alertsByTarget.set(target, arr);
    }

    const iso = (d: Date | null) => (d ? d.toISOString() : null);

    const materialsDto: CourseMaterialDTO[] = materials.map((m) => ({
      id: m.id,
      studySubjectId: m.studySubjectId,
      moodleCourseId: m.moodleCourseId,
      moodleModuleId: m.moodleModuleId,
      kind: m.kind as MaterialKind,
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
      aiSummary: m.aiSummary,
      aiDocType: m.aiDocType,
      aiStatus: m.aiStatus as MaterialAiStatus,
    }));

    const activitiesDto: CourseActivityDTO[] = activities.map((a) => {
      const key = `moodle_activity:${a.type}|${a.connectionId}:${a.moodleInstanceId}`;
      return {
        id: a.id,
        studySubjectId: a.studySubjectId,
        moodleCourseId: a.moodleCourseId,
        moodleModuleId: a.moodleModuleId,
        moodleInstanceId: a.moodleInstanceId,
        type: a.type as CourseActivityType,
        title: a.title,
        description: a.description,
        openDate: iso(a.openDate),
        dueDate: iso(a.dueDate),
        closeDate: iso(a.closeDate),
        moodleUrl: a.moodleUrl,
        submissionStatus: a.submissionStatus,
        addedToAgenda: eventKeys.has(key),
        addedToTasks: taskKeys.has(key),
        alertOffsets: (alertsByTarget.get(a.id) ?? []).sort((x, y) => x - y),
        origin: "moodle",
      };
    });

    // Itens da ementa fundidos: id = id do CourseScheduleItem (aceito pelo POST
    // .../activities/schedule); campos exclusivos do Moodle com placeholders seguros.
    const moodleCourseId = subject.moodleCourse.moodleCourseId;
    const syllabusDto: CourseActivityDTO[] = syllabusActivities.map((s) => {
      const key = `${scheduleSourceType(s.type)}|${s.id}`;
      return {
        id: s.id,
        studySubjectId: subjectId,
        moodleCourseId,
        moodleModuleId: `syllabus:${s.id}`,
        moodleInstanceId: 0,
        type: scheduleTypeToActivityType(s.type) ?? "assignment",
        title: s.title,
        description: s.description,
        openDate: null,
        dueDate: s.date.toISOString(),
        closeDate: null,
        moodleUrl: null,
        submissionStatus: null,
        addedToAgenda: eventKeys.has(key),
        addedToTasks: taskKeys.has(key),
        alertOffsets: (alertsByTarget.get(s.id) ?? []).sort((x, y) => x - y),
        origin: "syllabus",
      };
    });

    // Lista única ordenada por prazo (sem prazo por último, como o orderBy do banco).
    const mergedActivitiesDto = [...activitiesDto, ...syllabusDto].sort((a, b) => {
      if (a.dueDate === null) return b.dueDate === null ? 0 : 1;
      if (b.dueDate === null) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });

    const scheduleDto: CourseScheduleItemDTO[] = scheduleItems.map((s) => ({
      id: s.id,
      studySubjectId: s.studySubjectId,
      moodleCourseId: s.moodleCourseId,
      type: s.type as ScheduleItemType,
      title: s.title,
      date: s.date.toISOString(),
      endDate: iso(s.endDate),
      description: s.description,
      source: s.source as ScheduleItemSource,
      sourceMaterialId: s.sourceMaterialId,
      confidence: s.confidence,
    }));

    // Status determinístico (B2): "structuring" (B1 ainda estruturando) tem prioridade;
    // caso contrário deriva do aiStatus dos materiais (analyzing→ready/partial/error).
    const base = subject.moodleCourse.contentSyncStatus as MoodleContentStatus | null;
    const status: MoodleContentStatus =
      base === "structuring" ? "structuring" : deriveContentStatus(materials);

    const payload: MoodleSubjectContentDTO = {
      status,
      materials: materialsDto,
      activities: mergedActivitiesDto,
      schedule: scheduleDto,
    };
    return NextResponse.json(payload);
  } catch (error) {
    console.error("[Estudos] Erro ao buscar moodle-content:", error);
    return NextResponse.json({ error: "Falha ao buscar conteúdo" }, { status: 500 });
  }
}
