/**
 * Extração de texto de documentos do Moodle — Etapa 2 (B2).
 *
 * Formatos suportados na v1: PDF (texto), DOCX, PPTX e texto puro. PDF "image-only"
 * (escaneado / sem camada de texto) é sinalizado `empty` → o chamador marca o material
 * como `skipped` (OCR fica fora da v1). Lê só as primeiras ~15 páginas do PDF e trunca
 * o total de caracteres (controle de custo/tokens da IA), sinalizando `truncated`.
 *
 * As libs pesadas (pdf-parse, mammoth, officeparser) são carregadas via `import()`
 * dinâmico DENTRO de `extractText`, então:
 *   - importar este módulo não puxa as libs (bundle menor; `detectFormat` usável sozinho);
 *   - o núcleo puro (`ai-core.ts`) injeta a extração e nunca importa este arquivo nos testes.
 */

export type DocFormat = "pdf" | "docx" | "pptx" | "text" | "unsupported";

export interface ExtractedText {
  text: string;
  format: DocFormat;
  pageCount: number | null;
  truncated: boolean;
  /** true → sem texto aproveitável (PDF escaneado, doc vazio): chamador marca `skipped`. */
  empty: boolean;
}

export interface ExtractOptions {
  /** Máx. de páginas do PDF a ler (controle de custo). Default 15. */
  maxPdfPages?: number;
  /** Máx. de caracteres retornados (trunca antes de mandar à IA). Default 60000. */
  maxChars?: number;
}

const DEFAULT_MAX_PDF_PAGES = 15;
const DEFAULT_MAX_CHARS = 60_000;
/** Abaixo disto consideramos "sem texto" (PDF escaneado / doc vazio). */
const MIN_USEFUL_CHARS = 24;

/** Classificação pura por mime + extensão. Não faz I/O. */
export function detectFormat(mimeType: string | null, fileName: string | null): DocFormat {
  const mt = (mimeType ?? "").toLowerCase();
  const fn = (fileName ?? "").toLowerCase();

  if (mt.includes("pdf") || fn.endsWith(".pdf")) return "pdf";
  if (mt.includes("wordprocessingml") || fn.endsWith(".docx")) return "docx";
  if (mt.includes("presentationml") || fn.endsWith(".pptx")) return "pptx";
  // Tipos legados binários (.doc/.ppt) e planilhas ficam fora da v1.
  if (mt.startsWith("text/") || /\.(txt|md|markdown|csv)$/.test(fn)) return "text";
  return "unsupported";
}

/** Normaliza espaços/linhas e trunca em `maxChars`. Retorna [texto, truncado]. */
function clamp(text: string, maxChars: number): [string, boolean] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
  if (normalized.length <= maxChars) return [normalized, false];
  return [normalized.slice(0, maxChars), true];
}

/**
 * Extrai texto de um buffer conforme o formato detectado. NUNCA lança por documento
 * mal-formado das libs: encapsula em `MoodleDocParseError` para o chamador marcar
 * `error` no material sem derrubar o lote.
 */
export async function extractText(
  buffer: Buffer,
  mimeType: string | null,
  fileName: string | null,
  opts: ExtractOptions = {},
): Promise<ExtractedText> {
  const format = detectFormat(mimeType, fileName);
  const maxChars = opts.maxChars ?? DEFAULT_MAX_CHARS;
  const maxPdfPages = opts.maxPdfPages ?? DEFAULT_MAX_PDF_PAGES;

  if (format === "unsupported") {
    return { text: "", format, pageCount: null, truncated: false, empty: true };
  }

  let raw = "";
  let pageCount: number | null = null;

  try {
    if (format === "pdf") {
      // pdf-parse v2 é class-based: PDFParse({data}).getText({first}). `first` limita as
      // N primeiras páginas (controle de custo); `pageJoiner` evita o cabeçalho "-- p/N --".
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      try {
        const result = await parser.getText({ first: maxPdfPages, pageJoiner: "\n" });
        raw = result.text ?? "";
        pageCount = result.total ?? null;
      } finally {
        await parser.destroy().catch(() => {});
      }
    } else if (format === "docx") {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer });
      raw = result.value ?? "";
    } else if (format === "pptx") {
      // officeparser v7 devolve um AST; `.toText()` dá o texto plano (slides + notas).
      const office = await import("officeparser");
      const ast = await office.parseOffice(buffer);
      raw = ast.toText() ?? "";
    } else {
      // text
      raw = buffer.toString("utf8");
    }
  } catch (err) {
    throw new MoodleDocParseError(
      format,
      err instanceof Error ? err.message : "erro desconhecido ao extrair texto",
    );
  }

  const [text, truncated] = clamp(raw, maxChars);
  const empty = text.length < MIN_USEFUL_CHARS;
  return { text, format, pageCount, truncated, empty };
}

/** Falha de parsing de um documento específico (lib quebrou no arquivo). */
export class MoodleDocParseError extends Error {
  constructor(
    public format: DocFormat,
    message: string,
  ) {
    super(`Falha ao extrair texto (${format}): ${message}`);
    this.name = "MoodleDocParseError";
  }
}
