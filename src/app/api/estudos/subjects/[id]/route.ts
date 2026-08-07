import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeSubject } from "@/server/estudos/serialize";
import { scheduleSourceType } from "@/server/estudos/syllabus-activities-core";
import { requireActivePlan } from "@/lib/require-plan";

function clamp(n: unknown, min: number, max: number): number | undefined {
  if (typeof n !== "number" || Number.isNaN(n)) return undefined;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Confirma que a matéria pertence a um plano do usuário. */
async function ownsSubject(subjectId: string, userId: string): Promise<boolean> {
  const subject = await prisma.studySubject.findFirst({
    where: { id: subjectId, plan: { userId } },
    select: { id: true },
  });
  return !!subject;
}

// PATCH — edita nome/cor/peso/dificuldade/posição
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const { id } = await params;

    if (!(await ownsSubject(id, session.user.id))) {
      return NextResponse.json({ error: "Matéria não encontrada" }, { status: 404 });
    }

    const body = await request.json();
    const data: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
    if ("color" in body) data.color = typeof body.color === "string" && body.color.trim() ? body.color.trim() : null;
    const weight = clamp(body.weight, 1, 5);
    if (weight !== undefined) data.weight = weight;
    const difficulty = clamp(body.difficulty, 1, 5);
    if (difficulty !== undefined) data.difficulty = difficulty;
    if (typeof body.position === "number") data.position = Math.round(body.position);

    const subject = await prisma.studySubject.update({
      where: { id },
      data,
      include: { topics: { orderBy: { position: "asc" } }, cover: { select: { url: true } } },
    });

    return NextResponse.json({ subject: serializeSubject(subject) });
  } catch (error) {
    console.error("[Estudos] Erro ao editar matéria:", error);
    return NextResponse.json({ error: "Falha ao editar matéria" }, { status: 500 });
  }
}

// DELETE — remove a matéria (cascateia tópicos)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const { id } = await params;
    const userId = session.user.id;

    if (!(await ownsSubject(id, userId))) {
      return NextResponse.json({ error: "Matéria não encontrada" }, { status: 404 });
    }

    // Atividades + entregas/provas da ementa desta matéria → (sourceType, sourceId) p/
    // remover os Event/Task/Reminder materializados via opt-in. Lido ANTES do delete
    // (o cascade remove CourseActivity/CourseScheduleItem).
    const [activities, scheduleItems] = await Promise.all([
      prisma.courseActivity.findMany({
        where: { studySubjectId: id },
        select: { type: true, moodleInstanceId: true, connectionId: true },
      }),
      prisma.courseScheduleItem.findMany({
        where: { studySubjectId: id, type: { in: ["deadline", "exam"] } },
        select: { id: true, type: true },
      }),
    ]);
    const orSources = [
      ...activities.map((a) => ({
        sourceType: `moodle_activity:${a.type}`,
        sourceId: `${a.connectionId}:${a.moodleInstanceId}`,
      })),
      ...scheduleItems.map((s) => ({
        sourceType: scheduleSourceType(s.type),
        sourceId: s.id,
      })),
    ];

    await prisma.$transaction(async (tx) => {
      if (orSources.length > 0) {
        // Casa exatamente os materializados desta matéria (manuais têm source* null → fora).
        await tx.event.deleteMany({ where: { userId, OR: orSources } });
        await tx.task.deleteMany({ where: { userId, OR: orSources } });
        await tx.reminder.deleteMany({ where: { userId, OR: orSources } });
      }
      // Cascade: CourseMaterial/CourseActivity/CourseScheduleItem/StudyTopic + ActivityAlert
      // (FK→CourseActivity/CourseScheduleItem) somem; MoodleCourse.studySubjectId volta a
      // null (SetNull).
      await tx.studySubject.delete({ where: { id } });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[Estudos] Erro ao remover matéria:", error);
    return NextResponse.json({ error: "Falha ao remover matéria" }, { status: 500 });
  }
}
