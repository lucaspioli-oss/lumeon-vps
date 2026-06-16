/**
 * Lógica pura da importação de um curso Moodle como StudySubject. `@/`-free →
 * testável. O route handler faz auth/ownership/I/O e delega as DECISÕES e a
 * MONTAGEM do nested create para cá.
 */

import { createHash } from "node:crypto";
import { mapSectionsToTopics } from "./sync-core";

// Mesma paleta de plan/generate (src/app/api/estudos/plan/generate/route.ts).
const SUBJECT_COLORS = [
  "#8B5CF6",
  "#00E5FF",
  "#FF2E9F",
  "#34D399",
  "#FBBF24",
  "#F87171",
  "#60A5FA",
  "#A78BFA",
];

/** Cor determinística a partir do shortName (hash → índice da paleta). */
export function pickColor(seed: string): string {
  const hash = createHash("md5").update(seed).digest();
  return SUBJECT_COLORS[hash[0] % SUBJECT_COLORS.length];
}

export type ImportDecision =
  | { ok: true }
  | { ok: false; status: number; error: string; studySubjectId?: string };

/**
 * Decide se o import pode prosseguir, dado o estado já lido do banco.
 *  - plano inexistente → 404 (não vaza)
 *  - plano de outro user → 403 (guard explícito de privilege escalation — não 404)
 *  - curso já importado → 409 com o studySubjectId existente (não 200 silencioso)
 */
export function decideImport(args: {
  planOwnerId: string | null;
  sessionUserId: string;
  existingStudySubjectId: string | null;
}): ImportDecision {
  if (args.planOwnerId === null) {
    return { ok: false, status: 404, error: "Plano não encontrado" };
  }
  if (args.planOwnerId !== args.sessionUserId) {
    return { ok: false, status: 403, error: "Este plano não pertence a você" };
  }
  if (args.existingStudySubjectId) {
    return {
      ok: false,
      status: 409,
      error: "Curso já importado",
      studySubjectId: args.existingStudySubjectId,
    };
  }
  return { ok: true };
}

export interface SubjectBaseData {
  name: string;
  color: string;
  position: number;
}

/**
 * Monta o subject base (SEM StudyTopic Moodle) — usado pela importação B1, onde o
 * conteúdo passa a viver em CourseMaterial/CourseActivity (estruturação por modname)
 * e não mais em tópicos-checklist. Mesma derivação de nome/cor de `buildSubjectData`.
 */
export function buildSubjectBase(
  course: { fullName: string; shortName: string },
  position: number,
): SubjectBaseData {
  const seed = course.shortName || course.fullName || "moodle";
  return {
    name: course.fullName || course.shortName || "Disciplina",
    color: pickColor(seed),
    position,
  };
}

export interface SubjectCreateData {
  name: string;
  color: string;
  position: number;
  topics: { create: Array<{ name: string; position: number; moodleModuleId: string }> };
}

/**
 * @deprecated B1: substituída por `buildSubjectBase` + mappers de `content-core.ts`.
 * Mantida (com seu teste) até a remoção do topic-sync no B1.2. Não é mais chamada
 * pela rota de import.
 *
 * Monta o nested create de StudySubject + StudyTopics espelhando plan/generate:
 * `position` no fim do plano, tópicos com `position` incremental e `moodleModuleId`
 * preenchido seguindo a ordem do Moodle.
 */
export function buildSubjectData(
  course: { fullName: string; shortName: string },
  sections: unknown,
  position: number,
): SubjectCreateData {
  const topics = mapSectionsToTopics(sections);
  const seed = course.shortName || course.fullName || "moodle";
  return {
    name: course.fullName || course.shortName || "Disciplina",
    color: pickColor(seed),
    position,
    topics: {
      create: topics.map((t) => ({
        name: t.name,
        position: t.position,
        moodleModuleId: t.moodleModuleId,
      })),
    },
  };
}
