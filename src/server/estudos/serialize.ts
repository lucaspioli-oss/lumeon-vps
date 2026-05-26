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

type SubjectWithTopics = StudySubject & { topics: StudyTopic[] };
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
    subjects: (p.subjects ?? []).map(serializeSubject),
  };
}
