/**
 * Serializadores do Módulo de Estudos: convertem os models Prisma para os DTOs
 * (datas em ISO string, `studyDays` parseado de JSON). Ver `src/types/estudos.ts`.
 */

import type { StudyPlan, StudySubject, StudyTopic } from "@prisma/client";
import type {
  StudyPlanDTO,
  StudySubjectDTO,
  StudyTopicDTO,
  StudentType,
  PlanOrganization,
  PlanOrigin,
  PlanLevel,
  PlanStatus,
  TopicStatus,
  WeekDay,
} from "@/types/estudos";

// `moodleCourse` é opcional: só vem quando a query inclui a relação. Quando ausente,
// os campos moodle* saem null (matéria manual ou query que não pediu a relação).
// `cover` é opcional pelo mesmo motivo de `moodleCourse`: só vem quando a query inclui
// a relação. Ausente → coverUrl null, e o app cai no selo derivado do nome.
type SubjectWithTopics = StudySubject & {
  topics: StudyTopic[];
  moodleCourse?: { moodleCourseId: number; connectionId: string } | null;
  cover?: { url: string } | null;
};
type PlanWithSubjects = StudyPlan & { subjects: SubjectWithTopics[] };

function parseStudyDays(raw: string | null): WeekDay[] | null {
  if (!raw) return null;
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as WeekDay[]) : null;
  } catch {
    return null;
  }
}

export function serializeTopic(t: StudyTopic): StudyTopicDTO {
  return {
    id: t.id,
    subjectId: t.subjectId,
    name: t.name,
    status: t.status as TopicStatus,
    position: t.position,
    notes: t.notes,
  };
}

export function serializeSubject(s: SubjectWithTopics): StudySubjectDTO {
  return {
    id: s.id,
    planId: s.planId,
    name: s.name,
    color: s.color,
    weight: s.weight,
    difficulty: s.difficulty,
    position: s.position,
    topics: (s.topics ?? []).map(serializeTopic),
    // Integração Moodle (B1): nulo em matérias manuais ou quando a relação não foi incluída.
    moodleCourseId: s.moodleCourse?.moodleCourseId ?? null,
    moodleConnectionId: s.moodleCourse?.connectionId ?? null,
    // Capa ilustrada: null enquanto não houver (o app desenha o selo derivado do nome).
    // `coverStatus` é interno e NÃO é exposto — não há spinner de capa no cliente.
    coverUrl: s.cover?.url ?? null,
  };
}

export function serializeStudyPlan(p: PlanWithSubjects): StudyPlanDTO {
  return {
    id: p.id,
    userId: p.userId,
    title: p.title,
    studentType: p.studentType as StudentType,
    goal: p.goal,
    targetDate: p.targetDate ? p.targetDate.toISOString() : null,
    organization: p.organization as PlanOrganization,
    origin: p.origin as PlanOrigin,
    weeklyHours: p.weeklyHours,
    studyDays: parseStudyDays(p.studyDays),
    level: (p.level as PlanLevel | null) ?? null,
    status: p.status as PlanStatus,
    strategy: p.strategy,
    moodleConnectionId: p.moodleConnectionId ?? null,
    subjects: (p.subjects ?? []).map(serializeSubject),
  };
}
