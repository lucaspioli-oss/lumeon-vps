/**
 * Núcleo do sync Moodle — lógica pura + orquestrador com injeção de dependências.
 *
 * Por que este módulo não importa `@/lib/db`, `@/lib/push` nem o crypto helper:
 * os testes da Fase 2 rodam via `tsx --test` com imports RELATIVOS (o alias `@/`
 * não é resolvido pelo runner, e carregar `@/lib/db`/`@/lib/crypto/moodle-token`
 * instanciaria o PrismaClient contra produção e exigiria `MOODLE_TOKEN_ENC_KEY`).
 * Mantendo este arquivo livre de `@/` e com I/O injetado (cliente Moodle, banco,
 * decrypt, push, relógio), a orquestração inteira fica testável de forma
 * determinística, sem banco e sem chave de cifragem — o mesmo princípio que tornou
 * `client.ts` testável na Fase 2.
 *
 * `sync.ts` é o wrapper fino que liga as dependências reais (prisma, sendPushToUser,
 * decryptToken, wrappers de `./client`) e é o que os route handlers importam.
 */

import {
  MoodleError,
  MoodleApiError,
  MoodleTokenInvalidError,
} from "./client";
import {
  mapModulesToMaterials,
  mapModulesToActivities,
  type MappedMaterial,
  type MappedActivity,
} from "./content-core";

// ── Erros ────────────────────────────────────────────────────────────────────

/** Já existe um sync "running" para esta connection (lock atômico não concedido). */
export class SyncAlreadyRunningError extends Error {
  constructor(public connectionId: string) {
    super("Sync já em andamento para esta connection.");
    this.name = "SyncAlreadyRunningError";
  }
}

// ── AAD do token cifrado ───────────────────────────────────────────────────────

/**
 * Additional Authenticated Data que amarra o ciphertext do token a (userId, siteUrl).
 * O POST /connections cifra com este AAD e o sync decifra com o MESMO — qualquer
 * divergência faz `decryptToken` falhar na tag. Mantido aqui (módulo compartilhado,
 * `@/`-free) para garantir que os dois lados usem exatamente a mesma string.
 */
export function tokenAad(userId: string, siteUrl: string): string {
  return `moodle-token:${userId}:${siteUrl}`;
}

// ── Helpers puros de mapeamento ────────────────────────────────────────────────

export interface MappedCourse {
  moodleCourseId: number;
  shortName: string;
  fullName: string;
  category: string | null;
}

/** `core_enrol_get_users_courses` → linha de MoodleCourse. Null se sem id. */
export function mapCourse(raw: unknown): MappedCourse | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  if (c.id == null) return null;
  const shortName = typeof c.shortname === "string" ? c.shortname : "";
  const fullName =
    typeof c.fullname === "string"
      ? c.fullname
      : typeof c.displayname === "string"
        ? c.displayname
        : "";
  return {
    moodleCourseId: Number(c.id),
    shortName,
    fullName,
    category: c.category != null ? String(c.category) : null,
  };
}

export interface MappedTopic {
  moodleModuleId: string;
  name: string;
  position: number;
}

/**
 * `core_course_get_contents` (seções com módulos) → tópicos achatados na ordem do
 * Moodle. `moodleModuleId = "cm{course-module-id}"` é a chave de idempotência usada
 * tanto na importação quanto no re-sync, garantindo que os dois concordem. Módulos
 * sem id são pulados (seções/intro vazias).
 */
export function mapSectionsToTopics(sections: unknown): MappedTopic[] {
  const topics: MappedTopic[] = [];
  let position = 0;
  const list = Array.isArray(sections) ? sections : [];
  for (const section of list) {
    if (!section || typeof section !== "object") continue;
    const modules = (section as Record<string, unknown>).modules;
    if (!Array.isArray(modules)) continue;
    for (const m of modules) {
      if (!m || typeof m !== "object") continue;
      const mod = m as Record<string, unknown>;
      if (mod.id == null) continue;
      const name =
        typeof mod.name === "string" && mod.name.trim() ? mod.name : `Item ${mod.id}`;
      topics.push({ moodleModuleId: `cm${mod.id}`, name, position: position++ });
    }
  }
  return topics;
}

export interface MappedReminder {
  sourceType: string;
  sourceId: string;
  title: string;
  dueDate: string; // ISO 8601 — Reminder.dueDate é String? (campo legado)
  sourceUrl: string | null;
}

/**
 * Evento de calendário Moodle → dados de um Reminder de prazo.
 *
 * `sourceId` é a chave de deduplicação (combinada com userId+sourceType no
 * `@@unique`). Quando o evento referencia um módulo (`modulename`+`instance`), o
 * `sourceId` usa o `instance` (id estável do assignment/quiz), NÃO `event.id` — o
 * id do evento muda a cada ciclo do calendário, o instance não. Sem isso, o re-sync
 * duplicaria o lembrete a cada run.
 *
 * Retorna null se o evento não tem `timesort` (sem data não há prazo a lembrar).
 */
export function buildEventReminder(
  event: unknown,
  connectionId: string,
): MappedReminder | null {
  if (!event || typeof event !== "object") return null;
  const e = event as Record<string, unknown>;
  if (typeof e.timesort !== "number") return null;

  const course = (e.course && typeof e.course === "object" ? e.course : {}) as Record<
    string,
    unknown
  >;
  const shortname = typeof course.shortname === "string" ? course.shortname : "";
  const name = typeof e.name === "string" ? e.name : "Atividade";

  let sourceType: string;
  let sourceId: string;
  if (e.modulename && e.instance != null) {
    sourceType = `moodle_event:${e.modulename}`;
    sourceId = `${connectionId}:${e.instance}`;
  } else {
    sourceType = "moodle_event";
    sourceId = `${connectionId}:event:${e.id}`;
  }

  const title = shortname ? `Entrega: ${name} (${shortname})` : `Entrega: ${name}`;
  const dueDate = new Date(e.timesort * 1000).toISOString();
  const sourceUrl = typeof e.url === "string" ? e.url : null;

  return { sourceType, sourceId, title, dueDate, sourceUrl };
}

export interface ActivityReminderRow {
  type: string; // assignment|quiz
  title: string;
  dueDate: string | null; // ISO 8601 (ou null se sem prazo)
  moodleUrl: string | null;
  moodleInstanceId: number; // assign.id/quiz.id — casa com o instance do calendário
  courseShortName: string | null;
}

/**
 * CourseActivity (de disciplina IMPORTADA) → dados de um Reminder de prazo. É a FONTE
 * CANÔNICA dos prazos Moodle para cursos importados, substituindo o evento de calendário
 * (B-Reminder). `sourceType="moodle_activity:{type}"`; `sourceId="{connectionId}:{instance}"`
 * usa o MESMO `instance` do `moodle_event:*` correspondente — é o que permite o cleanup
 * casar e remover o duplicado sem precisar do course.id do evento.
 *
 * Retorna null sem `dueDate` ou se o prazo já passou (só materializa prazos FUTUROS, igual
 * ao calendário, que só traz `timesort >= agora`). dueDate sai ISO 8601 UTC.
 */
export function buildActivityReminder(
  a: ActivityReminderRow,
  connectionId: string,
  now: Date,
): MappedReminder | null {
  if (!a.dueDate) return null;
  const due = new Date(a.dueDate);
  if (Number.isNaN(due.getTime()) || due.getTime() <= now.getTime()) return null;

  const sourceType = `moodle_activity:${a.type}`;
  const sourceId = `${connectionId}:${a.moodleInstanceId}`;
  const verb = a.type === "quiz" ? "Prova" : "Entrega";
  const title = a.courseShortName ? `${verb}: ${a.title} (${a.courseShortName})` : `${verb}: ${a.title}`;
  return { sourceType, sourceId, title, dueDate: due.toISOString(), sourceUrl: a.moodleUrl };
}

/** `instance` (número) de um evento de calendário de módulo (assign/quiz), ou null. */
export function eventInstance(event: unknown): number | null {
  if (!event || typeof event !== "object") return null;
  const e = event as Record<string, unknown>;
  if (!e.modulename || e.instance == null) return null;
  const n = Number(e.instance);
  return Number.isFinite(n) ? n : null;
}

/** Extrai o array `events` do payload de `core_calendar_get_action_events_by_timesort`. */
export function parseCalendarEvents(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object" && Array.isArray((raw as Record<string, unknown>).events)) {
    return (raw as { events: unknown[] }).events;
  }
  return [];
}

/** Conta itens de nota em `gradereport_user_get_grade_items` (só contagem na v1). */
export function countGradeItems(raw: unknown): number {
  if (!raw || typeof raw !== "object") return 0;
  const usergrades = (raw as Record<string, unknown>).usergrades;
  if (!Array.isArray(usergrades)) return 0;
  let count = 0;
  for (const ug of usergrades) {
    const items = ug && typeof ug === "object" ? (ug as Record<string, unknown>).gradeitems : null;
    if (Array.isArray(items)) count += items.length;
  }
  return count;
}

/** Remove qualquer `wstoken=...` de uma mensagem antes de logar/persistir. */
function redact(s: string): string {
  return s.replace(/wstoken=[^&\s]*/gi, "wstoken=<redacted>");
}

/** Mensagem técnica sanitizada (sem token) + errorcode quando disponível. */
export function sanitizeError(err: unknown): { code: string | null; message: string } {
  if (err instanceof MoodleApiError || err instanceof MoodleTokenInvalidError) {
    return { code: err.errorcode, message: redact(err.message) };
  }
  if (err instanceof MoodleError) {
    return { code: err.name, message: redact(err.message) };
  }
  return {
    code: null,
    message: redact(err instanceof Error ? err.message : "Erro desconhecido"),
  };
}

// ── Status do run ──────────────────────────────────────────────────────────────

export type SyncStatus = "success" | "partial" | "failed" | "invalid_token";

interface RunFlags {
  anySuccess: boolean;
  anyFail: boolean;
  tokenInvalid: boolean;
}

export function classifyStatus(flags: RunFlags): SyncStatus {
  if (flags.tokenInvalid) return "invalid_token";
  if (flags.anyFail && flags.anySuccess) return "partial";
  if (flags.anyFail) return "failed";
  return "success";
}

// ── Interfaces de injeção ────────────────────────────────────────────────────

export interface MoodleApi {
  getUsersCourses(siteUrl: string, token: string, userid: number): Promise<unknown[]>;
  getCourseContents(siteUrl: string, token: string, courseid: number): Promise<unknown[]>;
  getCalendarEvents(siteUrl: string, token: string, timesortfrom: number): Promise<unknown>;
  getGradeItems(
    siteUrl: string,
    token: string,
    courseid: number,
    userid: number,
  ): Promise<unknown>;
}

export interface SyncConnectionRow {
  id: string;
  userId: string;
  siteUrl: string;
  moodleUserId: number;
  encryptedToken: string;
}

export interface ImportedCourseRow {
  id: string;
  moodleCourseId: number;
  studySubjectId: string;
}

export interface SyncLogInput {
  connectionId: string;
  trigger: string;
  status: SyncStatus;
  coursesUpserted: number;
  remindersCreated: number;
  errorMessage: string | null;
  durationMs: number;
}

/**
 * Interface estreita do banco — cada método mapeia 1:1 para um trecho curto de
 * Prisma no wrapper real (`sync.ts`). Mantida semântica (não Prisma-shaped) para
 * que o fake de teste seja simples e o lock atômico seja explícito.
 */
export interface SyncDb {
  /**
   * Lock atômico de "running": só concede se o status atual != "running".
   * Retorna true se conseguiu o lock. No real = updateMany com count > 0.
   */
  acquireLock(connectionId: string): Promise<boolean>;
  /** Atualização final do status (sempre roda no finally). */
  finalizeStatus(
    connectionId: string,
    data: { lastSyncStatus: SyncStatus; lastSyncError: string | null; lastSyncAt: Date },
  ): Promise<void>;
  getConnection(connectionId: string): Promise<SyncConnectionRow | null>;
  /** Ids de connections sincronizáveis (lastSyncStatus != "invalid_token"). */
  listSyncableConnectionIds(): Promise<string[]>;
  /** Upsert por (connectionId, moodleCourseId). */
  upsertCourse(connectionId: string, course: MappedCourse, now: Date): Promise<void>;
  /** Cursos já importados (studySubjectId != null) desta connection. */
  listImportedCourses(connectionId: string): Promise<ImportedCourseRow[]>;
  /**
   * CourseActivity das disciplinas importadas desta connection — fonte canônica dos
   * prazos (B-Reminder). Usada tanto para materializar `moodle_activity:*` quanto para
   * coletar os `instance` cobertos (o calendário pula esses, evitando duplicata).
   */
  listActivitiesForReminders(connectionId: string): Promise<ActivityReminderRow[]>;
  /**
   * Upsert idempotente de materiais por (subjectId, sourceKey). Incremental: NÃO
   * toca nos campos de IA (aiStatus/aiSummary/aiDocType/contentHash), controlados
   * pelo pipeline da Etapa 2. Retorna quantos materiais foram processados.
   */
  syncMaterials(
    subjectId: string,
    connectionId: string,
    moodleCourseId: number,
    materials: MappedMaterial[],
  ): Promise<number>;
  /**
   * Upsert idempotente de atividades por (subjectId, type, moodleInstanceId). NÃO
   * toca em description/submissionStatus (enrich/estado, à parte). Retorna o nº processado.
   */
  syncActivities(
    subjectId: string,
    connectionId: string,
    moodleCourseId: number,
    activities: MappedActivity[],
  ): Promise<number>;
  /**
   * Marca o curso como estruturado após o upsert de material/activity do resync
   * (contentSyncStatus="ready" + contentSyncedAt). `moodleCourseRowId` é o id da
   * linha MoodleCourse (ImportedCourseRow.id), não o moodleCourseId numérico.
   */
  markContentSynced(moodleCourseRowId: string, now: Date): Promise<void>;
  /** Retorna o id do Reminder existente por (userId, sourceType, sourceId), ou null. */
  findReminder(
    userId: string,
    sourceType: string,
    sourceId: string,
  ): Promise<{ id: string } | null>;
  createReminder(userId: string, r: MappedReminder): Promise<void>;
  updateReminder(userId: string, r: MappedReminder): Promise<void>;
  /** Reminders de prazo Moodle vivos (não soft-deleted) desta connection. */
  listMoodleEventReminders(
    userId: string,
    connectionId: string,
  ): Promise<Array<{ id: string; sourceId: string }>>;
  /** Soft delete: deletedAt + resolved (NUNCA hard delete — preserva histórico). */
  softDeleteReminder(id: string, now: Date): Promise<void>;
  createSyncLog(input: SyncLogInput): Promise<void>;
}

export interface SyncDeps {
  db: SyncDb;
  moodle: MoodleApi;
  decrypt: (stored: string, aad?: string) => string;
  push: (
    userId: string,
    payload: { title: string; body: string; data: Record<string, string> },
  ) => Promise<void>;
  now: () => Date;
  /**
   * Materialização automática de Reminder de prazo (moodle_activity:* e moodle_event:*).
   * DESLIGADA em produção desde a Fase opt-in: os prazos só viram Reminder/Event/Task
   * quando o aluno seleciona (POST .../activities/schedule). Default `false`. Mantido
   * como flag (em vez de remover o código) para reversibilidade e para os testes do
   * núcleo continuarem exercendo a lógica de dedup/cleanup passando `true`.
   */
  materializeReminders?: boolean;
}

export interface SyncResult {
  connectionId: string;
  status: SyncStatus;
  coursesUpserted: number;
  materialsUpserted: number;
  activitiesUpserted: number;
  remindersCreated: number;
  remindersUpdated: number;
  remindersSoftDeleted: number;
  gradeItemsCount: number;
  errorCode: string | null;
  errorMessage: string | null;
  durationMs: number;
}

// Janela de prazos lida do calendário: a partir de agora (não traz prazos vencidos).
const CALENDAR_FROM_OFFSET_MS = 0;

/**
 * Sincroniza UMA connection. Idempotente: re-rodar com o mesmo estado do Moodle não
 * duplica cursos nem reminders. As 4 chamadas REST são independentes (uma falhar não
 * para as outras) EXCETO token inválido, que aborta imediatamente as subsequentes.
 *
 * @throws SyncAlreadyRunningError se outra execução já segura o lock.
 */
export async function runSyncConnection(
  connectionId: string,
  trigger: string,
  deps: SyncDeps,
): Promise<SyncResult> {
  const { db, moodle, decrypt, push, now } = deps;
  const materializeReminders = deps.materializeReminders ?? false;

  const locked = await db.acquireLock(connectionId);
  if (!locked) throw new SyncAlreadyRunningError(connectionId);

  const startedAt = now();
  const flags: RunFlags = { anySuccess: false, anyFail: false, tokenInvalid: false };
  let firstError: unknown = null;

  let coursesUpserted = 0;
  let materialsUpserted = 0;
  let activitiesUpserted = 0;
  let remindersCreated = 0;
  let remindersUpdated = 0;
  let remindersSoftDeleted = 0;
  let gradeItemsCount = 0;

  let status: SyncStatus = "failed";

  try {
    const connection = await db.getConnection(connectionId);
    if (!connection) {
      // Connection sumiu entre o lock e a leitura — nada a fazer.
      flags.anyFail = true;
      firstError = new MoodleError("Connection não encontrada.");
    } else {
      const token = decrypt(
        connection.encryptedToken,
        tokenAad(connection.userId, connection.siteUrl),
      );
      const { siteUrl, userId, moodleUserId } = connection;

      // Roda um passo isolado. Pula se um token inválido já foi detectado.
      const step = async (fn: () => Promise<void>): Promise<void> => {
        if (flags.tokenInvalid) return;
        try {
          await fn();
          flags.anySuccess = true;
        } catch (err) {
          if (err instanceof MoodleTokenInvalidError) {
            flags.tokenInvalid = true;
            firstError ??= err;
            return;
          }
          flags.anyFail = true;
          firstError ??= err;
        }
      };

      // a. Cursos matriculados → upsert MoodleCourse.
      await step(async () => {
        const raw = await moodle.getUsersCourses(siteUrl, token, moodleUserId);
        for (const item of raw) {
          const mapped = mapCourse(item);
          if (mapped) {
            await db.upsertCourse(connectionId, mapped, now());
            coursesUpserted++;
          }
        }
      });

      // b. Conteúdo dos cursos JÁ importados → upsert CourseMaterial/CourseActivity
      //    (estruturação por modname). Incremental e idempotente: re-rodar não duplica
      //    (upsert por sourceKey / (type, moodleInstanceId)); prazos vêm de dates[].
      //    StudyTopic não recebe mais conteúdo Moodle (topic-sync aposentado).
      await step(async () => {
        const imported = await db.listImportedCourses(connectionId);
        for (const course of imported) {
          const sections = await moodle.getCourseContents(
            siteUrl,
            token,
            course.moodleCourseId,
          );
          const materials = mapModulesToMaterials(sections);
          const activities = mapModulesToActivities(sections);
          materialsUpserted += await db.syncMaterials(
            course.studySubjectId,
            connectionId,
            course.moodleCourseId,
            materials,
          );
          activitiesUpserted += await db.syncActivities(
            course.studySubjectId,
            connectionId,
            course.moodleCourseId,
            activities,
          );
          await db.markContentSynced(course.id, now());
        }
      });

      // b2. CourseActivity (disciplinas importadas) → Reminder de prazo. FONTE CANÔNICA
      //     (B-Reminder): substitui o moodle_event:* do calendário para cursos importados.
      //     Coleta os `instance` cobertos p/ o calendário pular o duplicado.
      const coveredInstances = new Set<number>();
      await step(async () => {
        const activities = await db.listActivitiesForReminders(connectionId);
        for (const a of activities) {
          // SEMPRE coletado (mesmo com materialização off): o calendário usa isto p/ pular
          // o evento duplicado da mesma atividade, evitando moodle_event:* redundante.
          coveredInstances.add(a.moodleInstanceId);
          if (!materializeReminders) continue; // opt-in: prazo só vira Reminder via schedule
          const reminder = buildActivityReminder(a, connectionId, now());
          if (!reminder) continue; // sem prazo ou já vencido
          const existing = await db.findReminder(userId, reminder.sourceType, reminder.sourceId);
          if (existing) {
            await db.updateReminder(userId, reminder);
            remindersUpdated++;
          } else {
            await db.createReminder(userId, reminder);
            remindersCreated++;
          }
        }
      });

      // c. Calendário → upsert Reminder de prazo de cursos NÃO importados + cleanup.
      //    Eventos de cursos importados (instance coberto por moodle_activity:*) são
      //    PULADOS: não entram em `seenSourceIds`, então o cleanup abaixo soft-deleta o
      //    moodle_event:* órfão correspondente (migração sem duplicar na "Hoje").
      //    DESLIGADO no modo opt-in: nenhum moodle_event:* novo é criado e os Reminder
      //    residuais existentes são PRESERVADOS (não chamamos o cleanup que os soft-deletaria).
      if (materializeReminders) {
        let calendarSucceeded = false;
        const seenSourceIds = new Set<string>();
        await step(async () => {
          const from = Math.floor((now().getTime() + CALENDAR_FROM_OFFSET_MS) / 1000);
          const raw = await moodle.getCalendarEvents(siteUrl, token, from);
          for (const event of parseCalendarEvents(raw)) {
            const reminder = buildEventReminder(event, connectionId);
            if (!reminder) continue;
            const inst = eventInstance(event);
            if (inst != null && coveredInstances.has(inst)) continue; // coberto por moodle_activity
            seenSourceIds.add(reminder.sourceId);
            const existing = await db.findReminder(userId, reminder.sourceType, reminder.sourceId);
            if (existing) {
              await db.updateReminder(userId, reminder);
              remindersUpdated++;
            } else {
              await db.createReminder(userId, reminder);
              remindersCreated++;
            }
          }
          calendarSucceeded = true;
        });

        // Cleanup de órfãos: só se o calendário sucedeu (senão a ausência é falsa).
        if (calendarSucceeded) {
          const live = await db.listMoodleEventReminders(userId, connectionId);
          for (const r of live) {
            if (!seenSourceIds.has(r.sourceId)) {
              await db.softDeleteReminder(r.id, now());
              remindersSoftDeleted++;
            }
          }
        }
      }

      // d. Notas → só contagem (sem tabela na v1).
      await step(async () => {
        const imported = await db.listImportedCourses(connectionId);
        for (const course of imported) {
          const raw = await moodle.getGradeItems(siteUrl, token, course.moodleCourseId, moodleUserId);
          gradeItemsCount += countGradeItems(raw);
        }
      });

      // Push agrupado: 1 por run, só se houve prazo NOVO.
      if (remindersCreated > 0) {
        const n = remindersCreated;
        await push(userId, {
          title: `${n} prazo${n > 1 ? "s" : ""} novo${n > 1 ? "s" : ""} no Moodle`,
          body: "Toque para ver",
          data: { kind: "moodle_sync", connectionId },
        }).catch(() => {});
      }
    }

    status = classifyStatus(flags);
  } catch (unexpected) {
    flags.anyFail = true;
    firstError ??= unexpected;
    status = classifyStatus(flags);
  } finally {
    const finishedAt = now();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const sanitized = firstError ? sanitizeError(firstError) : null;

    // Log primeiro (best-effort), depois o status — garantido pelo finally.
    await db
      .createSyncLog({
        connectionId,
        trigger,
        status,
        coursesUpserted,
        remindersCreated,
        errorMessage: sanitized?.message ?? null,
        durationMs,
      })
      .catch(() => {});

    await db.finalizeStatus(connectionId, {
      lastSyncStatus: status,
      lastSyncError: sanitized?.message ?? null,
      lastSyncAt: finishedAt,
    });
  }

  const sanitized = firstError ? sanitizeError(firstError) : null;
  const durationMs = now().getTime() - startedAt.getTime();
  return {
    connectionId,
    status,
    coursesUpserted,
    materialsUpserted,
    activitiesUpserted,
    remindersCreated,
    remindersUpdated,
    remindersSoftDeleted,
    gradeItemsCount,
    errorCode: sanitized?.code ?? null,
    errorMessage: sanitized?.message ?? null,
    durationMs,
  };
}

export interface SyncAllResult {
  totalConnections: number;
  success: number;
  failed: number;
  partial: number;
  invalidToken: number;
  skippedRunning: number;
}

const MOODLE_SYNC_CONCURRENCY = 5;

/**
 * Sincroniza todas as connections sincronizáveis, em chunks de
 * {@link MOODLE_SYNC_CONCURRENCY} (Promise.allSettled dentro do chunk, sequencial
 * entre chunks — não dispara milhares de requests simultâneos contra Moodles
 * externos). SyncAlreadyRunningError numa connection conta como skipped e não para
 * o batch.
 */
export async function runSyncAllConnections(deps: SyncDeps): Promise<SyncAllResult> {
  const ids = await deps.db.listSyncableConnectionIds();
  const result: SyncAllResult = {
    totalConnections: ids.length,
    success: 0,
    failed: 0,
    partial: 0,
    invalidToken: 0,
    skippedRunning: 0,
  };

  for (let i = 0; i < ids.length; i += MOODLE_SYNC_CONCURRENCY) {
    const chunk = ids.slice(i, i + MOODLE_SYNC_CONCURRENCY);
    const settled = await Promise.allSettled(
      chunk.map((id) => runSyncConnection(id, "cron", deps)),
    );
    for (const s of settled) {
      if (s.status === "rejected") {
        if (s.reason instanceof SyncAlreadyRunningError) result.skippedRunning++;
        else result.failed++; // erro inesperado (ex.: banco indisponível)
        continue;
      }
      switch (s.value.status) {
        case "success":
          result.success++;
          break;
        case "partial":
          result.partial++;
          break;
        case "failed":
          result.failed++;
          break;
        case "invalid_token":
          result.invalidToken++;
          break;
      }
    }
  }

  return result;
}
