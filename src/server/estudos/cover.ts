/**
 * Entry point de produção das capas de disciplina. Liga as dependências reais (Prisma,
 * OpenAI, sharp, filesystem) ao núcleo testável em `./cover-core`.
 *
 * Quem importa daqui: o drain da Etapa 2 (`moodle/ai.ts`), a rota de import, o cron
 * `/api/cron/subject-covers` e o script de backfill. Toda a lógica (normalização,
 * sanitização, degraus, limiar) vive no core e é exercida pelos testes com fakes.
 */

import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
// `Prisma` entra como valor (Prisma.DbNull) e como tipo (Prisma.TransactionClient).
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { openai } from "@/lib/openai";
import { canGenerateSubjectCover, logAiUsage, SUBJECT_COVER_COST_CENTS } from "@/lib/ai-usage";
import {
  resolveCover,
  type CoverDb,
  type CoverDeps,
  type CoverOutcome,
  type CoverWithEmbedding,
  type StoredImage,
} from "./cover-core";

export type { CoverOutcome };

/** Modelo de imagem: low quality basta — a capa é exibida como thumb de 44px. */
const IMAGE_MODEL = "gpt-image-2";
const IMAGE_QUALITY = "low";
/** Gerado em 1024² e reduzido para 512² em WebP: ~10× menor, indistinguível no destino. */
const STORED_SIZE = 512;
const EMBED_MODEL = "text-embedding-3-small";

/**
 * FORA do diretório de deploy de propósito: dentro de `lumeon-a/` ou `lumeon-b/` a
 * imagem sumiria no próximo blue/green.
 */
const MEDIA_ROOT = process.env.COVERS_MEDIA_DIR || "/home/ubuntu/lumeon-media";
const PUBLIC_BASE = (process.env.NEXTAUTH_URL || "https://lumeonapp.com").replace(/\/$/, "");

/** Timeout da transação que segura o advisory lock — a geração leva 10–25s. */
const LOCK_TX_TIMEOUT_MS = 120_000;
const LOCK_TX_MAX_WAIT_MS = 15_000;

/**
 * O lock do §5.3 precisa que TODAS as leituras/escritas do degrau 4 rodem no mesmo
 * client transacional — senão o `pg_advisory_xact_lock` protege uma conexão e o insert
 * acontece em outra. O ALS carrega o `tx` pelo callback sem sujar a assinatura do core.
 */
type TxClient = Prisma.TransactionClient;
const txStore = new AsyncLocalStorage<TxClient>();
const db = (): TxClient | typeof prisma => txStore.getStore() ?? prisma;

// ── Armazenamento ────────────────────────────────────────────────────────────────

/**
 * base64 do modelo → WebP 512² em disco, com o nome derivado do HASH DO CONTEÚDO.
 * URL imutável: o serving pode mandar `immutable, max-age=1y` sem medo de stale.
 */
async function storeImage(base64: string): Promise<StoredImage> {
  // Import dinâmico: sharp é nativo e pesado, e só o degrau 4 precisa dele.
  const sharp = (await import("sharp")).default;

  const raw = Buffer.from(base64, "base64");
  const webp = await sharp(raw)
    .resize(STORED_SIZE, STORED_SIZE, { fit: "cover" })
    .webp({ quality: 82 })
    .toBuffer();

  const hash = createHash("sha256").update(webp).digest("hex").slice(0, 12);
  const shard = hash.slice(0, 2);
  const storageKey = `covers/${shard}/${hash}.webp`;
  const absDir = path.join(MEDIA_ROOT, "covers", shard);

  await mkdir(absDir, { recursive: true });
  await writeFile(path.join(absDir, `${hash}.webp`), webp);

  return {
    storageKey,
    url: `${PUBLIC_BASE}/media/${storageKey}`,
    width: STORED_SIZE,
    height: STORED_SIZE,
    bytes: webp.length,
  };
}

// ── Banco ────────────────────────────────────────────────────────────────────────

const realDb: CoverDb = {
  async getSubject(subjectId) {
    const row = await db().studySubject.findUnique({
      where: { id: subjectId },
      select: { id: true, name: true, coverId: true, plan: { select: { userId: true } } },
    });
    if (!row) return null;
    return { id: row.id, name: row.name, coverId: row.coverId, userId: row.plan.userId };
  },

  async findAliasBySlug(slug) {
    const row = await db().subjectCoverAlias.findUnique({ where: { slug }, select: { coverId: true } });
    return row ? { coverId: row.coverId } : null;
  },

  async findCoverBySlug(slug) {
    return db().subjectCover.findUnique({
      where: { topicSlug: slug },
      select: { id: true, topicSlug: true, label: true },
    });
  },

  async listCoversWithEmbedding() {
    // Esta VPS não tem pgvector, então o cosseno roda em JS. O banco é pequeno por
    // natureza (o vocabulário de disciplinas é finito) — centenas de linhas, não milhões.
    const rows = await db().subjectCover.findMany({
      where: { embedding: { not: Prisma.DbNull } },
      select: { id: true, label: true, embedding: true },
    });
    const out: CoverWithEmbedding[] = [];
    for (const r of rows) {
      const vec = r.embedding;
      if (Array.isArray(vec) && vec.every((n) => typeof n === "number")) {
        out.push({ id: r.id, label: r.label, embedding: vec as number[] });
      }
    }
    return out;
  },

  async createAlias(slug, coverId) {
    // Corrida benigna: outro processo pode ter gravado o mesmo alias — o vínculo já
    // está certo, então ignorar é o comportamento correto.
    await db()
      .subjectCoverAlias.create({ data: { slug, coverId } })
      .catch(() => undefined);
  },

  async createCover(data) {
    const row = await db().subjectCover.create({
      data: {
        topicSlug: data.topicSlug,
        label: data.label,
        prompt: data.prompt,
        model: data.model,
        storageKey: data.image.storageKey,
        url: data.image.url,
        width: data.image.width,
        height: data.image.height,
        bytes: data.image.bytes,
        embedding: data.embedding ?? Prisma.DbNull,
        usageCount: 0,
      },
      select: { id: true },
    });
    return row;
  },

  async linkSubject(subjectId, coverId, status) {
    await db().studySubject.update({
      where: { id: subjectId },
      data: { coverId, coverStatus: status },
    });
  },

  async touchCover(coverId, now) {
    await db().subjectCover.update({
      where: { id: coverId },
      data: { usageCount: { increment: 1 }, lastUsedAt: now },
    });
  },

  async withSlugLock(slug, fn) {
    return prisma.$transaction(
      async (tx) => {
        // hashtext dá o bigint que o advisory lock exige; o lock cai sozinho no commit.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${slug}))`;
        return txStore.run(tx, fn);
      },
      { timeout: LOCK_TX_TIMEOUT_MS, maxWait: LOCK_TX_MAX_WAIT_MS },
    );
  },
};

// ── OpenAI ───────────────────────────────────────────────────────────────────────

async function embed(text: string): Promise<number[]> {
  const res = await openai.embeddings.create({ model: EMBED_MODEL, input: text });
  const vec = res.data[0]?.embedding;
  if (!Array.isArray(vec)) throw new Error("embedding vazio");
  return vec as number[];
}

async function generateImage(prompt: string): Promise<{ base64: string; model: string }> {
  const res = await openai.images.generate({
    model: IMAGE_MODEL,
    prompt,
    size: "1024x1024",
    quality: IMAGE_QUALITY,
    n: 1,
  });
  const b64 = res.data?.[0]?.b64_json;
  if (!b64) throw new Error("modelo não devolveu imagem (recusa de moderação?)");
  return { base64: b64, model: IMAGE_MODEL };
}

// ── Deps de produção ─────────────────────────────────────────────────────────────

const defaultDeps: CoverDeps = {
  db: realDb,
  embed,
  generateImage,
  storeImage,
  canGenerate: async (userId) => {
    const v = await canGenerateSubjectCover(userId);
    return { allowed: v.allowed, reason: v.reason };
  },
  logUsage: ({ userId, subjectId, model, costCents }) =>
    logAiUsage({
      userId,
      type: "subject_cover_generate",
      inputTokens: 0,
      outputTokens: 0,
      costCentsOverride: costCents,
      metadata: { subjectId, model },
    }),
  imageCostCents: SUBJECT_COVER_COST_CENTS,
  now: () => new Date(),
  log: (event, data) => console.log(`[SubjectCover] ${event}`, JSON.stringify(data)),
};

/**
 * Resolve a capa de UMA disciplina. Idempotente e nunca lança — a capa é cosmética e
 * não pode derrubar a análise dos materiais. Chame fora do caminho síncrono do request:
 * a geração leva 10–25s.
 */
export function resolveSubjectCover(
  subjectId: string,
  theme?: { topic?: unknown; objects?: unknown },
): Promise<CoverOutcome> {
  return resolveCover(subjectId, defaultDeps, theme);
}

/**
 * Preenche o embedding das capas que ficaram sem ele — acontece quando o embed falha
 * no meio da criação (o degrau 4 segue mesmo assim: ter a capa importa mais que ter o
 * vetor). Capa sem vetor é invisível para o degrau 3, então ela nunca seria reusada
 * por tema semelhante. Barato (~US$0,0000002 cada) e idempotente.
 */
export async function backfillCoverEmbeddings(limit = 50): Promise<number> {
  const semVetor = await prisma.subjectCover.findMany({
    where: { embedding: { equals: Prisma.DbNull } },
    take: limit,
    select: { id: true, label: true },
  });

  let feitos = 0;
  for (const c of semVetor) {
    try {
      const vec = await embed(c.label);
      await prisma.subjectCover.update({ where: { id: c.id }, data: { embedding: vec } });
      feitos++;
    } catch (err) {
      console.error(`[SubjectCover] embedding backfill falhou p/ ${c.label}:`, err);
    }
  }
  return feitos;
}

export interface CoverDrainSummary {
  processed: number;
  reused: number;
  generated: number;
  skipped: number;
  failed: number;
  /** Capas que ganharam embedding nesta passada (voltam a ser candidatas ao degrau 3). */
  embeddingsBackfilled: number;
}

/**
 * Resolve as capas ainda pendentes (matérias sem `coverId` cujo status não é terminal).
 * Em SÉRIE de propósito: a geração é cara e o teto global é pequeno — paralelizar só
 * faria várias correrem para o mesmo limite.
 */
export async function drainPendingCovers(limit = 10): Promise<CoverDrainSummary> {
  // Antes de gerar qualquer imagem nova: garante que as capas existentes têm vetor.
  // Sem isto, uma capa sem embedding nunca voltaria a ser candidata ao degrau 3 e
  // pagaríamos por uma imagem que já existe.
  const embeddingsBackfilled = await backfillCoverEmbeddings();

  // `skipped` e `failed` voltam à fila: quase sempre são teto batido ou timeout, e o
  // retry é barato (os degraus 1-3 não custam nada e o teto global segura o resto).
  const pending = await prisma.studySubject.findMany({
    // OR explícito em vez de `not: "ready"`: em SQL, `coverStatus <> 'ready'` descarta
    // as linhas com NULL — que são justamente as nunca tentadas.
    where: {
      coverId: null,
      OR: [{ coverStatus: null }, { coverStatus: { in: ["pending", "skipped", "failed"] } }],
    },
    // Nunca-tentadas primeiro (NULL antes de qualquer status), depois as mais antigas.
    orderBy: [{ coverStatus: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    take: limit,
    select: { id: true },
  });

  const summary: CoverDrainSummary = {
    processed: 0,
    reused: 0,
    generated: 0,
    skipped: 0,
    failed: 0,
    embeddingsBackfilled,
  };
  for (const s of pending) {
    const out = await resolveSubjectCover(s.id);
    summary.processed++;
    if (out.resolution === "generated") summary.generated++;
    else if (out.status === "ready") summary.reused++;
    else if (out.status === "skipped") summary.skipped++;
    else summary.failed++;

    // Teto global batido: as próximas todas dariam skipped e queimariam o status
    // delas à toa. Melhor parar e deixar o cron de amanhã continuar.
    if (out.reason === "global_daily_cap") break;
  }
  return summary;
}
