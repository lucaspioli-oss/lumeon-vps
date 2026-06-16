/**
 * Núcleo PURO da estruturação de conteúdo Moodle (Fase B1). `@/`-free → testável
 * via `tsx --test` com imports relativos, igual a `sync-core.ts`/`import-core.ts`.
 *
 * Transforma o payload de `core_course_get_contents` em duas projeções, classificadas
 * por `modname` (em vez de achatar tudo num StudyTopic genérico, como faz hoje
 * `mapSectionsToTopics`):
 *
 *   - mapModulesToMaterials → CourseMaterial  (resource/folder/page/book/file/url)
 *   - mapModulesToActivities → CourseActivity (assign/quiz, com prazos vindos de `dates[]`)
 *
 * Achados que moldam o mapeamento (validados contra a USP real, Moodle 4.4.12+):
 *   - `module.dates[]` já vem no get_contents com `dataid` ESTÁVEL (não-localizado);
 *     as datas de entrega/prova saem daqui — sem IA e sem `mod_assign`/`mod_quiz`.
 *       assign: allowsubmissionsfromdate→openDate, duedate→dueDate, cutoffdate→closeDate
 *       quiz:   timeopen→openDate, timeclose→dueDate=closeDate
 *   - `module.instance` ≡ `assign.id`/`quiz.id` (estável entre syncs) → moodleInstanceId.
 *   - `contents[].fileurl` é o pluginfile (SEM token); o `{rev}` no path muda quando o
 *     arquivo é editado → a detecção de alteração usa `timemodified`, NUNCA a url.
 *
 * Este módulo NÃO faz I/O, NÃO depende de Prisma e NÃO conhece studySubjectId/
 * connectionId/moodleCourseId — esses são anexados pelo chamador (a camada de DB),
 * exatamente como `mapSectionsToTopics` devolve só campos derivados do módulo.
 */

// ── Tipos ──────────────────────────────────────────────────────────────────────

export type MaterialKind = "syllabus" | "slide" | "reading" | "link" | "other";
export type CourseActivityType = "assignment" | "quiz";

export interface MappedMaterial {
  /** Único POR subject. "cm{cmid}:{filepath}{filename}" (arquivo) | "cm{cmid}:self" (url/page). */
  sourceKey: string;
  moodleModuleId: string; // "cm{cmid}"
  kind: MaterialKind;
  title: string;
  sectionName: string | null;
  sectionPos: number;
  position: number;
  fileUrl: string | null; // pluginfile bruto (precisa &token= p/ baixar) ou url externa (kind=link)
  fileName: string | null;
  filePath: string | null;
  mimeType: string | null;
  fileSize: number | null;
  moodleUrl: string | null; // deeplink mod/.../view.php
  timemodified: number | null; // epoch s — detecção de alteração no resync
}

export interface MappedActivity {
  moodleModuleId: string; // "cm{cmid}"
  moodleInstanceId: number; // assign.id/quiz.id (== module.instance)
  type: CourseActivityType;
  title: string;
  sectionName: string | null;
  sectionPos: number;
  openDate: string | null; // ISO 8601 (ou null se 0/ausente)
  dueDate: string | null;
  closeDate: string | null;
  moodleUrl: string | null;
}

// ── Constantes de classificação ─────────────────────────────────────────────────

/** Modnames que viram material. `label`/`forum`/`assign`/`quiz` são ignorados aqui. */
const MATERIAL_MODNAMES = new Set(["resource", "folder", "page", "book", "file", "url"]);

/** Heurística de "plano de ensino / cronograma" (pt-BR + EN). Usada p/ kind=syllabus. */
const SYLLABUS_RE =
  /plano de ensino|plano de aula|programa(?:c[aã]o)?\b|ementa|cronograma|calend[aá]ri|syllabus|guia da disciplina/i;

/** Sinaliza apresentação/slide pelo nome (mime de ppt é tratado à parte). */
const SLIDE_HINT_RE = /slide|\baula\b|apresenta|lecture|deck/i;

// ── Helpers puros ────────────────────────────────────────────────────────────────

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v : null;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** epoch (s) > 0 → ISO 8601; caso contrário null (0 = "sem data" no Moodle). */
function toIso(ts: unknown): string | null {
  return typeof ts === "number" && ts > 0 ? new Date(ts * 1000).toISOString() : null;
}

/** `module.dates[]` → { dataid: timestamp }. Tolera ausência/shape inesperado. */
export function datesByDataId(mod: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  const list = mod.dates;
  if (!Array.isArray(list)) return out;
  for (const d of list) {
    if (!d || typeof d !== "object") continue;
    const o = d as Record<string, unknown>;
    if (typeof o.dataid === "string" && typeof o.timestamp === "number") {
      out[o.dataid] = o.timestamp;
    }
  }
  return out;
}

/**
 * Classifica o material. Ordem: link (url) → syllabus (regex) → slide (ppt/nome) →
 * reading (pdf/doc/txt) → other. `aiDocType` (B2) refina depois; aqui é só o bucket inicial.
 */
export function classifyMaterialKind(args: {
  modname: string;
  title: string;
  sectionName: string | null;
  mimeType: string | null;
  fileName: string | null;
}): MaterialKind {
  if (args.modname === "url") return "link";
  const hay = `${args.title} ${args.sectionName ?? ""} ${args.fileName ?? ""}`;
  if (SYLLABUS_RE.test(hay)) return "syllabus";

  const mt = (args.mimeType ?? "").toLowerCase();
  const fn = (args.fileName ?? "").toLowerCase();
  const isPpt = /presentation|powerpoint/.test(mt) || /\.(pptx?|key|odp)$/.test(fn);
  const isPdf = mt.includes("pdf") || fn.endsWith(".pdf");
  if (isPpt || (isPdf && SLIDE_HINT_RE.test(hay))) return "slide";

  const isDoc = /pdf|word|document|text|opendocument/.test(mt) || /\.(pdf|docx?|txt|md|odt|rtf)$/.test(fn);
  if (isDoc) return "reading";
  return "other";
}

// ── Mappers ──────────────────────────────────────────────────────────────────────

/** Lista achatada de seções → módulos válidos, anotando seção/posição. */
function* walkModules(
  sections: unknown,
): Generator<{ mod: Record<string, unknown>; sectionName: string | null; sectionPos: number }> {
  const list = Array.isArray(sections) ? sections : [];
  let sectionPos = 0;
  for (const section of list) {
    if (!section || typeof section !== "object") {
      sectionPos++;
      continue;
    }
    const s = section as Record<string, unknown>;
    const sectionName = str(s.name);
    const modules = s.modules;
    if (Array.isArray(modules)) {
      for (const m of modules) {
        if (m && typeof m === "object") {
          yield { mod: m as Record<string, unknown>, sectionName, sectionPos };
        }
      }
    }
    sectionPos++;
  }
}

/**
 * `core_course_get_contents` → CourseMaterial[] (um por arquivo; um "self" para
 * url/page sem arquivo). `position` é incremental na ordem do Moodle.
 */
export function mapModulesToMaterials(sections: unknown): MappedMaterial[] {
  const out: MappedMaterial[] = [];
  let position = 0;

  for (const { mod, sectionName, sectionPos } of walkModules(sections)) {
    const modname = typeof mod.modname === "string" ? mod.modname : "";
    if (!MATERIAL_MODNAMES.has(modname)) continue;
    if (mod.id == null) continue;

    const cmid = `cm${mod.id}`;
    const modName = str(mod.name) ?? `Item ${mod.id}`;
    const moodleUrl = str(mod.url);

    const contents = Array.isArray(mod.contents) ? (mod.contents as Record<string, unknown>[]) : [];
    const files = contents.filter((c) => c && typeof c === "object" && c.type === "file");

    if (files.length > 0) {
      for (const f of files) {
        const fileName = str(f.filename);
        const filePath = str(f.filepath);
        const title = files.length > 1 ? (fileName ?? modName) : modName;
        const kind = classifyMaterialKind({
          modname,
          title,
          sectionName,
          mimeType: str(f.mimetype),
          fileName,
        });
        out.push({
          sourceKey: `${cmid}:${filePath ?? "/"}${fileName ?? ""}`,
          moodleModuleId: cmid,
          kind,
          title,
          sectionName,
          sectionPos,
          position: position++,
          fileUrl: str(f.fileurl),
          fileName,
          filePath,
          mimeType: str(f.mimetype),
          fileSize: num(f.filesize),
          moodleUrl,
          timemodified: num(f.timemodified),
        });
      }
    } else {
      // url/page sem arquivo: 1 material "self". Para url, captura o link externo.
      const external = contents.find((c) => typeof c.fileurl === "string");
      out.push({
        sourceKey: `${cmid}:self`,
        moodleModuleId: cmid,
        kind: classifyMaterialKind({ modname, title: modName, sectionName, mimeType: null, fileName: null }),
        title: modName,
        sectionName,
        sectionPos,
        position: position++,
        fileUrl: external ? str(external.fileurl) : null,
        fileName: null,
        filePath: null,
        mimeType: null,
        fileSize: null,
        moodleUrl,
        timemodified: null,
      });
    }
  }
  return out;
}

/**
 * `core_course_get_contents` → CourseActivity[] (assign/quiz). Prazos vêm de
 * `module.dates[]` (dataid estável). `moodleInstanceId = module.instance`.
 */
export function mapModulesToActivities(sections: unknown): MappedActivity[] {
  const out: MappedActivity[] = [];

  for (const { mod, sectionName, sectionPos } of walkModules(sections)) {
    const modname = typeof mod.modname === "string" ? mod.modname : "";
    if (modname !== "assign" && modname !== "quiz") continue;
    if (mod.id == null || mod.instance == null) continue;

    const dates = datesByDataId(mod);
    let openDate: string | null;
    let dueDate: string | null;
    let closeDate: string | null;
    if (modname === "assign") {
      openDate = toIso(dates.allowsubmissionsfromdate);
      dueDate = toIso(dates.duedate);
      closeDate = toIso(dates.cutoffdate);
    } else {
      openDate = toIso(dates.timeopen);
      dueDate = toIso(dates.timeclose);
      closeDate = dueDate;
    }

    out.push({
      moodleModuleId: `cm${mod.id}`,
      moodleInstanceId: Number(mod.instance),
      type: modname === "assign" ? "assignment" : "quiz",
      title: str(mod.name) ?? `Atividade ${mod.id}`,
      sectionName,
      sectionPos,
      openDate,
      dueDate,
      closeDate,
      moodleUrl: str(mod.url),
    });
  }
  return out;
}
