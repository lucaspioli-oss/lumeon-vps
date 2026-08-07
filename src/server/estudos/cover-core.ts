/**
 * Núcleo PURO das capas ilustradas de disciplina. `@/`-free → testável via
 * `node:test`+`tsx` com imports relativos, igual a `moodle/ai-core.ts`.
 *
 * O que vive aqui (lógica determinística, sem rede/Prisma):
 *   - normalização canônica do nome da disciplina (canonicalizeSubjectName/slugify)
 *   - sanitização do texto de terceiro antes de virar prompt (sanitizeTopic/sanitizeObjects)
 *   - template fixo do prompt de imagem (buildCoverPrompt)
 *   - similaridade de cosseno e escolha do candidato (cosineSimilarity/pickSimilarCover)
 *   - orquestração dos 4 degraus (resolveCover) com todo I/O injetado via {@link CoverDeps}
 *
 * O wrapper real (`cover.ts`) liga Prisma/OpenAI/sharp/fs.
 */

// ── Tipos do contrato ────────────────────────────────────────────────────────────

export type CoverStatus = "pending" | "ready" | "failed" | "skipped";

/** Como a capa foi resolvida — alimenta o log de calibração e o relatório do backfill. */
export type CoverResolution =
  | "alias_hit" // degrau 1 — custo 0
  | "slug_hit" // degrau 2 — custo 0
  | "similarity_hit" // degrau 3 — custo do embedding
  | "generated" // degrau 4 — custo da imagem
  | "already_linked" // idempotência: já tinha capa
  | "quota_exceeded" // teto do §5.6 → skipped
  | "failed"; // erro do modelo/armazenamento → failed

export interface CoverOutcome {
  subjectId: string;
  resolution: CoverResolution;
  coverId: string | null;
  status: CoverStatus;
  /** Preenchido no degrau 3 e nos logs de calibração do limiar. */
  similarity?: number;
  reason?: string;
}

export interface CoverRow {
  id: string;
  topicSlug: string;
  label: string;
}

export interface CoverWithEmbedding {
  id: string;
  label: string;
  embedding: number[];
}

/** Tema da disciplina — vem da Etapa 2 (IA leu o plano de ensino) ou da normalização. */
export interface SubjectTheme {
  /** Rótulo canônico curto, já sanitizado. Ex.: "calculo diferencial e integral". */
  topic: string;
  /** Até 3 objetos concretos e desenháveis. Pode ser [] (o template aguenta). */
  objects: string[];
}

export interface SubjectForCover {
  id: string;
  name: string;
  coverId: string | null;
  /** Dono da matéria (plan.userId) — usado no gate por conta e no log de custo. */
  userId: string;
}

// ── Normalização canônica (pura) ─────────────────────────────────────────────────

/**
 * Numeral romano VÁLIDO (não "qualquer palavra feita de IVXLCDM"): a versão ingênua
 * classificaria "civil" como algarismo e transformaria "Direito Civil" em "direito",
 * colidindo com qualquer outra disciplina de Direito.
 */
const ROMAN_RE = /^(?=[ivxlcdm])m*(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/;

/** Remove diacríticos preservando as letras ("Cálculo" → "calculo"). */
function stripAccents(s: string): string {
  // \p{M} = combining marks, o que a decomposição NFD separa das letras.
  return s.normalize("NFD").replace(/\p{M}/gu, "");
}

/**
 * Nome cru da disciplina → rótulo canônico, com a MESMA regra que o app usa em
 * `lib/features/estudos/domain/subject_visual.dart`: minúsculo, sem acento, fora
 * parênteses/colchetes, fora todo token que contenha dígito (`0303200-2022`,
 * `MAT0111`, `PNV3426`) e fora numeral romano no fim (`I`, `VI`).
 *
 * "0303200-2022 Cálculo Diferencial e Integral I" → "calculo diferencial e integral"
 */
export function canonicalizeSubjectName(raw: string): string {
  if (typeof raw !== "string") return "";
  let s = stripAccents(raw.toLowerCase());

  // Fora o que está entre parênteses/colchetes: costuma ser ano, turma ou campus.
  s = s.replace(/\([^)]*\)/g, " ").replace(/\[[^\]]*\]/g, " ");

  // Separadores viram espaço. Mantém letras e espaço; o resto é ruído de código de turma.
  s = s.replace(/[^a-z0-9\s]/g, " ");

  let tokens = s.split(/\s+/).filter(Boolean);
  // Fora todo token que contenha dígito (código de disciplina, ano, turma).
  tokens = tokens.filter((t) => !/\d/.test(t));

  // Fora numerais romanos no fim — mas nunca esvaziando o rótulo ("Cálculo I" → "calculo",
  // e um nome que seja SÓ um romano se mantém como está).
  while (tokens.length > 1 && ROMAN_RE.test(tokens[tokens.length - 1])) {
    tokens.pop();
  }

  return tokens.join(" ").trim();
}

/** Rótulo canônico → slug estável usado como chave do banco global de capas. */
export function slugify(raw: string): string {
  const canon = canonicalizeSubjectName(raw);
  return canon.replace(/\s+/g, "-").slice(0, 120);
}

// ── Sanitização do texto de terceiro (pura) ──────────────────────────────────────

/**
 * Marcadores de prompt injection. O nome do curso vem do Moodle da INSTITUIÇÃO e
 * passa por um LLM antes de chegar aqui — é entrada hostil por definição. Na dúvida
 * o valor inteiro é descartado (o template funciona sem ele), em vez de "limpo":
 * remendar texto adversarial é como sanitizar SQL na mão.
 */
const INJECTION_RE =
  /\b(ignore|ignora|ignorar|disregard|instead|system|prompt|instruction|instructions|instru[cç][aã]o|instru[cç][oõ]es|override|forget|esque[cç]a|desconsidere|act as|voc[eê] [eé] agora|you are now|jailbreak)\b/i;

const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|br|io|ai|edu)\b)/i;

/**
 * Sanitiza um fragmento que vai ser concatenado ao prompt de imagem: só letras
 * (com acento), espaço, hífen e vírgula; sem quebra de linha; comprimento limitado.
 * Devolve "" quando o valor é suspeito — o chamador então usa o fallback determinístico.
 */
export function sanitizeForPrompt(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  const flat = raw.replace(/[\r\n\t]+/g, " ").trim();
  if (!flat) return "";
  if (INJECTION_RE.test(flat)) return "";
  if (URL_RE.test(flat)) return "";

  const cleaned = flat
    .replace(/[^\p{L}\s,-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  return cleaned.slice(0, maxLen).trim();
}

/** Tema (rótulo canônico) sanitizado — ≤ 80 chars, conforme §5.5. */
export function sanitizeTopic(raw: unknown): string {
  return sanitizeForPrompt(raw, 80);
}

/**
 * Objetos desenháveis: no máximo 3, cada um ≤ 60 chars, vazios descartados. O teto de 3
 * é de legibilidade, não de custo — a 44px uma composição com 4 objetos vira mancha.
 */
export function sanitizeObjects(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const clean = sanitizeForPrompt(item, 60);
    if (clean) out.push(clean);
    if (out.length === 3) break;
  }
  return out;
}

/**
 * Deriva o tema a partir do que a Etapa 2 extraiu, caindo para a normalização
 * determinística do nome quando a IA não rodou, falhou ou devolveu algo suspeito.
 * NUNCA usa o `fullName` cru do Moodle no prompt — só o rótulo canônico.
 */
export function resolveTheme(subjectName: string, aiTopic?: unknown, aiObjects?: unknown): SubjectTheme {
  const fromAi = sanitizeTopic(aiTopic);
  // O tema da IA ainda passa pela canonicalização: ele às vezes devolve "Cálculo I".
  const canonAi = fromAi ? canonicalizeSubjectName(fromAi) : "";
  const topic = canonAi || canonicalizeSubjectName(subjectName);
  return { topic, objects: sanitizeObjects(aiObjects) };
}

// ── Prompt de imagem (puro) ──────────────────────────────────────────────────────

/**
 * Template FIXO, igual para toda disciplina. Estilo único é o que faz a lista parecer
 * um produto em vez de um mural aleatório — o modelo não escolhe estilo por matéria.
 * Sem texto na arte: modelo de imagem erra letra, e o nome já é texto do app.
 */
export function buildCoverPrompt(theme: SubjectTheme): string {
  const objects = theme.objects.length > 0 ? theme.objects.join(", ") : "objetos simbólicos da área de estudo";
  return [
    `Ilustração vetorial flat de ${theme.topic}, mostrando ${objects}.`,
    "Composição centrada, objeto único e legível em miniatura de 44 pixels.",
    "Paleta escura: fundo grafite (#0F172A a #1E293B), 2 ou 3 cores de destaque saturadas.",
    "Sem nenhum texto, letra, número, fórmula escrita, logotipo, marca d'água ou assinatura.",
    "Sem pessoas, sem rostos. Sem moldura, sem borda. Fundo chapado, sem gradiente complexo.",
  ].join("\n");
}

// ── Similaridade (pura) ──────────────────────────────────────────────────────────

/**
 * Limiar CONSERVADOR de propósito: reuso errado é pior que gerar de novo — uma matéria
 * de Direito com ilustração de engenharia é um bug visível na tela do aluno, enquanto
 * gerar à toa custa menos de um centavo. Calibrar com o log de `similarity_hit` depois
 * de algumas centenas de disciplinas reais, não por achismo.
 */
export const SIMILARITY_THRESHOLD = 0.88;

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export interface SimilarityMatch {
  cover: CoverWithEmbedding;
  similarity: number;
}

/** Melhor candidato acima do limiar, ou o melhor abaixo dele (para o log de calibração). */
export function pickSimilarCover(
  target: number[],
  candidates: CoverWithEmbedding[],
  threshold = SIMILARITY_THRESHOLD,
): { hit: SimilarityMatch | null; best: SimilarityMatch | null } {
  let best: SimilarityMatch | null = null;
  for (const cover of candidates) {
    const similarity = cosineSimilarity(target, cover.embedding);
    if (!best || similarity > best.similarity) best = { cover, similarity };
  }
  return { hit: best && best.similarity >= threshold ? best : null, best };
}

// ── I/O injetado ─────────────────────────────────────────────────────────────────

export interface StoredImage {
  storageKey: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
}

export interface CoverDb {
  /** Matéria + dono, ou null se sumiu. */
  getSubject(subjectId: string): Promise<SubjectForCover | null>;
  /** Degrau 1 — variação de nome já resolvida antes. */
  findAliasBySlug(slug: string): Promise<{ coverId: string } | null>;
  /** Degrau 2 — capa canônica exata. */
  findCoverBySlug(slug: string): Promise<CoverRow | null>;
  /** Degrau 3 — universo de comparação (o banco é pequeno: centenas, não milhões). */
  listCoversWithEmbedding(): Promise<CoverWithEmbedding[]>;
  createAlias(slug: string, coverId: string): Promise<void>;
  createCover(data: {
    topicSlug: string;
    label: string;
    prompt: string;
    model: string;
    embedding: number[] | null;
    image: StoredImage;
  }): Promise<{ id: string }>;
  /** Liga a capa à matéria e marca `coverStatus`. */
  linkSubject(subjectId: string, coverId: string | null, status: CoverStatus): Promise<void>;
  /** usageCount++ e lastUsedAt — dizem quais capas valem regerar melhor depois. */
  touchCover(coverId: string, now: Date): Promise<void>;
  /**
   * Serializa a seção cara por slug. Dois alunos importando "Cálculo I" ao mesmo tempo
   * gerariam duas imagens e furariam o @unique de topicSlug.
   */
  withSlugLock<T>(slug: string, fn: () => Promise<T>): Promise<T>;
}

export interface QuotaVerdict {
  allowed: boolean;
  reason?: string;
}

export interface CoverDeps {
  db: CoverDb;
  embed: (text: string) => Promise<number[]>;
  generateImage: (prompt: string) => Promise<{ base64: string; model: string }>;
  storeImage: (base64: string) => Promise<StoredImage>;
  /** Tetos do §5.6: por conta (mensal) e global (diário, disjuntor anti-loop). */
  canGenerate: (userId: string) => Promise<QuotaVerdict>;
  logUsage: (args: { userId: string; subjectId: string; model: string; costCents: number }) => Promise<void>;
  /** Custo em centavos de USD de UMA imagem no modelo/qualidade configurados. */
  imageCostCents: number;
  now: () => Date;
  log: (event: string, data: Record<string, unknown>) => void;
}

// ── Orquestração dos 4 degraus ───────────────────────────────────────────────────

/**
 * Resolve a capa de UMA disciplina. Idempotente: sai na hora se já houver `coverId`.
 *
 *   1. alias por slug            → liga e sai.            custo 0
 *   2. cover por topicSlug       → cria alias, liga, sai. custo 0
 *   3. embedding + cosseno       → reusa acima do limiar. custo ~US$0,0000002
 *   4. gera imagem nova          → cria SubjectCover.     custo do §5.6
 *
 * Nunca lança: a capa é cosmética e não pode derrubar a análise dos materiais, que é a
 * feature de verdade. Falha vira `coverStatus="failed"` e o app cai no selo local.
 */
export async function resolveCover(
  subjectId: string,
  deps: CoverDeps,
  theme?: { topic?: unknown; objects?: unknown },
): Promise<CoverOutcome> {
  try {
    const subject = await deps.db.getSubject(subjectId);
    if (!subject) {
      return { subjectId, resolution: "failed", coverId: null, status: "failed", reason: "subject_not_found" };
    }
    if (subject.coverId) {
      return { subjectId, resolution: "already_linked", coverId: subject.coverId, status: "ready" };
    }

    const resolved = resolveTheme(subject.name, theme?.topic, theme?.objects);
    const slug = slugify(resolved.topic);
    if (!slug) {
      // Nome só com código/número ("2024-1"): não há tema para ilustrar.
      await deps.db.linkSubject(subjectId, null, "skipped");
      return { subjectId, resolution: "quota_exceeded", coverId: null, status: "skipped", reason: "empty_slug" };
    }

    // Degrau 1 — alias. Fora do lock: é um SELECT por chave única e é o caminho quente.
    const alias = await deps.db.findAliasBySlug(slug);
    if (alias) {
      await deps.db.linkSubject(subjectId, alias.coverId, "ready");
      await deps.db.touchCover(alias.coverId, deps.now());
      return { subjectId, resolution: "alias_hit", coverId: alias.coverId, status: "ready" };
    }

    // Degrau 2 — capa canônica exata.
    const exact = await deps.db.findCoverBySlug(slug);
    if (exact) {
      await deps.db.createAlias(slug, exact.id);
      await deps.db.linkSubject(subjectId, exact.id, "ready");
      await deps.db.touchCover(exact.id, deps.now());
      return { subjectId, resolution: "slug_hit", coverId: exact.id, status: "ready" };
    }

    // Degraus 3 e 4 sob lock por slug: a partir daqui pode nascer SubjectCover.
    return await deps.db.withSlugLock(slug, async () => {
      // Refaz o degrau 2 dentro do lock — outro processo pode ter acabado de criar.
      const afterLock = await deps.db.findCoverBySlug(slug);
      if (afterLock) {
        await deps.db.createAlias(slug, afterLock.id);
        await deps.db.linkSubject(subjectId, afterLock.id, "ready");
        await deps.db.touchCover(afterLock.id, deps.now());
        return { subjectId, resolution: "slug_hit" as const, coverId: afterLock.id, status: "ready" as const };
      }

      // Degrau 3 — tema semelhante.
      //
      // O embedding é calculado SEMPRE, mesmo sem candidato com quem comparar: ele
      // também é o que a capa nova leva para o banco. Condicioná-lo a
      // `candidates.length > 0` faz a primeira capa nascer sem vetor, o que mantém a
      // lista de candidatos vazia para a segunda, e assim por diante — o degrau 3
      // nunca dispararia. Custa ~US$0,0000002; a economia não valeria o risco.
      let embedding: number[] | null = null;
      try {
        embedding = await deps.embed(resolved.topic);
        const candidates = await deps.db.listCoversWithEmbedding();
        if (candidates.length > 0) {
          const { hit, best } = pickSimilarCover(embedding, candidates);
          // Loga SEMPRE a passagem pelo degrau 3 — é o dado que calibra o limiar depois.
          deps.log("subject_cover.similarity", {
            slug,
            labelNovo: resolved.topic,
            labelAchado: best?.cover.label ?? null,
            similaridade: best ? Number(best.similarity.toFixed(4)) : null,
            limiar: SIMILARITY_THRESHOLD,
            decisao: hit ? "reuse" : "generate",
          });
          if (hit) {
            await deps.db.createAlias(slug, hit.cover.id);
            await deps.db.linkSubject(subjectId, hit.cover.id, "ready");
            await deps.db.touchCover(hit.cover.id, deps.now());
            return {
              subjectId,
              resolution: "similarity_hit" as const,
              coverId: hit.cover.id,
              status: "ready" as const,
              similarity: hit.similarity,
            };
          }
        }
      } catch (err) {
        // Embedding é otimização de custo: se cair, seguimos para a geração.
        deps.log("subject_cover.embed_failed", { slug, error: err instanceof Error ? err.message : String(err) });
      }

      // Degrau 4 — gerar. Só aqui o teto morde.
      const quota = await deps.canGenerate(subject.userId);
      if (!quota.allowed) {
        // Sem erro para o usuário: o app já mostra o selo derivado do nome.
        await deps.db.linkSubject(subjectId, null, "skipped");
        deps.log("subject_cover.quota", { slug, userId: subject.userId, reason: quota.reason });
        return {
          subjectId,
          resolution: "quota_exceeded" as const,
          coverId: null,
          status: "skipped" as const,
          reason: quota.reason,
        };
      }

      const prompt = buildCoverPrompt(resolved);
      const image = await deps.generateImage(prompt);
      const stored = await deps.storeImage(image.base64);
      const cover = await deps.db.createCover({
        topicSlug: slug,
        label: resolved.topic,
        prompt,
        model: image.model,
        embedding,
        image: stored,
      });
      await deps.db.createAlias(slug, cover.id);
      await deps.db.linkSubject(subjectId, cover.id, "ready");
      await deps.logUsage({
        userId: subject.userId,
        subjectId,
        model: image.model,
        costCents: deps.imageCostCents,
      });
      deps.log("subject_cover.generated", { slug, coverId: cover.id, bytes: stored.bytes, model: image.model });
      return { subjectId, resolution: "generated" as const, coverId: cover.id, status: "ready" as const };
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    deps.log("subject_cover.failed", { subjectId, error: reason });
    try {
      await deps.db.linkSubject(subjectId, null, "failed");
    } catch {
      /* noop — marcar o status não pode ser o que derruba o drain */
    }
    return { subjectId, resolution: "failed", coverId: null, status: "failed", reason };
  }
}
