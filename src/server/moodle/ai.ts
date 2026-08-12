/**
 * Entry point de produção da Etapa 2 (B2) — IA sobre documentos do Moodle. Liga as
 * dependências reais (Prisma, OpenAI, decryptToken, fetchMoodleFile, extractText,
 * gating) ao núcleo testável em `./ai-core`.
 *
 * As rotas (`/api/cron/moodle-ai`, `/api/estudos/subjects/[id]/reanalyze`) importam
 * DAQUI. Toda a lógica (prompt, parse, mapeamento, derivação de status, dedup,
 * orquestração) vive em `ai-core.ts` e é exercida pelos testes com fakes.
 */

import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { openai } from "@/lib/openai";
import { decryptToken } from "@/lib/crypto/moodle-token";
import { logAiUsage, calculateNanoCostCents, canUseMoodleDocAnalyze } from "@/lib/ai-usage";
import { reprogramPendingScheduleItemAlerts } from "@/server/estudos/reprogram-activity-alerts";
import { resolveSubjectCover } from "@/server/estudos/cover";
import { tokenAad } from "./sync-core";
import { fetchMoodleFile, AI_MAX_BYTES, AI_TIMEOUT_MS } from "./file-fetch";
import { extractText } from "./doc-text";
import {
  drainProcessable,
  drainSubject,
  planScheduleSync,
  reanalyzeSubject,
  type AiDb,
  type AiDeps,
  type ChatMessage,
  type DrainSummary,
  type ReanalyzeResult,
  type ProcessableMaterial,
} from "./ai-core";

export type { DrainSummary, ReanalyzeResult };

/** Materiais "presos" em processing há mais que isto são reivindicados pelo próximo drain. */
const STALE_PROCESSING_MS = 15 * 60 * 1000;
/** Modelo barato (1M ctx) — mesmo usado no bot/financeiro. */
const AI_MODEL = "gpt-4.1-nano";

const MATERIAL_SELECT = {
  id: true,
  studySubjectId: true,
  moodleCourseId: true,
  connectionId: true,
  kind: true,
  title: true,
  sectionName: true,
  fileUrl: true,
  fileName: true,
  mimeType: true,
  contentHash: true,
} as const;

function toProcessable(m: {
  id: string;
  studySubjectId: string;
  moodleCourseId: number;
  connectionId: string;
  kind: string;
  title: string;
  sectionName: string | null;
  fileUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  contentHash: string | null;
}): ProcessableMaterial {
  return m;
}

const realDb: AiDb = {
  async listProcessableMaterials(limit) {
    const stale = new Date(Date.now() - STALE_PROCESSING_MS);
    const rows = await prisma.courseMaterial.findMany({
      where: {
        OR: [{ aiStatus: "pending" }, { aiStatus: "processing", updatedAt: { lt: stale } }],
      },
      orderBy: [{ createdAt: "asc" }],
      take: limit,
      select: MATERIAL_SELECT,
    });
    return rows.map(toProcessable);
  },

  async listSubjectMaterials(subjectId) {
    const rows = await prisma.courseMaterial.findMany({
      where: { studySubjectId: subjectId },
      orderBy: [{ sectionPos: "asc" }, { position: "asc" }],
      select: MATERIAL_SELECT,
    });
    return rows.map(toProcessable);
  },

  async getSubjectConnection(subjectId) {
    const course = await prisma.moodleCourse.findUnique({
      where: { studySubjectId: subjectId },
      select: { connection: { select: { siteUrl: true, userId: true, encryptedToken: true } } },
    });
    if (!course?.connection) return null;
    return {
      siteUrl: course.connection.siteUrl,
      userId: course.connection.userId,
      encryptedToken: course.connection.encryptedToken,
    };
  },

  async claimMaterial(materialId, _now) {
    const stale = new Date(Date.now() - STALE_PROCESSING_MS);
    const res = await prisma.courseMaterial.updateMany({
      where: {
        id: materialId,
        OR: [{ aiStatus: "pending" }, { aiStatus: "processing", updatedAt: { lt: stale } }],
      },
      data: { aiStatus: "processing" }, // @updatedAt re-estampa a "lease"
    });
    return res.count > 0;
  },

  async setMaterialResult(materialId, result, now) {
    await prisma.courseMaterial.update({
      where: { id: materialId },
      data: {
        aiStatus: result.aiStatus,
        aiProcessedAt: now,
        aiDocType: result.aiDocType,
        aiSummary: result.aiSummary,
        contentHash: result.contentHash,
        // kind null = não rebaixa a classificação do B1.
        ...(result.kind ? { kind: result.kind } : {}),
      },
    });
  },

  async replaceScheduleItems(materialId, items) {
    // Sync por diff (planScheduleSync) em vez de DELETE+reinsert cego: preserva os ids
    // dos itens que continuam existindo — ActivityAlert/Event/Task do opt-in de
    // entregas da ementa apontam p/ eles e seriam cancelados/orfanados na reanálise.
    const existing = await prisma.courseScheduleItem.findMany({
      where: { sourceMaterialId: materialId },
      select: {
        id: true,
        type: true,
        title: true,
        date: true,
        endDate: true,
        description: true,
        confidence: true,
      },
    });
    const plan = planScheduleSync(existing, items);
    await prisma.$transaction(async (tx) => {
      if (plan.deleteIds.length > 0) {
        await tx.courseScheduleItem.deleteMany({ where: { id: { in: plan.deleteIds } } });
      }
      for (const u of plan.updates) {
        await tx.courseScheduleItem.update({ where: { id: u.id }, data: u.data });
      }
      if (plan.creates.length > 0) {
        await tx.courseScheduleItem.createMany({
          data: plan.creates.map((it) => ({
            studySubjectId: it.studySubjectId,
            moodleCourseId: it.moodleCourseId,
            type: it.type,
            title: it.title,
            date: new Date(it.date),
            endDate: it.endDate ? new Date(it.endDate) : null,
            description: it.description,
            source: it.source, // enum ScheduleItemSource
            sourceMaterialId: it.sourceMaterialId,
            confidence: it.confidence,
          })),
        });
      }
    });
    // Data movida → reprograma os alertas push pendentes (opt-in raro; no-op comum).
    for (const u of plan.updates) {
      if (u.dateChanged && u.data.date) {
        await reprogramPendingScheduleItemAlerts(u.id, u.data.date);
      }
    }
    return items.length;
  },

  async resetSubjectMaterials(subjectId) {
    const res = await prisma.courseMaterial.updateMany({
      where: { studySubjectId: subjectId },
      data: { aiStatus: "pending", aiProcessedAt: null, contentHash: null },
    });
    return res.count;
  },

  async listMaterialStatuses(subjectId) {
    return prisma.courseMaterial.findMany({
      where: { studySubjectId: subjectId },
      select: { aiStatus: true },
    });
  },

  async markSubjectAnalyzed(subjectId, status, now) {
    await prisma.moodleCourse.updateMany({
      where: { studySubjectId: subjectId },
      data: { contentSyncStatus: status, aiAnalyzedAt: now },
    });
  },
};

async function chat(messages: ChatMessage[]): Promise<{
  content: string;
  inputTokens: number;
  outputTokens: number;
}> {
  const response = await openai.chat.completions.create({
    model: AI_MODEL,
    temperature: 0.2,
    max_tokens: 1500,
    response_format: { type: "json_object" },
    messages,
  });
  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error("AI returned empty response");
  return {
    content,
    inputTokens: response.usage?.prompt_tokens ?? 0,
    outputTokens: response.usage?.completion_tokens ?? 0,
  };
}

const defaultDeps: AiDeps = {
  db: realDb,
  // Teto proprio (50MB), menor que o do proxy de download: aqui o arquivo é
  // parseado para extrair texto, e isso custa CPU/RAM por material.
  fetchFile: (siteUrl, token, fileUrl) =>
    fetchMoodleFile(siteUrl, token, fileUrl, { maxBytes: AI_MAX_BYTES, timeoutMs: AI_TIMEOUT_MS }),
  extract: (buffer, mimeType, fileName) => extractText(buffer, mimeType, fileName),
  chat,
  decrypt: decryptToken,
  tokenAad,
  hash: (text) => createHash("sha256").update(text, "utf8").digest("hex"),
  canAnalyze: async (userId, subjectId) => (await canUseMoodleDocAnalyze(userId, subjectId)).allowed,
  logUsage: ({ userId, subjectId, materialId, inputTokens, outputTokens }) =>
    logAiUsage({
      userId,
      type: "moodle_doc_analyze",
      inputTokens,
      outputTokens,
      costCentsOverride: calculateNanoCostCents(inputTokens, outputTokens),
      metadata: { subjectId, materialId },
    }),
  onSubjectAnalyzed: async (subjectId, theme) => {
    await resolveSubjectCover(subjectId, theme);
  },
  now: () => new Date(),
};

/** Cron: drena um lote de materiais pendentes (default 12 por run). */
export function runMoodleAiDrain(batchSize = 12): Promise<DrainSummary> {
  return drainProcessable(defaultDeps, batchSize);
}

/** Processa (sincronamente) todos os materiais de UMA disciplina — pós-reanalyze. */
export function drainMoodleSubject(subjectId: string): Promise<DrainSummary> {
  return drainSubject(subjectId, defaultDeps);
}

/** Reseta os materiais da disciplina p/ pending e devolve o status/contagem. */
export function reanalyzeMoodleSubject(subjectId: string): Promise<ReanalyzeResult> {
  return reanalyzeSubject(subjectId, defaultDeps);
}
