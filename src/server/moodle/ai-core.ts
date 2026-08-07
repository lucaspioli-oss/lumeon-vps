/**
 * Núcleo PURO da Etapa 2 (B2) — IA sobre documentos do Moodle. `@/`-free → testável
 * via `node:test`+`tsx` com imports relativos, igual a `sync-core.ts`/`content-core.ts`.
 *
 * O que vive aqui (lógica determinística, sem rede/Prisma):
 *   - construção do prompt da IA (buildAnalysisMessages)
 *   - parsing/validação tolerante da resposta JSON (parseAnalysis)
 *   - normalização de datas pt-BR/ISO (normalizeAiDate)
 *   - mapeamento análise → CourseScheduleItem (mapAnalysisToScheduleItems)
 *   - diff do cronograma persistido vs. nova extração (planScheduleSync — preserva ids
 *     estáveis p/ os opt-ins de entrega/prova da ementa)
 *   - derivação determinística do `status` do envelope (deriveContentStatus)
 *   - detecção de alteração p/ dedup do resync (materialContentChanged)
 *   - orquestração de 1 material e de um lote (processMaterial/drain*) com I/O injetado
 *
 * Todo I/O (download, extração de texto, chamada à IA, banco, decrypt, gating, hash,
 * relógio) é INJETADO via {@link AiDeps} — o wrapper real (`ai.ts`) liga Prisma/OpenAI.
 */

// ── Tipos do contrato (string unions; espelham src/types/estudos.ts) ─────────────

export type MoodleContentStatus = "structuring" | "analyzing" | "ready" | "partial" | "error";
export type ScheduleItemType = "lecture" | "exam" | "deadline" | "holiday" | "other";
export type AiDocType = "syllabus" | "lecture_slides" | "assignment_brief" | "reading" | "other";
export type MaterialAiStatus = "pending" | "processing" | "done" | "skipped" | "error";

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

/** Saída estruturada da IA (JSON mode). Datas como strings cruas (normalizadas depois). */
export interface DocAnalysis {
  documentType: AiDocType;
  summary: string;
  lectures: Array<{ date: string; topic: string }>;
  exams: Array<{ date: string; title: string }>;
  deliverables: Array<{ date: string; title: string }>;
  /**
   * Tema da disciplina p/ a capa ilustrada. Aproveita que a IA JÁ leu o plano de ensino
   * — é a melhor fonte de rótulo canônico que existe. Cru aqui: quem sanitiza e
   * canonicaliza é `estudos/cover-core.ts` (o texto vem do Moodle da instituição).
   */
  subjectTopic: string | null;
  coverObjects: string[];
}

export interface ScheduleItemInput {
  studySubjectId: string;
  moodleCourseId: number;
  type: ScheduleItemType;
  title: string;
  date: string; // ISO 8601 UTC
  endDate: string | null;
  description: string | null;
  source: "syllabus_ai";
  sourceMaterialId: string;
  confidence: number | null;
}

// ── Erros ────────────────────────────────────────────────────────────────────────

export class AiAnalysisParseError extends Error {
  constructor(message: string) {
    super(`Resposta da IA inválida: ${message}`);
    this.name = "AiAnalysisParseError";
  }
}

// ── Prompt (puro) ─────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = [
  "Você é um assistente que lê documentos acadêmicos de UMA disciplina universitária",
  "(plano de ensino/ementa, slides de aula, enunciados de trabalho, leituras) e extrai",
  "dados estruturados para montar o cronograma do aluno.",
  "",
  "Responda SOMENTE com um objeto JSON válido, sem texto fora do JSON, neste schema:",
  "{",
  '  "documentType": "syllabus" | "lecture_slides" | "assignment_brief" | "reading" | "other",',
  '  "summary": string,                       // 1 a 3 frases em pt-BR, objetivo',
  '  "lectures":     [{ "date": "YYYY-MM-DD", "topic": string }],',
  '  "exams":        [{ "date": "YYYY-MM-DD", "title": string }],',
  '  "deliverables": [{ "date": "YYYY-MM-DD", "title": string }],',
  '  "subjectTopic": string | null,           // ver regras abaixo',
  '  "coverObjects": [string]                 // 2 ou 3 itens, ou []',
  "}",
  "",
  "Regras:",
  "- NÃO invente datas: só inclua itens cujas datas apareçam EXPLÍCITAS no texto.",
  "- Se o ano não estiver escrito, infira pelo semestre/contexto usando o ano de referência informado.",
  "- Datas sempre no formato YYYY-MM-DD.",
  "- Provas/avaliações vão em \"exams\"; entregas de trabalho em \"deliverables\";",
  "  aulas/tópicos do cronograma em \"lectures\".",
  "- Se uma categoria não tiver itens, devolva lista vazia [].",
  '- "subjectTopic": rótulo canônico curto em português do ASSUNTO da disciplina, SEM',
  "  código de turma, ano, numeral romano ou nome de instituição.",
  '  Ex.: "cálculo diferencial e integral", "anatomia humana". null se não der pra saber.',
  '- "coverObjects": 2 ou 3 objetos concretos e DESENHÁVEIS do conteúdo da matéria.',
  "  No MÁXIMO 3: a arte é exibida como miniatura de 44px e satura fácil.",
  '  Ex.: ["gráfico de curva com área sob ela", "símbolo de integral"]. [] se não souber.',
  "- Sem markdown, sem comentários: apenas o JSON.",
].join("\n");

export interface AnalysisPromptInput {
  docTitle: string;
  sectionName: string | null;
  format: string; // pdf|docx|pptx|text
  referenceYear: number;
  text: string;
}

/** Monta as mensagens (system+user) da chamada de IA. Pura. */
export function buildAnalysisMessages(input: AnalysisPromptInput): ChatMessage[] {
  const header = [
    `Ano de referência: ${input.referenceYear}.`,
    `Título do documento: ${input.docTitle}`,
    input.sectionName ? `Seção/módulo: ${input.sectionName}` : null,
    `Formato: ${input.format}`,
    "",
    "Conteúdo do documento (pode estar truncado):",
    "---",
    input.text,
    "---",
  ]
    .filter((l) => l !== null)
    .join("\n");
  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: header },
  ];
}

// ── Parsing tolerante (puro) ───────────────────────────────────────────────────────

const DOC_TYPES: AiDocType[] = ["syllabus", "lecture_slides", "assignment_brief", "reading", "other"];

function normalizeDocType(v: unknown): AiDocType {
  return typeof v === "string" && (DOC_TYPES as string[]).includes(v) ? (v as AiDocType) : "other";
}

function coerceDated(arr: unknown, labelKey: "topic" | "title"): Array<{ date: string; topic: string; title: string }> {
  if (!Array.isArray(arr)) return [];
  const out: Array<{ date: string; topic: string; title: string }> = [];
  for (const it of arr) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    const date = typeof o.date === "string" ? o.date : "";
    const label = typeof o[labelKey] === "string" ? (o[labelKey] as string) : "";
    if (!date || !label.trim()) continue;
    out.push({ date, topic: label.trim(), title: label.trim() });
  }
  return out;
}

/** Valida/coage a resposta da IA em {@link DocAnalysis}. Lança se não for JSON de objeto. */
export function parseAnalysis(content: string): DocAnalysis {
  let obj: unknown;
  try {
    obj = JSON.parse(content);
  } catch {
    throw new AiAnalysisParseError("não é JSON.");
  }
  if (!obj || typeof obj !== "object") throw new AiAnalysisParseError("não é um objeto.");
  const o = obj as Record<string, unknown>;
  return {
    documentType: normalizeDocType(o.documentType),
    summary: typeof o.summary === "string" ? o.summary.trim().slice(0, 2000) : "",
    lectures: coerceDated(o.lectures, "topic").map((x) => ({ date: x.date, topic: x.topic })),
    exams: coerceDated(o.exams, "title").map((x) => ({ date: x.date, title: x.title })),
    deliverables: coerceDated(o.deliverables, "title").map((x) => ({ date: x.date, title: x.title })),
    subjectTopic: typeof o.subjectTopic === "string" && o.subjectTopic.trim() ? o.subjectTopic.trim() : null,
    coverObjects: Array.isArray(o.coverObjects)
      ? o.coverObjects.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 3)
      : [],
  };
}

// ── Normalização de data (pura) ────────────────────────────────────────────────────

/**
 * Converte "YYYY-MM-DD", ISO datetime ou "DD/MM/YYYY"/"DD/MM/YY" (pt-BR) em ISO 8601 UTC
 * ao MEIO-DIA (T12:00:00Z). Meio-dia evita o off-by-one ao exibir data acadêmica
 * (sem hora) em fusos negativos como UTC-3. Retorna null se não for data real/reconhecida.
 */
export function normalizeAiDate(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return null;

  let y: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) {
    y = +iso[1];
    m = +iso[2];
    d = +iso[3];
  } else {
    const br = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s);
    if (!br) return null;
    d = +br[1];
    m = +br[2];
    y = +br[3];
    if (y < 100) y += 2000;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0, 0));
  // Rejeita datas irreais (ex.: 31/02 viraria 03/03).
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString();
}

// ── Mapeamento análise → schedule (puro) ───────────────────────────────────────────

/** Confiança heurística por tipo de documento de origem. */
export function confidenceForDocType(docType: AiDocType): number {
  switch (docType) {
    case "syllabus":
      return 0.8;
    case "assignment_brief":
      return 0.7;
    case "lecture_slides":
      return 0.65;
    default:
      return 0.5;
  }
}

export interface ScheduleMapContext {
  studySubjectId: string;
  moodleCourseId: number;
  sourceMaterialId: string;
}

/**
 * Análise → itens de cronograma. lectures→lecture, exams→exam, deliverables→deadline.
 * Datas inválidas são descartadas; itens deduplicados por (type|date|title). Confiança
 * derivada do tipo do documento.
 */
export function mapAnalysisToScheduleItems(
  analysis: DocAnalysis,
  ctx: ScheduleMapContext,
): ScheduleItemInput[] {
  const confidence = confidenceForDocType(analysis.documentType);
  const seen = new Set<string>();
  const out: ScheduleItemInput[] = [];

  const push = (type: ScheduleItemType, rawDate: string, title: string) => {
    const date = normalizeAiDate(rawDate);
    if (!date) return;
    const t = title.trim();
    if (!t) return;
    const key = `${type}|${date}|${t.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      studySubjectId: ctx.studySubjectId,
      moodleCourseId: ctx.moodleCourseId,
      type,
      title: t.slice(0, 300),
      date,
      endDate: null,
      description: null,
      source: "syllabus_ai",
      sourceMaterialId: ctx.sourceMaterialId,
      confidence,
    });
  };

  for (const l of analysis.lectures) push("lecture", l.date, l.topic);
  for (const e of analysis.exams) push("exam", e.date, e.title);
  for (const d of analysis.deliverables) push("deadline", d.date, d.title);
  return out;
}

// ── Sync de schedule items por diff (puro) ──────────────────────────────────────────

/** Shape mínimo de um CourseScheduleItem já persistido (p/ o diff da reanálise). */
export interface ExistingScheduleItem {
  id: string;
  type: string;
  title: string;
  date: Date;
  endDate: Date | null;
  description: string | null;
  confidence: number | null;
}

export interface ScheduleItemUpdate {
  id: string;
  data: {
    date?: Date;
    endDate?: Date | null;
    description?: string | null;
    confidence?: number | null;
  };
  /** true quando a data mudou — o chamador reprograma os alertas push pendentes. */
  dateChanged: boolean;
}

export interface ScheduleSyncPlan {
  deleteIds: string[];
  creates: ScheduleItemInput[];
  updates: ScheduleItemUpdate[];
}

const titleKey = (t: string) => t.trim().toLowerCase();

/**
 * Diff entre os itens persistidos de um material e a nova extração da IA, preservando
 * ids estáveis — ActivityAlert/Event/Task do opt-in de entregas apontam p/ eles, então
 * o antigo DELETE+reinsert cego cancelaria os lembretes do aluno a cada reanálise.
 *
 *  1. Match exato por (type|date|title) → mantém o id; refresca campos secundários.
 *  2. Sobras casadas por (type|title) quando ÚNICAS dos dois lados → data movida:
 *     UPDATE de date (dateChanged=true p/ reprogramar alertas pendentes).
 *  3. Resto: existentes somem (deleteIds — cascade cancela alertas), novos entram.
 */
export function planScheduleSync(
  existing: ExistingScheduleItem[],
  incoming: ScheduleItemInput[],
): ScheduleSyncPlan {
  const updates: ScheduleItemUpdate[] = [];
  const matched = new Set<string>();

  // Campos secundários que um match deve refrescar (sem contar a data).
  const secondaryData = (
    e: ExistingScheduleItem,
    inc: ScheduleItemInput,
  ): ScheduleItemUpdate["data"] => {
    const data: ScheduleItemUpdate["data"] = {};
    const incEnd = inc.endDate ? new Date(inc.endDate).getTime() : null;
    if ((e.endDate?.getTime() ?? null) !== incEnd) {
      data.endDate = inc.endDate ? new Date(inc.endDate) : null;
    }
    if ((e.description ?? null) !== (inc.description ?? null)) data.description = inc.description;
    if ((e.confidence ?? null) !== (inc.confidence ?? null)) data.confidence = inc.confidence;
    return data;
  };

  // Passo 1 — match exato por (type|date|title).
  const byFullKey = new Map<string, ExistingScheduleItem[]>();
  for (const e of existing) {
    const k = `${e.type}|${e.date.getTime()}|${titleKey(e.title)}`;
    (byFullKey.get(k) ?? byFullKey.set(k, []).get(k)!).push(e);
  }
  const unmatchedIncoming: ScheduleItemInput[] = [];
  for (const inc of incoming) {
    const k = `${inc.type}|${new Date(inc.date).getTime()}|${titleKey(inc.title)}`;
    const hit = byFullKey.get(k)?.find((e) => !matched.has(e.id));
    if (!hit) {
      unmatchedIncoming.push(inc);
      continue;
    }
    matched.add(hit.id);
    const data = secondaryData(hit, inc);
    if (Object.keys(data).length > 0) updates.push({ id: hit.id, data, dateChanged: false });
  }

  // Passo 2 — data movida: (type|title) único nas sobras dos dois lados.
  const looseExisting = new Map<string, ExistingScheduleItem[]>();
  for (const e of existing) {
    if (matched.has(e.id)) continue;
    const k = `${e.type}|${titleKey(e.title)}`;
    (looseExisting.get(k) ?? looseExisting.set(k, []).get(k)!).push(e);
  }
  const looseIncoming = new Map<string, ScheduleItemInput[]>();
  for (const inc of unmatchedIncoming) {
    const k = `${inc.type}|${titleKey(inc.title)}`;
    (looseIncoming.get(k) ?? looseIncoming.set(k, []).get(k)!).push(inc);
  }
  const creates: ScheduleItemInput[] = [];
  for (const [k, incs] of looseIncoming) {
    const exs = looseExisting.get(k);
    if (incs.length === 1 && exs?.length === 1) {
      const e = exs[0];
      const inc = incs[0];
      matched.add(e.id);
      updates.push({
        id: e.id,
        data: { date: new Date(inc.date), ...secondaryData(e, inc) },
        dateChanged: true,
      });
    } else {
      // Ambíguo (títulos repetidos) → recria; o caso é raro e a heurística errada
      // moveria o lembrete do aluno p/ a data de OUTRO item.
      creates.push(...incs);
    }
  }

  const deleteIds = existing.filter((e) => !matched.has(e.id)).map((e) => e.id);
  return { deleteIds, creates, updates };
}

// ── Refino de kind a partir do documentType da IA ───────────────────────────────────

/** Mapeia o documentType da IA para o `kind` do material (refina a heurística do B1). */
export function kindFromDocType(docType: AiDocType): string | null {
  switch (docType) {
    case "syllabus":
      return "syllabus";
    case "lecture_slides":
      return "slide";
    case "reading":
      return "reading";
    default:
      return null; // não rebaixa o kind do B1 (ex.: assignment_brief/other)
  }
}

// ── Derivação determinística do status do envelope (pura) ────────────────────────────

/**
 * Deriva o `status` do envelope a partir dos aiStatus dos materiais. Determinístico e
 * NUNCA preso em "analyzing": quando não há pending/processing, resolve em ready/partial/
 * error. Sem materiais → "ready" (nada a analisar).
 */
export function deriveContentStatus(statuses: Array<{ aiStatus: string }>): MoodleContentStatus {
  if (statuses.length === 0) return "ready";
  let anyBusy = false;
  let anyError = false;
  let anyOk = false;
  for (const { aiStatus } of statuses) {
    if (aiStatus === "pending" || aiStatus === "processing") anyBusy = true;
    else if (aiStatus === "error") anyError = true;
    else anyOk = true; // done | skipped (e qualquer outro terminal)
  }
  if (anyBusy) return "analyzing";
  if (anyError && anyOk) return "partial";
  if (anyError) return "error";
  return "ready";
}

/** Detecção de alteração p/ dedup do resync: timemodified mudou → reprocessar. */
export function materialContentChanged(
  prevTimemodified: number | null | undefined,
  nextTimemodified: number | null | undefined,
): boolean {
  // Sem timemodified novo → não dá pra afirmar alteração (não reprocessa à toa).
  if (nextTimemodified == null) return false;
  return prevTimemodified !== nextTimemodified;
}

import { detectFormat } from "./doc-text";

// ── Orquestração com DI ─────────────────────────────────────────────────────────────

export interface ProcessableMaterial {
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
}

export interface SubjectConnection {
  siteUrl: string;
  userId: string; // p/ AAD do token e gating
  encryptedToken: string;
}

export interface MaterialResult {
  aiStatus: MaterialAiStatus;
  aiDocType: string | null;
  aiSummary: string | null;
  kind: string | null; // null = não altera o kind atual
  contentHash: string | null;
}

export interface FetchedFileLike {
  buffer: Buffer;
  mimeType: string | null;
  fileName: string | null;
}

export interface ExtractedTextLike {
  text: string;
  format: string;
  empty: boolean;
}

export interface AiDb {
  /** Materiais a processar (aiStatus pending + processing stale), ordenados, com limit. */
  listProcessableMaterials(limit: number): Promise<ProcessableMaterial[]>;
  /** Materiais de UMA disciplina, na ordem do curso. */
  listSubjectMaterials(subjectId: string): Promise<ProcessableMaterial[]>;
  /** Conexão (siteUrl/userId/token) via moodleCourse→connection da disciplina. */
  getSubjectConnection(subjectId: string): Promise<SubjectConnection | null>;
  /** Claim atômico: pending→processing. false se já não estava pending (corrida). */
  claimMaterial(materialId: string, now: Date): Promise<boolean>;
  /** Persiste o resultado final do material (status + campos de IA). */
  setMaterialResult(materialId: string, result: MaterialResult, now: Date): Promise<void>;
  /** Sincroniza os itens do material p/ `items` (diff por chave natural — ver
   *  planScheduleSync — preservando ids estáveis p/ os opt-ins). Retorna nº de itens. */
  replaceScheduleItems(materialId: string, items: ScheduleItemInput[]): Promise<number>;
  /** Reseta materiais da disciplina p/ pending (aiProcessedAt/contentHash null). Retorna nº. */
  resetSubjectMaterials(subjectId: string): Promise<number>;
  /** aiStatus de todos os materiais da disciplina (p/ derivar status). */
  listMaterialStatuses(subjectId: string): Promise<Array<{ aiStatus: string }>>;
  /** Atualiza MoodleCourse.aiAnalyzedAt + contentSyncStatus derivado da disciplina. */
  markSubjectAnalyzed(subjectId: string, status: MoodleContentStatus, now: Date): Promise<void>;
}

export interface AiDeps {
  db: AiDb;
  fetchFile: (siteUrl: string, token: string, fileUrl: string) => Promise<FetchedFileLike>;
  extract: (buffer: Buffer, mimeType: string | null, fileName: string | null) => Promise<ExtractedTextLike>;
  chat: (messages: ChatMessage[]) => Promise<{ content: string; inputTokens: number; outputTokens: number }>;
  decrypt: (stored: string, aad: string) => string;
  tokenAad: (userId: string, siteUrl: string) => string;
  hash: (text: string) => string;
  /** Gate mensal por disciplina (custo). false → material vira `skipped`. */
  canAnalyze: (userId: string, subjectId: string) => Promise<boolean>;
  logUsage: (args: {
    userId: string;
    subjectId: string;
    materialId: string;
    inputTokens: number;
    outputTokens: number;
  }) => Promise<void>;
  /**
   * Chamado uma vez por disciplina, no fim do drain, com o melhor tema extraído (o do
   * plano de ensino vence). É aqui que a capa ilustrada se pendura — opcional de
   * propósito: os testes do drain não precisam saber que capas existem, e uma falha
   * dela nunca pode derrubar a análise dos materiais.
   */
  onSubjectAnalyzed?: (subjectId: string, theme: { topic: string | null; objects: string[] }) => Promise<void>;
  now: () => Date;
}

export interface ProcessOutcome {
  materialId: string;
  status: MaterialAiStatus;
  scheduleItems: number;
  reason?: string;
  /** Tema p/ a capa, quando este material rendeu um. `docType` decide qual vence. */
  theme?: { topic: string | null; objects: string[]; docType: AiDocType };
}

/** É um documento que sabemos extrair texto? (decisão barata antes de baixar) */
function isAnalyzableKind(material: ProcessableMaterial): boolean {
  if (!material.fileUrl) return false;
  if (material.kind === "link") return false; // url externa, não é doc do host
  return true;
}

/**
 * Processa UM material já "claimado" (aiStatus=processing). Faz download → extração →
 * (dedup por hash) → IA → schedule items, e devolve o resultado a persistir. NÃO chama
 * db.claimMaterial (o chamador faz o claim); usa db.setMaterialResult/replaceScheduleItems.
 */
export async function processClaimedMaterial(
  material: ProcessableMaterial,
  conn: SubjectConnection,
  deps: AiDeps,
): Promise<ProcessOutcome> {
  const now = deps.now();
  const finish = async (
    result: MaterialResult,
    items: ScheduleItemInput[],
    reason?: string,
    theme?: ProcessOutcome["theme"],
  ): Promise<ProcessOutcome> => {
    const inserted = await deps.db.replaceScheduleItems(material.id, items);
    await deps.db.setMaterialResult(material.id, result, now);
    return { materialId: material.id, status: result.aiStatus, scheduleItems: inserted, reason, theme };
  };

  const skip = (reason: string): Promise<ProcessOutcome> =>
    finish(
      { aiStatus: "skipped", aiDocType: null, aiSummary: null, kind: null, contentHash: material.contentHash },
      [],
      reason,
    );

  // 1. Não-analisável (sem arquivo / link externo) → skipped.
  if (!isAnalyzableKind(material)) return skip("not_a_document");

  // 1b. Formato não suportado (zip, imagem, .doc/.ppt legados, planilha) → skip SEM baixar.
  if (detectFormat(material.mimeType, material.fileName) === "unsupported") {
    return skip("unsupported_format");
  }

  // 2. Download + extração de texto. Arquivo grande demais / bloqueio anti-SSRF são
  //    decisões deliberadas de NÃO processar → skipped; o resto (rede/parse) → error.
  let extracted: ExtractedTextLike;
  try {
    const token = deps.decrypt(conn.encryptedToken, deps.tokenAad(conn.userId, conn.siteUrl));
    const file = await deps.fetchFile(conn.siteUrl, token, material.fileUrl as string);
    extracted = await deps.extract(file.buffer, file.mimeType ?? material.mimeType, file.fileName ?? material.fileName);
  } catch (err) {
    const name = err instanceof Error ? err.name : "fetch_or_extract_failed";
    if (name === "MoodleFileTooLargeError" || name === "MoodleFileSsrfError") return skip(name);
    return finish(
      { aiStatus: "error", aiDocType: null, aiSummary: null, kind: null, contentHash: material.contentHash },
      [],
      name,
    );
  }

  // PDF escaneado / doc vazio / formato sem texto → skipped (OCR fora da v1).
  if (extracted.empty || !extracted.text.trim()) {
    return finish(
      { aiStatus: "skipped", aiDocType: null, aiSummary: null, kind: null, contentHash: material.contentHash },
      [],
      "no_text",
    );
  }

  // 3. Dedup por contentHash: conteúdo idêntico (timemodified mudou, conteúdo não) →
  //    done sem chamar a IA e mantendo o cronograma atual.
  const hash = deps.hash(extracted.text);
  if (material.contentHash && material.contentHash === hash) {
    // Não toca no schedule (mantém o existente). Só confirma done.
    await deps.db.setMaterialResult(
      material.id,
      { aiStatus: "done", aiDocType: null, aiSummary: null, kind: null, contentHash: hash },
      now,
    );
    return { materialId: material.id, status: "done", scheduleItems: 0, reason: "unchanged" };
  }

  // 4. Gate mensal por disciplina (custo). Estourou → skipped determinístico.
  const allowed = await deps.canAnalyze(conn.userId, material.studySubjectId);
  if (!allowed) {
    return finish(
      { aiStatus: "skipped", aiDocType: null, aiSummary: null, kind: null, contentHash: hash },
      [],
      "monthly_limit",
    );
  }

  // 5. IA.
  let analysis: DocAnalysis;
  try {
    const messages = buildAnalysisMessages({
      docTitle: material.title,
      sectionName: material.sectionName,
      format: extracted.format,
      referenceYear: now.getUTCFullYear(),
      text: extracted.text,
    });
    const res = await deps.chat(messages);
    analysis = parseAnalysis(res.content);
    await deps.logUsage({
      userId: conn.userId,
      subjectId: material.studySubjectId,
      materialId: material.id,
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
    });
  } catch (err) {
    return finish(
      { aiStatus: "error", aiDocType: null, aiSummary: null, kind: null, contentHash: hash },
      [],
      err instanceof Error ? err.name : "ai_failed",
    );
  }

  // 6. Persiste resultado + schedule items (DELETE+reinsert por material).
  const items = mapAnalysisToScheduleItems(analysis, {
    studySubjectId: material.studySubjectId,
    moodleCourseId: material.moodleCourseId,
    sourceMaterialId: material.id,
  });
  return finish(
    {
      aiStatus: "done",
      aiDocType: analysis.documentType,
      aiSummary: analysis.summary || null,
      kind: kindFromDocType(analysis.documentType),
      contentHash: hash,
    },
    items,
    undefined,
    { topic: analysis.subjectTopic, objects: analysis.coverObjects, docType: analysis.documentType },
  );
}

/** Resolve a conexão da disciplina com cache (vários materiais compartilham subject). */
async function connectionFor(
  subjectId: string,
  cache: Map<string, SubjectConnection | null>,
  deps: AiDeps,
): Promise<SubjectConnection | null> {
  if (cache.has(subjectId)) return cache.get(subjectId) ?? null;
  const conn = await deps.db.getSubjectConnection(subjectId);
  cache.set(subjectId, conn);
  return conn;
}

export interface DrainSummary {
  processed: number;
  done: number;
  skipped: number;
  error: number;
  scheduleItems: number;
  subjects: number;
}

/** O plano de ensino descreve a disciplina inteira; um slide solto, só uma aula. */
function themeRank(docType: AiDocType): number {
  switch (docType) {
    case "syllabus":
      return 3;
    case "reading":
      return 2;
    case "lecture_slides":
      return 1;
    default:
      return 0;
  }
}

async function runOnMaterials(materials: ProcessableMaterial[], deps: AiDeps): Promise<DrainSummary> {
  const now = deps.now();
  const connCache = new Map<string, SubjectConnection | null>();
  const touchedSubjects = new Set<string>();
  const bestTheme = new Map<string, { topic: string | null; objects: string[]; rank: number }>();
  const summary: DrainSummary = { processed: 0, done: 0, skipped: 0, error: 0, scheduleItems: 0, subjects: 0 };

  for (const material of materials) {
    const claimed = await deps.db.claimMaterial(material.id, now);
    if (!claimed) continue; // outra execução pegou (corrida)

    touchedSubjects.add(material.studySubjectId);
    const conn = await connectionFor(material.studySubjectId, connCache, deps);

    let outcome: ProcessOutcome;
    if (!conn) {
      // Sem conexão (vínculo Moodle sumiu) — não dá pra baixar. Resolve como error.
      await deps.db.replaceScheduleItems(material.id, []);
      await deps.db.setMaterialResult(
        material.id,
        { aiStatus: "error", aiDocType: null, aiSummary: null, kind: null, contentHash: material.contentHash },
        now,
      );
      outcome = { materialId: material.id, status: "error", scheduleItems: 0, reason: "no_connection" };
    } else {
      outcome = await processClaimedMaterial(material, conn, deps);
    }

    summary.processed++;
    summary.scheduleItems += outcome.scheduleItems;
    if (outcome.status === "done") summary.done++;
    else if (outcome.status === "skipped") summary.skipped++;
    else if (outcome.status === "error") summary.error++;

    if (outcome.theme?.topic) {
      const rank = themeRank(outcome.theme.docType);
      const prev = bestTheme.get(material.studySubjectId);
      if (!prev || rank > prev.rank) {
        bestTheme.set(material.studySubjectId, {
          topic: outcome.theme.topic,
          objects: outcome.theme.objects,
          rank,
        });
      }
    }
  }

  // Atualiza status derivado de cada disciplina tocada.
  for (const subjectId of touchedSubjects) {
    const statuses = await deps.db.listMaterialStatuses(subjectId);
    await deps.db.markSubjectAnalyzed(subjectId, deriveContentStatus(statuses), deps.now());

    // Capa por último e sempre isolada: é cosmética, e a análise dos materiais (a
    // feature de verdade) já está persistida neste ponto.
    if (deps.onSubjectAnalyzed) {
      const theme = bestTheme.get(subjectId) ?? { topic: null, objects: [] };
      try {
        await deps.onSubjectAnalyzed(subjectId, { topic: theme.topic, objects: theme.objects });
      } catch {
        /* noop — capa nunca derruba o drain */
      }
    }
  }
  summary.subjects = touchedSubjects.size;
  return summary;
}

/** Cron: drena um lote de materiais processáveis (pending + processing stale). */
export async function drainProcessable(deps: AiDeps, batchSize: number): Promise<DrainSummary> {
  const materials = await deps.db.listProcessableMaterials(batchSize);
  return runOnMaterials(materials, deps);
}

/** Processa (sincronamente) todos os materiais de UMA disciplina — usado pós-reanalyze. */
export async function drainSubject(subjectId: string, deps: AiDeps): Promise<DrainSummary> {
  const materials = await deps.db.listSubjectMaterials(subjectId);
  return runOnMaterials(materials, deps);
}

export interface ReanalyzeResult {
  status: MoodleContentStatus;
  materialsQueued: number;
}

/**
 * Reanálise de uma disciplina: reseta todos os materiais para pending (limpando hash/
 * resultado) e devolve o nº enfileirado. O processamento em si é feito por drainSubject
 * (chamado pelo wrapper, fire-and-forget) e/ou pelo cron (rede de segurança).
 */
export async function reanalyzeSubject(subjectId: string, deps: AiDeps): Promise<ReanalyzeResult> {
  const queued = await deps.db.resetSubjectMaterials(subjectId);
  // Após o reset, há materiais pending → status passa a "analyzing" (a menos que 0).
  const statuses = await deps.db.listMaterialStatuses(subjectId);
  const status = deriveContentStatus(statuses);
  await deps.db.markSubjectAnalyzed(subjectId, status, deps.now());
  return { status, materialsQueued: queued };
}
