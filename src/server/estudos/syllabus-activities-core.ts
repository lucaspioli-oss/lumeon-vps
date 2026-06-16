/**
 * Núcleo puro (sem `@/`, sem I/O) da fusão de entregas/provas da EMENTA na aba de
 * entregas: decide quais CourseScheduleItem (cronograma extraído por IA, source=
 * syllabus_ai) qualificam como "atividade" ao lado das assign/quiz reais do Moodle,
 * e deduplica contra elas. Determinístico → exercido por
 * syllabus-activities-core.test.ts com `node --test`.
 *
 * Regras (caso real PMI3339/141096 como referência):
 *  - Só `deadline` (→ assignment) e `exam` (→ quiz). Aulas/feriados ficam de fora.
 *  - Só itens em que a IA confia ≥ {@link MIN_SYLLABUS_CONFIDENCE} — na prática,
 *    extraídos da ementa (0.8) ou de enunciado de trabalho (0.7). "Exercícios vazios
 *    de aula" inferidos de slides (0.65) ou de docs genéricos (0.5) NÃO entram.
 *  - Dedupe vs. atividade REAL: item da ementa que coincide (data ± janela E título
 *    similar) com uma assign/quiz existente é ocultado — a real é a fonte da verdade
 *    (ex.: "Entrega da versão preliminar do trabalho" da ementa vs. a assign homônima).
 *  - Dedupe interno: a IA às vezes extrai o mesmo evento de docs distintos com nomes
 *    parecidos ("Prova escrita" e "Prova 1 - 2026", mesma data) — fica o de maior
 *    confiança.
 *
 * A fiação (GET moodle-content, POST activities/schedule) vive nas rotas; o cron e o
 * cancelamento reconhecem o alvo pelos source keys montados aqui.
 */

/** Tipo de atividade resultante na aba de entregas (espelha CourseActivityType). */
export type SyllabusActivityType = "assignment" | "quiz";

/** Confiança mínima da extração por IA p/ o item entrar na aba de entregas. */
export const MIN_SYLLABUS_CONFIDENCE = 0.7;

/** Janela de coincidência de datas p/ dedupe (ementa tem precisão de dia, ancorada
 *  em 12:00Z; prazos reais têm hora — 36h cobre o mesmo dia/virada sem juntar
 *  eventos de dias distintos). */
export const DUPLICATE_WINDOW_MS = 36 * 60 * 60 * 1000;

/** Similaridade mínima de título (coeficiente de overlap de tokens) p/ dedupe. */
export const TITLE_SIMILARITY_THRESHOLD = 0.5;

/**
 * Prefixo do sourceType dos Event/Task materializados a partir de um item da ementa.
 * Convenção: sourceType = "moodle_schedule:{type}" (deadline|exam) e sourceId = id do
 * CourseScheduleItem (estável entre reanálises — ai-core.planScheduleSync preserva).
 * Paralelo ao "moodle_activity:{type}" das atividades reais.
 */
export const SCHEDULE_SOURCE_PREFIX = "moodle_schedule:";

export function scheduleSourceType(itemType: string): string {
  return `${SCHEDULE_SOURCE_PREFIX}${itemType}`;
}

/** Item de cronograma candidato (shape mínimo do CourseScheduleItem). */
export interface SyllabusCandidate {
  id: string;
  type: string; // lecture|exam|deadline|holiday|other
  title: string;
  date: Date;
  description: string | null;
  source: string; // syllabus_ai | moodle
  confidence: number | null;
}

/** Referência mínima de uma atividade real (assign/quiz) p/ o dedupe. */
export interface RealActivityRef {
  title: string;
  dueDate: Date | null;
}

/** deadline → assignment, exam → quiz; demais tipos não viram atividade. */
export function scheduleTypeToActivityType(type: string): SyllabusActivityType | null {
  if (type === "deadline") return "assignment";
  if (type === "exam") return "quiz";
  return null;
}

/**
 * O item da ementa qualifica p/ a aba de entregas? Tipo entregável + confiança alta
 * (itens source=moodle vêm do próprio Moodle, sem confidence — sempre confiáveis).
 */
export function qualifiesAsActivity(
  item: Pick<SyllabusCandidate, "type" | "source" | "confidence">,
): boolean {
  if (!scheduleTypeToActivityType(item.type)) return false;
  if (item.source === "moodle") return true;
  return item.confidence != null && item.confidence >= MIN_SYLLABUS_CONFIDENCE;
}

// ── Similaridade de título ───────────────────────────────────────────────────────

/** Palavras vazias pt-BR (avaliadas APÓS remoção de acentos). */
const STOPWORDS = new Set([
  "a", "o", "as", "os", "ao", "aos", "à", "às",
  "de", "da", "do", "das", "dos", "d",
  "e", "em", "no", "na", "nos", "nas", "num", "numa",
  "para", "pra", "por", "com", "sem", "um", "uma", "que",
]);

/**
 * Tokens normalizados de um título: minúsculas, sem acentos, sem pontuação, sem
 * stopwords e com plural simples removido ("temas"→"tema", "trabalhos"→"trabalho").
 */
export function normalizeTitleTokens(title: string): string[] {
  const cleaned = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove diacríticos (combining marks pós-NFD)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!cleaned) return [];
  const out = new Set<string>();
  for (const raw of cleaned.split(/\s+/)) {
    if (STOPWORDS.has(raw)) continue;
    const tok = raw.length > 3 && raw.endsWith("s") ? raw.slice(0, -1) : raw;
    if (tok) out.add(tok);
  }
  return [...out];
}

/**
 * Coeficiente de overlap (|A∩B| / min(|A|,|B|)) entre os tokens de dois títulos.
 * 0 quando um dos lados não tem tokens significativos.
 */
export function titleSimilarity(a: string, b: string): number {
  const ta = normalizeTitleTokens(a);
  const tb = normalizeTitleTokens(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const setB = new Set(tb);
  let inter = 0;
  for (const t of ta) if (setB.has(t)) inter++;
  return inter / Math.min(ta.length, tb.length);
}

/** Mesmo evento? Data dentro da janela E título similar (os dois sinais juntos). */
function isSameEvent(aTitle: string, aDate: Date, bTitle: string, bDate: Date): boolean {
  if (Math.abs(aDate.getTime() - bDate.getTime()) > DUPLICATE_WINDOW_MS) return false;
  return titleSimilarity(aTitle, bTitle) >= TITLE_SIMILARITY_THRESHOLD;
}

// ── Fusão ────────────────────────────────────────────────────────────────────────

/**
 * Filtra e deduplica os itens de cronograma que devem aparecer na aba de entregas ao
 * lado das atividades reais:
 *   1. qualificação (tipo entregável + confiança);
 *   2. remove os que coincidem com uma assign/quiz real (a real prevalece);
 *   3. dedupe interno (maior confiança vence; empate → data/id menores).
 * Retorna os sobreviventes ordenados por data asc (depois id, p/ determinismo).
 */
export function mergeSyllabusActivities(
  items: SyllabusCandidate[],
  realActivities: RealActivityRef[],
): SyllabusCandidate[] {
  const qualified = items.filter(qualifiesAsActivity);

  const notShadowed = qualified.filter(
    (item) =>
      !realActivities.some(
        (a) => a.dueDate != null && isSameEvent(item.title, item.date, a.title, a.dueDate),
      ),
  );

  // Dedupe interno guloso: percorre do mais confiável p/ o menos; descarta quem
  // coincide com um já mantido.
  const byPriority = [...notShadowed].sort(
    (a, b) =>
      (b.confidence ?? 0) - (a.confidence ?? 0) ||
      a.date.getTime() - b.date.getTime() ||
      a.id.localeCompare(b.id),
  );
  const kept: SyllabusCandidate[] = [];
  for (const item of byPriority) {
    if (kept.some((k) => isSameEvent(item.title, item.date, k.title, k.date))) continue;
    kept.push(item);
  }

  return kept.sort((a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id));
}
