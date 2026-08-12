import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";
import {
  mergeSyllabusActivities,
  scheduleSourceType,
} from "@/server/estudos/syllabus-activities-core";

/**
 * POST /api/estudos/subjects/[id]/activities/schedule — opt-in das entregas/provas.
 *
 * O aluno seleciona atividades e confirma destino (Agenda/Tarefas) + alertas. Cada
 * atividade com prazo vira, idempotentemente (chave (userId, sourceType, sourceId),
 * a mesma do Reminder), um Event e/ou uma Task, e grava os ActivityAlert escolhidos
 * (fonte da verdade durável dos offsets, drenados pelo cron /api/cron/activity-alerts).
 * Reenviar a mesma atividade ATUALIZA destino/alertas, não duplica.
 *
 * `activityIds` aceita ids de CourseActivity (assign/quiz reais) E de
 * CourseScheduleItem (entregas/provas da EMENTA fundidas na aba de entregas pelo GET
 * moodle-content). Itens da ementa só são aceitos se qualificam na fusão (mesma regra
 * do GET — ver syllabus-activities-core.ts); têm precisão de DIA (12:00Z), então
 * materializam como dia inteiro (Event allDay / Task sem hora) e o alerta usa
 * scheduleItemId em vez de activityId.
 *
 * Resposta: 200 simples — o app invalida e refaz o GET .../moodle-content, que reflete
 * addedToAgenda/addedToTasks/alertOffsets.
 */

// Offsets aceitos (minutos antes do prazo): 1h | 5h | 1 dia | 1 semana.
const ALLOWED_OFFSETS = new Set([60, 300, 1440, 10080]);
const TZ = "America/Sao_Paulo";

const scheduleSchema = z.object({
  activityIds: z.array(z.string()).min(1).max(200),
  toAgenda: z.boolean(),
  toTasks: z.boolean(),
  alertOffsets: z.array(z.number().int().positive()),
});

/** Converte um instante (UTC) para data/hora locais (America/Sao_Paulo). */
function localParts(d: Date): { date: string; time: string } {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d); // YYYY-MM-DD
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d); // HH:MM
  return { date, time };
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id: subjectId } = await params;

    const body = await request.json().catch(() => null);
    const parsed = scheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    const { activityIds, toAgenda, toTasks } = parsed.data;
    // Conjunto canônico desejado de alertas (dedup + só offsets válidos).
    const offsets = [...new Set(parsed.data.alertOffsets.filter((o) => ALLOWED_OFFSETS.has(o)))];

    // Ownership: a matéria pertence a um plano do usuário (404 não vaza existência).
    const owns = await prisma.studySubject.findFirst({
      where: { id: subjectId, plan: { userId } },
      select: { id: true },
    });
    if (!owns) {
      return NextResponse.json({ error: "Matéria não encontrada" }, { status: 404 });
    }

    // Só atividades desta matéria E com prazo (sem dueDate não há o que agendar).
    const activities = await prisma.courseActivity.findMany({
      where: { id: { in: activityIds }, studySubjectId: subjectId, dueDate: { not: null } },
      select: {
        id: true,
        type: true,
        title: true,
        dueDate: true,
        moodleInstanceId: true,
        connectionId: true,
        moodleUrl: true,
      },
    });

    // Itens da EMENTA: refaz a fusão completa da matéria (qualificação + dedupe contra
    // as atividades reais, paridade exata com o GET) e aceita só os ids que sobrevivem
    // — um id de item desqualificado/ocultado é ignorado silenciosamente.
    const requested = new Set(activityIds);
    const [allScheduleItems, allActivities] = await Promise.all([
      prisma.courseScheduleItem.findMany({
        where: { studySubjectId: subjectId, type: { in: ["deadline", "exam"] } },
        select: {
          id: true,
          type: true,
          title: true,
          date: true,
          description: true,
          source: true,
          confidence: true,
        },
      }),
      prisma.courseActivity.findMany({
        where: { studySubjectId: subjectId },
        select: { title: true, dueDate: true },
      }),
    ]);
    const syllabusItems = mergeSyllabusActivities(allScheduleItems, allActivities).filter((s) =>
      requested.has(s.id),
    );

    await prisma.$transaction(async (tx) => {
      for (const a of activities) {
        const due = a.dueDate as Date;
        const sourceType = `moodle_activity:${a.type}`;
        const sourceId = `${a.connectionId}:${a.moodleInstanceId}`;
        const { date, time } = localParts(due);
        const hasTime = time !== "00:00"; // prazo à meia-noite local ⇒ tratado como dia inteiro

        if (toAgenda) {
          const isAllDay = !hasTime;
          const startTime = isAllDay ? "00:00" : time;
          const endTime = isAllDay ? "23:59" : time;
          await tx.event.upsert({
            where: { userId_sourceType_sourceId: { userId, sourceType, sourceId } },
            update: {
              title: a.title,
              startDate: date,
              endDate: date,
              startTime,
              endTime,
              allDay: isAllDay,
              category: "faculdade",
              sourceUrl: a.moodleUrl,
            },
            create: {
              userId,
              title: a.title,
              startDate: date,
              endDate: date,
              startTime,
              endTime,
              allDay: isAllDay,
              category: "faculdade",
              sourceType,
              sourceId,
              sourceUrl: a.moodleUrl,
            },
          });
        }

        if (toTasks) {
          await tx.task.upsert({
            where: { userId_sourceType_sourceId: { userId, sourceType, sourceId } },
            update: { title: a.title, date, time: hasTime ? time : null },
            create: {
              userId,
              title: a.title,
              date,
              time: hasTime ? time : null,
              sourceType,
              sourceId,
              sourceUrl: a.moodleUrl,
            },
          });
        }

        // Alertas: o conjunto enviado SUBSTITUI o atual (remove os ausentes, upsert os
        // presentes). `scheduledFor = dueDate - offset`. O cron de Fase 2 drena.
        if (offsets.length === 0) {
          await tx.activityAlert.deleteMany({ where: { activityId: a.id } });
        } else {
          await tx.activityAlert.deleteMany({
            where: { activityId: a.id, offsetMinutes: { notIn: offsets } },
          });
          for (const off of offsets) {
            const scheduledFor = new Date(due.getTime() - off * 60_000);
            await tx.activityAlert.upsert({
              where: { activityId_offsetMinutes: { activityId: a.id, offsetMinutes: off } },
              update: { scheduledFor, sentAt: null, userId },
              create: { activityId: a.id, userId, offsetMinutes: off, scheduledFor },
            });
          }
        }
      }

      // Entregas/provas da EMENTA: mesma mecânica, com sourceType "moodle_schedule:
      // {type}" + sourceId = id do item (estável entre reanálises) e alerta apontando
      // p/ scheduleItemId. Data tem precisão de DIA (12:00Z) → sempre dia inteiro.
      for (const s of syllabusItems) {
        const sourceType = scheduleSourceType(s.type);
        const sourceId = s.id;
        const { date } = localParts(s.date);

        if (toAgenda) {
          await tx.event.upsert({
            where: { userId_sourceType_sourceId: { userId, sourceType, sourceId } },
            update: {
              title: s.title,
              startDate: date,
              endDate: date,
              startTime: "00:00",
              endTime: "23:59",
              allDay: true,
              category: "faculdade",
              sourceUrl: null,
            },
            create: {
              userId,
              title: s.title,
              startDate: date,
              endDate: date,
              startTime: "00:00",
              endTime: "23:59",
              allDay: true,
              category: "faculdade",
              sourceType,
              sourceId,
              sourceUrl: null,
            },
          });
        }

        if (toTasks) {
          await tx.task.upsert({
            where: { userId_sourceType_sourceId: { userId, sourceType, sourceId } },
            update: { title: s.title, date, time: null },
            create: {
              userId,
              title: s.title,
              date,
              time: null,
              sourceType,
              sourceId,
              sourceUrl: null,
            },
          });
        }

        if (offsets.length === 0) {
          await tx.activityAlert.deleteMany({ where: { scheduleItemId: s.id } });
        } else {
          await tx.activityAlert.deleteMany({
            where: { scheduleItemId: s.id, offsetMinutes: { notIn: offsets } },
          });
          for (const off of offsets) {
            const scheduledFor = new Date(s.date.getTime() - off * 60_000);
            await tx.activityAlert.upsert({
              where: {
                scheduleItemId_offsetMinutes: { scheduleItemId: s.id, offsetMinutes: off },
              },
              update: { scheduledFor, sentAt: null, userId },
              create: { scheduleItemId: s.id, userId, offsetMinutes: off, scheduledFor },
            });
          }
        }
      }
    });

    return NextResponse.json({ ok: true, scheduled: activities.length + syllabusItems.length });
  } catch (error) {
    console.error("[Estudos] Erro ao agendar atividades:", error);
    return NextResponse.json({ error: "Falha ao agendar" }, { status: 500 });
  }
}
