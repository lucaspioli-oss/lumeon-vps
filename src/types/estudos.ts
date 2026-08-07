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
  /** Integração Moodle (B1): preenchidos quando a matéria veio de um curso Moodle. */
  moodleCourseId?: number | null;
  moodleConnectionId?: string | null;
  /**
   * URL absoluta da capa ilustrada, ou null enquanto não houver. O app trata null,
   * string vazia e qualquer valor que não comece com `http` como "sem capa" e desenha
   * o selo derivado do nome — não existe estado intermediário no cliente.
   */
  coverUrl?: string | null;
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
  /** Integração Moodle (opt-in): conexão de origem do plano de faculdade. Null em planos
   *  manuais. O app usa este campo (StudyPlanDTO.isMoodle) inclusive sem subjects ainda. */
  moodleConnectionId: string | null;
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

/* ------------------------------------------------------------------ */
/*  MOODLE "Conteúdo estruturado" (B1) — contrato v1 consumido pelo     */
/*  Flutter. GET /estudos/subjects/:subjectId/moodle-content.           */
/* ------------------------------------------------------------------ */

export type MoodleContentStatus = "structuring" | "analyzing" | "ready" | "partial" | "error";
export type MaterialKind = "syllabus" | "slide" | "reading" | "link" | "other";
export type MaterialAiStatus = "pending" | "done" | "skipped" | "error";
export type CourseActivityType = "assignment" | "quiz";
export type ScheduleItemType = "lecture" | "exam" | "deadline" | "holiday" | "other";
export type ScheduleItemSource = "syllabus_ai" | "moodle";
/** Origem do item na aba de entregas: assign/quiz real do Moodle ou entrega/prova da
 *  ementa (CourseScheduleItem qualificado — ver syllabus-activities-core.ts). */
export type CourseActivityOrigin = "moodle" | "syllabus";

export interface CourseMaterialDTO {
  id: string;
  studySubjectId: string;
  moodleCourseId: number;
  moodleModuleId: string;
  kind: MaterialKind;
  title: string;
  sectionName: string | null;
  sectionPos: number;
  position: number;
  fileUrl: string | null; // pluginfile bruto; o app baixa via proxy autenticado (B2)
  fileName: string | null;
  filePath: string | null;
  mimeType: string | null;
  fileSize: number | null;
  moodleUrl: string | null;
  aiSummary: string | null; // null até B2
  aiDocType: string | null; // null até B2
  aiStatus: MaterialAiStatus;
}

/**
 * Item da aba de entregas. Além das assign/quiz reais do Moodle, a lista FUNDE as
 * entregas/provas qualificadas da ementa (origin="syllabus"): nesses itens `id` é o id
 * do CourseScheduleItem (aceito pelo POST .../activities/schedule), `type` vem do
 * mapeamento deadline→assignment / exam→quiz, `dueDate` é a data do cronograma e os
 * campos exclusivos do Moodle recebem placeholders seguros (moodleModuleId =
 * "syllabus:{id}", moodleInstanceId = 0, moodleUrl/openDate/closeDate = null).
 * Contrato aditivo — clientes antigos ignoram `origin` e seguem funcionando.
 */
export interface CourseActivityDTO {
  id: string;
  studySubjectId: string;
  moodleCourseId: number;
  moodleModuleId: string;
  moodleInstanceId: number;
  type: CourseActivityType;
  title: string;
  description: string | null; // enunciado (intro) — null em B1 (enrich em B2)
  openDate: string | null; // ISO 8601
  dueDate: string | null;
  closeDate: string | null;
  moodleUrl: string | null;
  submissionStatus: string | null; // null na Fase 1
  /** Estado de agendamento opt-in (item 5), derivado dos registros materializados. */
  addedToAgenda: boolean; // existe Event materializado desta atividade
  addedToTasks: boolean; // existe Task materializada desta atividade
  alertOffsets: number[]; // minutos antes do prazo já agendados (60|300|1440|10080)
  origin: CourseActivityOrigin; // "moodle" (assign/quiz real) | "syllabus" (ementa)
}

export interface CourseScheduleItemDTO {
  id: string;
  studySubjectId: string;
  moodleCourseId: number;
  type: ScheduleItemType;
  title: string;
  date: string; // ISO 8601
  endDate: string | null;
  description: string | null;
  source: ScheduleItemSource;
  sourceMaterialId: string | null;
  confidence: number | null;
}

/** Envelope retornado pelo endpoint. `schedule` fica vazio até a Etapa 2 (IA, B2). */
export interface MoodleSubjectContentDTO {
  status: MoodleContentStatus;
  materials: CourseMaterialDTO[];
  activities: CourseActivityDTO[];
  schedule: CourseScheduleItemDTO[];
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
