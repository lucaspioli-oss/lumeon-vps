/**
 * Tipos do domínio do Módulo de Estudos.
 *
 * Espelham os models Prisma (StudyPlan, StudySubject, StudyTopic,
 * StudySession, StudyReview) e definem o input do Wizard de IA.
 *
 * Ver plano completo em `docs/ESTUDOS-MODULE.md`.
 */

/* ------------------------------------------------------------------ */
/*  ENUMS (string unions)                                             */
/* ------------------------------------------------------------------ */

export type StudentType =
  | "vestibular"
  | "concurso"
  | "faculdade"
  | "escola"
  | "livre";

export type PlanOrganization = "cycle" | "weekly";

export type PlanOrigin = "manual" | "ai";

export type PlanLevel = "scratch" | "reviewing" | "final_stretch";

export type PlanStatus = "active" | "archived" | "completed";

export type TopicStatus = "todo" | "studying" | "done" | "mastered";

export type SessionKind = "theory" | "exercises" | "review" | "simulation";

export type SessionStatus = "active" | "completed" | "abandoned";

export type ReviewStatus = "pending" | "done" | "skipped";

/** Dias da semana (para modo `weekly` e `studyDays`). */
export type WeekDay = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/* ------------------------------------------------------------------ */
/*  ENTIDADES (shape de domínio, datas como ISO string na API)        */
/* ------------------------------------------------------------------ */

export interface StudyTopicDTO {
  id: string;
  subjectId: string;
  name: string;
  status: TopicStatus;
  position: number;
  notes: string | null;
}

export interface StudySubjectDTO {
  id: string;
  planId: string;
  name: string;
  color: string | null;
  /** 1-5 prioridade/peso. */
  weight: number;
  /** 1-5 dificuldade percebida. */
  difficulty: number;
  position: number;
  topics: StudyTopicDTO[];
}

export interface StudyPlanDTO {
  id: string;
  userId: string;
  title: string;
  studentType: StudentType;
  goal: string | null;
  targetDate: string | null;
  organization: PlanOrganization;
  origin: PlanOrigin;
  weeklyHours: number | null;
  studyDays: WeekDay[] | null;
  level: PlanLevel | null;
  status: PlanStatus;
  strategy: string | null;
  subjects: StudySubjectDTO[];
}

export interface StudySessionDTO {
  id: string;
  planId: string | null;
  subjectId: string | null;
  topicId: string | null;
  date: string;
  durationSec: number;
  kind: SessionKind;
  questionsTotal: number | null;
  questionsCorrect: number | null;
  notes: string | null;
  status: SessionStatus;
}

export interface StudyReviewDTO {
  id: string;
  topicId: string;
  scheduledFor: string;
  intervalDays: number;
  stage: number;
  status: ReviewStatus;
}

/* ------------------------------------------------------------------ */
/*  WIZARD DE IA — input coletado e output gerado                     */
/* ------------------------------------------------------------------ */

/** Respostas coletadas pelo wizard, enviadas para `generateStudyPlan`. */
export interface StudyWizardInput {
  studentType: StudentType;
  /** Nome do objetivo: "ENEM 2026", "Concurso TJ-SP", etc. */
  goal: string;
  targetDate: string | null;
  organization: PlanOrganization;
  weeklyHours: number;
  studyDays: WeekDay[];
  level: PlanLevel;
  /** Matérias informadas manualmente (faculdade/livre) ou vazio (IA infere). */
  subjects?: string[];
  /** Edital colado (concurso) — a IA extrai disciplinas/tópicos. */
  editalText?: string;
  /** Matérias onde a pessoa tem dificuldade (recebem mais peso). */
  weakSubjects?: string[];
}

/** Estrutura que a IA devolve (JSON mode) — base para criar as entidades. */
export interface GeneratedStudyPlan {
  title: string;
  strategy: string;
  subjects: Array<{
    name: string;
    weight: number;
    difficulty: number;
    topics: string[];
  }>;
  /** Ordem das matérias no ciclo (nomes), quando organization = "cycle". */
  cycleOrder?: string[];
}
