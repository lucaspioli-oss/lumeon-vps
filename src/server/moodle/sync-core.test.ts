import { test } from "node:test";
import assert from "node:assert/strict";
import {
  runSyncConnection,
  runSyncAllConnections,
  SyncAlreadyRunningError,
  buildEventReminder,
  buildActivityReminder,
  eventInstance,
  mapSectionsToTopics,
  mapCourse,
  classifyStatus,
  parseCalendarEvents,
  countGradeItems,
  sanitizeError,
  tokenAad,
  type SyncDeps,
  type SyncDb,
  type MoodleApi,
  type MappedCourse,
  type MappedReminder,
  type ActivityReminderRow,
  type SyncConnectionRow,
  type ImportedCourseRow,
  type SyncLogInput,
} from "./sync-core";
import { MoodleApiError, MoodleTokenInvalidError } from "./client";
import { type MappedMaterial, type MappedActivity } from "./content-core";

const CONN = "conn1";
const USER = "u1";
const SITE = "https://moodle.example.edu";

// ── Fakes (sem Prisma, sem rede, sem chave de cifragem) ──────────────────────

interface CourseRow {
  connectionId: string;
  moodleCourseId: number;
  shortName: string;
  fullName: string;
  category: string | null;
  studySubjectId: string | null;
}
interface ReminderRow {
  id: string;
  userId: string;
  sourceType: string;
  sourceId: string;
  title: string;
  dueDate: string;
  deletedAt: Date | null;
  resolved: boolean;
}

class FakeDb implements SyncDb {
  status = new Map<string, string>();
  connections = new Map<string, SyncConnectionRow>();
  courses = new Map<string, CourseRow>(); // key = `${connectionId}:${moodleCourseId}`
  materialsBySubject = new Map<string, Map<string, MappedMaterial>>(); // subjectId -> sourceKey -> material
  activitiesBySubject = new Map<string, Map<string, MappedActivity>>(); // subjectId -> "type:instance" -> activity
  reminders = new Map<string, ReminderRow>(); // key = `${userId}:${sourceType}:${sourceId}`
  logs: SyncLogInput[] = [];
  private seq = 0;

  seedConnection(c: SyncConnectionRow) {
    this.connections.set(c.id, c);
    this.status.set(c.id, "never");
  }
  seedImportedCourse(connectionId: string, moodleCourseId: number, studySubjectId: string) {
    this.courses.set(`${connectionId}:${moodleCourseId}`, {
      connectionId,
      moodleCourseId,
      shortName: "seed",
      fullName: "seed",
      category: null,
      studySubjectId,
    });
  }

  async acquireLock(id: string) {
    if ((this.status.get(id) ?? "never") === "running") return false;
    this.status.set(id, "running");
    return true;
  }
  async finalizeStatus(id: string, data: { lastSyncStatus: string }) {
    this.status.set(id, data.lastSyncStatus);
  }
  async getConnection(id: string) {
    return this.connections.get(id) ?? null;
  }
  async listSyncableConnectionIds() {
    return [...this.connections.keys()].filter((id) => this.status.get(id) !== "invalid_token");
  }
  async upsertCourse(connectionId: string, course: MappedCourse) {
    const key = `${connectionId}:${course.moodleCourseId}`;
    const prev = this.courses.get(key);
    this.courses.set(key, {
      connectionId,
      moodleCourseId: course.moodleCourseId,
      shortName: course.shortName,
      fullName: course.fullName,
      category: course.category,
      studySubjectId: prev?.studySubjectId ?? null, // upsert NÃO mexe na ponte
    });
  }
  async listImportedCourses(connectionId: string): Promise<ImportedCourseRow[]> {
    return [...this.courses.values()]
      .filter((c) => c.connectionId === connectionId && c.studySubjectId)
      .map((c) => ({ id: `mc-${c.moodleCourseId}`, moodleCourseId: c.moodleCourseId, studySubjectId: c.studySubjectId as string }));
  }
  async listActivitiesForReminders(connectionId: string): Promise<ActivityReminderRow[]> {
    // subjectId → shortName dos cursos importados desta connection
    const subjShort = new Map<string, string>();
    for (const c of this.courses.values()) {
      if (c.connectionId === connectionId && c.studySubjectId) subjShort.set(c.studySubjectId, c.shortName);
    }
    const out: ActivityReminderRow[] = [];
    for (const [subjectId, acts] of this.activitiesBySubject) {
      if (!subjShort.has(subjectId)) continue; // só disciplinas importadas desta connection
      for (const a of acts.values()) {
        out.push({
          type: a.type,
          title: a.title,
          dueDate: a.dueDate,
          moodleUrl: a.moodleUrl,
          moodleInstanceId: a.moodleInstanceId,
          courseShortName: subjShort.get(subjectId) ?? null,
        });
      }
    }
    return out;
  }
  async syncMaterials(
    subjectId: string,
    _connectionId: string,
    _moodleCourseId: number,
    materials: MappedMaterial[],
  ) {
    const m = this.materialsBySubject.get(subjectId) ?? new Map<string, MappedMaterial>();
    for (const x of materials) m.set(x.sourceKey, x);
    this.materialsBySubject.set(subjectId, m);
    return materials.length;
  }
  async syncActivities(
    subjectId: string,
    _connectionId: string,
    _moodleCourseId: number,
    activities: MappedActivity[],
  ) {
    const m = this.activitiesBySubject.get(subjectId) ?? new Map<string, MappedActivity>();
    for (const x of activities) m.set(`${x.type}:${x.moodleInstanceId}`, x);
    this.activitiesBySubject.set(subjectId, m);
    return activities.length;
  }
  contentSynced = new Set<string>();
  async markContentSynced(moodleCourseRowId: string, _now: Date) {
    this.contentSynced.add(moodleCourseRowId);
  }
  async findReminder(userId: string, sourceType: string, sourceId: string) {
    const r = this.reminders.get(`${userId}:${sourceType}:${sourceId}`);
    return r ? { id: r.id } : null;
  }
  async createReminder(userId: string, r: MappedReminder) {
    const id = `r${++this.seq}`;
    this.reminders.set(`${userId}:${r.sourceType}:${r.sourceId}`, {
      id,
      userId,
      sourceType: r.sourceType,
      sourceId: r.sourceId,
      title: r.title,
      dueDate: r.dueDate,
      deletedAt: null,
      resolved: false,
    });
  }
  async updateReminder(userId: string, r: MappedReminder) {
    const key = `${userId}:${r.sourceType}:${r.sourceId}`;
    const prev = this.reminders.get(key);
    if (!prev) return;
    prev.title = r.title;
    prev.dueDate = r.dueDate;
    prev.deletedAt = null; // reativa prazo que reapareceu
  }
  async listMoodleEventReminders(userId: string, connectionId: string) {
    return [...this.reminders.values()]
      .filter(
        (r) =>
          r.userId === userId &&
          r.sourceType.startsWith("moodle_event") &&
          r.sourceId.startsWith(`${connectionId}:`) &&
          r.deletedAt === null,
      )
      .map((r) => ({ id: r.id, sourceId: r.sourceId }));
  }
  async softDeleteReminder(id: string, now: Date) {
    for (const r of this.reminders.values()) {
      if (r.id === id) {
        r.deletedAt = now;
        r.resolved = true;
      }
    }
  }
  async createSyncLog(input: SyncLogInput) {
    this.logs.push(input);
  }
}

class FakeMoodle implements MoodleApi {
  calls = { courses: 0, contents: 0, calendar: 0, grades: 0 };
  coursesData: unknown[] = [];
  contentsData: unknown[] = [];
  calendarData: unknown = { events: [] };
  gradesData: unknown = {};
  throwOn: Partial<Record<"courses" | "contents" | "calendar" | "grades", Error>> = {};

  async getUsersCourses() {
    this.calls.courses++;
    if (this.throwOn.courses) throw this.throwOn.courses;
    return this.coursesData;
  }
  async getCourseContents() {
    this.calls.contents++;
    if (this.throwOn.contents) throw this.throwOn.contents;
    return this.contentsData;
  }
  async getCalendarEvents() {
    this.calls.calendar++;
    if (this.throwOn.calendar) throw this.throwOn.calendar;
    return this.calendarData;
  }
  async getGradeItems() {
    this.calls.grades++;
    if (this.throwOn.grades) throw this.throwOn.grades;
    return this.gradesData;
  }
}

function makeDeps(db: FakeDb, moodle: FakeMoodle, pushes: unknown[] = []): SyncDeps {
  return {
    db,
    moodle,
    decrypt: () => "decrypted-token",
    push: async (userId, payload) => {
      pushes.push({ userId, ...payload });
    },
    now: () => new Date(),
    // Os testes deste núcleo exercem a lógica de materialização/dedup/cleanup → `true`.
    // Produção roda com `false` (opt-in); coberto pelo teste dedicado abaixo.
    materializeReminders: true,
  };
}

function freshSetup() {
  const db = new FakeDb();
  db.seedConnection({ id: CONN, userId: USER, siteUrl: SITE, moodleUserId: 7, encryptedToken: "enc" });
  const moodle = new FakeMoodle();
  return { db, moodle };
}

const assignEvent = (id: number, instance: number) => ({
  id,
  modulename: "assign",
  instance,
  name: `Trabalho ${instance}`,
  course: { shortname: "CALC1" },
  timesort: 1_750_000_000,
  url: "https://moodle.example.edu/mod/assign/view.php?id=1",
});

// ── Helpers puros ────────────────────────────────────────────────────────────

test("buildEventReminder: assignment usa instance no sourceId (estável)", () => {
  const r = buildEventReminder(assignEvent(100, 42), CONN);
  assert.ok(r);
  assert.equal(r.sourceType, "moodle_event:assign");
  assert.equal(r.sourceId, `${CONN}:42`);
  assert.equal(r.title, "Entrega: Trabalho 42 (CALC1)");
  assert.equal(r.dueDate, new Date(1_750_000_000 * 1000).toISOString());
  assert.equal(r.sourceUrl, "https://moodle.example.edu/mod/assign/view.php?id=1");
});

test("buildEventReminder: evento sem módulo cai no fallback event:{id}", () => {
  const r = buildEventReminder({ id: 5, name: "Manual", course: {}, timesort: 123 }, CONN);
  assert.ok(r);
  assert.equal(r.sourceType, "moodle_event");
  assert.equal(r.sourceId, `${CONN}:event:5`);
});

test("buildEventReminder: sem timesort → null", () => {
  assert.equal(buildEventReminder({ id: 1, name: "x" }, CONN), null);
});

// ── B-Reminder: CourseActivity → moodle_activity ──────────────────────────────

const futureIso = () => new Date(Date.now() + 86_400_000).toISOString();
const pastIso = () => new Date(Date.now() - 86_400_000).toISOString();

const activityRow = (over: Partial<ActivityReminderRow> = {}): ActivityReminderRow => ({
  type: "assignment",
  title: "Trabalho 42",
  dueDate: futureIso(),
  moodleUrl: "https://moodle.example.edu/mod/assign/view.php?id=1",
  moodleInstanceId: 42,
  courseShortName: "PERF",
  ...over,
});

test("buildActivityReminder: assignment futuro → moodle_activity, instance no sourceId", () => {
  const now = new Date();
  const r = buildActivityReminder(activityRow(), CONN, now);
  assert.ok(r);
  assert.equal(r.sourceType, "moodle_activity:assignment");
  assert.equal(r.sourceId, `${CONN}:42`);
  assert.equal(r.title, "Entrega: Trabalho 42 (PERF)");
  assert.equal(r.sourceUrl, "https://moodle.example.edu/mod/assign/view.php?id=1");
});

test("buildActivityReminder: quiz vira 'Prova:'", () => {
  const r = buildActivityReminder(activityRow({ type: "quiz", title: "P1" }), CONN, new Date());
  assert.equal(r?.sourceType, "moodle_activity:quiz");
  assert.match(r!.title, /^Prova: P1/);
});

test("buildActivityReminder: prazo vencido ou ausente → null", () => {
  assert.equal(buildActivityReminder(activityRow({ dueDate: pastIso() }), CONN, new Date()), null);
  assert.equal(buildActivityReminder(activityRow({ dueDate: null }), CONN, new Date()), null);
});

test("eventInstance: evento de módulo → number; sem módulo → null", () => {
  assert.equal(eventInstance({ modulename: "assign", instance: 42 }), 42);
  assert.equal(eventInstance({ id: 5, name: "manual" }), null);
  assert.equal(eventInstance("x"), null);
});

test("B-Reminder e2e: CourseActivity→moodle_activity, cleanup remove moodle_event dup, mantém não-importado e manual", async () => {
  const { db, moodle } = freshSetup();
  db.seedImportedCourse(CONN, 10, "subjY");
  // Atividade futura (instance 42) na disciplina importada.
  db.activitiesBySubject.set(
    "subjY",
    new Map([
      [
        "assignment:42",
        {
          moodleModuleId: "cm1",
          moodleInstanceId: 42,
          type: "assignment",
          title: "Trabalho 42",
          sectionName: null,
          sectionPos: 0,
          openDate: null,
          dueDate: futureIso(),
          closeDate: null,
          moodleUrl: "https://moodle.example.edu/mod/assign/view.php?id=1",
        },
      ],
    ]),
  );
  // moodle_event:* duplicado pré-existente p/ o MESMO instance 42 (a migrar).
  await db.createReminder(USER, {
    sourceType: "moodle_event:assign",
    sourceId: `${CONN}:42`,
    title: "Entrega: antigo",
    dueDate: futureIso(),
    sourceUrl: null,
  });
  // moodle_event:* de curso NÃO importado (instance 99) — deve permanecer.
  await db.createReminder(USER, {
    sourceType: "moodle_event:assign",
    sourceId: `${CONN}:99`,
    title: "Entrega: outro",
    dueDate: futureIso(),
    sourceUrl: null,
  });
  // Reminder manual — intocável.
  await db.createReminder(USER, {
    sourceType: "manual",
    sourceId: "x",
    title: "Comprar caderno",
    dueDate: futureIso(),
    sourceUrl: null,
  });
  // Calendário traz os dois eventos (42 importado→pulado; 99 não importado→mantido).
  moodle.calendarData = { events: [assignEvent(500, 42), assignEvent(501, 99)] };

  const res = await runSyncConnection(CONN, "manual", makeDeps(db, moodle));
  assert.equal(res.status, "success");

  const get = (st: string, sid: string) => db.reminders.get(`${USER}:${st}:${sid}`);
  // moodle_activity criado a partir da CourseActivity
  assert.ok(get("moodle_activity:assignment", `${CONN}:42`), "criou moodle_activity:assignment");
  // moodle_event:42 (coberto) soft-deletado
  assert.ok(get("moodle_event:assign", `${CONN}:42`)?.deletedAt != null, "moodle_event 42 soft-deletado");
  // moodle_event:99 (não importado) vivo
  assert.equal(get("moodle_event:assign", `${CONN}:99`)?.deletedAt, null, "moodle_event 99 mantido");
  // manual intocado
  assert.equal(get("manual", "x")?.deletedAt, null, "manual intocado");
});

test("opt-in (materializeReminders off): sync NÃO cria moodle_activity nem soft-deleta residuais", async () => {
  const { db, moodle } = freshSetup();
  db.seedImportedCourse(CONN, 10, "subjY");
  db.activitiesBySubject.set(
    "subjY",
    new Map([
      [
        "assignment:42",
        {
          moodleModuleId: "cm1",
          moodleInstanceId: 42,
          type: "assignment",
          title: "Trabalho 42",
          sectionName: null,
          sectionPos: 0,
          openDate: null,
          dueDate: futureIso(),
          closeDate: null,
          moodleUrl: "https://moodle.example.edu/mod/assign/view.php?id=1",
        },
      ],
    ]),
  );
  // Reminder residual pré-existente (decisão: PRESERVAR, não soft-deletar).
  await db.createReminder(USER, {
    sourceType: "moodle_event:assign",
    sourceId: `${CONN}:99`,
    title: "Entrega: residual",
    dueDate: futureIso(),
    sourceUrl: null,
  });
  moodle.coursesData = [{ id: 10, shortname: "C", fullname: "Curso" }];
  moodle.calendarData = { events: [assignEvent(500, 42), assignEvent(501, 99)] };

  const deps: SyncDeps = { ...makeDeps(db, moodle), materializeReminders: false };
  const res = await runSyncConnection(CONN, "manual", deps);
  assert.equal(res.status, "success");

  // Nenhuma materialização automática de prazo; residuais preservados.
  assert.equal(res.remindersCreated, 0, "não cria reminder no opt-in");
  assert.equal(res.remindersUpdated, 0, "não atualiza reminder no opt-in");
  assert.equal(res.remindersSoftDeleted, 0, "não soft-deleta — preserva residuais");
  const get = (st: string, sid: string) => db.reminders.get(`${USER}:${st}:${sid}`);
  assert.equal(get("moodle_activity:assignment", `${CONN}:42`), undefined, "sem moodle_activity novo");
  assert.equal(get("moodle_event:assign", `${CONN}:99`)?.deletedAt, null, "residual preservado");
  // Cursos/conteúdo seguem sincronizados (passos a/b intactos).
  assert.ok(res.coursesUpserted > 0, "cursos ainda são upserted");
});

test("B-Reminder e2e: re-sync não duplica o moodle_activity (upsert)", async () => {
  const { db, moodle } = freshSetup();
  db.seedImportedCourse(CONN, 10, "subjY");
  db.activitiesBySubject.set(
    "subjY",
    new Map([
      [
        "assignment:42",
        {
          moodleModuleId: "cm1",
          moodleInstanceId: 42,
          type: "assignment",
          title: "Trabalho 42",
          sectionName: null,
          sectionPos: 0,
          openDate: null,
          dueDate: futureIso(),
          closeDate: null,
          moodleUrl: null,
        },
      ],
    ]),
  );
  await runSyncConnection(CONN, "manual", makeDeps(db, moodle));
  await runSyncConnection(CONN, "manual", makeDeps(db, moodle));
  const matching = [...db.reminders.values()].filter(
    (r) => r.sourceType === "moodle_activity:assignment" && r.sourceId === `${CONN}:42`,
  );
  assert.equal(matching.length, 1, "não duplica no re-sync");
});

test("mapSectionsToTopics: achata módulos com cm{id} e position incremental", () => {
  const sections = [
    { id: 1, name: "Sem 1", modules: [{ id: 11, name: "Aula 1" }, { id: 12, name: "Aula 2" }] },
    { id: 2, name: "Sem 2", modules: [{ id: 21, name: "Aula 3" }] },
    { id: 3, name: "Vazia", modules: [] },
  ];
  const topics = mapSectionsToTopics(sections);
  assert.deepEqual(
    topics,
    [
      { moodleModuleId: "cm11", name: "Aula 1", position: 0 },
      { moodleModuleId: "cm12", name: "Aula 2", position: 1 },
      { moodleModuleId: "cm21", name: "Aula 3", position: 2 },
    ],
  );
});

test("mapCourse: mapeia campos lowercase do Moodle → colunas camelCase", () => {
  assert.deepEqual(mapCourse({ id: 10, shortname: "C10", fullname: "Cálculo I", category: 3 }), {
    moodleCourseId: 10,
    shortName: "C10",
    fullName: "Cálculo I",
    category: "3",
  });
  assert.equal(mapCourse({ shortname: "x" }), null);
});

test("classifyStatus: combinações", () => {
  assert.equal(classifyStatus({ anySuccess: true, anyFail: false, tokenInvalid: false }), "success");
  assert.equal(classifyStatus({ anySuccess: true, anyFail: true, tokenInvalid: false }), "partial");
  assert.equal(classifyStatus({ anySuccess: false, anyFail: true, tokenInvalid: false }), "failed");
  assert.equal(classifyStatus({ anySuccess: true, anyFail: true, tokenInvalid: true }), "invalid_token");
});

test("parseCalendarEvents / countGradeItems", () => {
  assert.deepEqual(parseCalendarEvents({ events: [{ id: 1 }] }), [{ id: 1 }]);
  assert.deepEqual(parseCalendarEvents([{ id: 2 }]), [{ id: 2 }]);
  assert.deepEqual(parseCalendarEvents({ foo: 1 }), []);
  assert.equal(countGradeItems({ usergrades: [{ gradeitems: [1, 2, 3] }, { gradeitems: [4] }] }), 4);
});

test("sanitizeError: redige wstoken e extrai errorcode", () => {
  const out = sanitizeError(new MoodleApiError("invalidparameter", "falhou wstoken=abc123&x=1"));
  assert.equal(out.code, "invalidparameter");
  assert.match(out.message, /wstoken=<redacted>/);
  assert.doesNotMatch(out.message, /abc123/);
});

test("tokenAad: determinístico e amarrado a (user, site)", () => {
  assert.equal(tokenAad(USER, SITE), `moodle-token:${USER}:${SITE}`);
});

// ── Orquestrador: idempotência ───────────────────────────────────────────────

test("syncConnection idempotente: 2 runs não duplicam MoodleCourse nem Reminder", async () => {
  const { db, moodle } = freshSetup();
  db.seedImportedCourse(CONN, 10, "subj1"); // curso 10 já importado → sync de tópicos
  moodle.coursesData = [
    { id: 10, shortname: "C10", fullname: "Curso 10", category: 1 },
    { id: 11, shortname: "C11", fullname: "Curso 11", category: 2 },
  ];
  moodle.contentsData = [{ id: 1, modules: [{ id: 11, name: "Aula" }, { id: 12, name: "Aula 2" }] }];
  moodle.calendarData = { events: [assignEvent(100, 42), assignEvent(200, 43)] };
  const pushes: unknown[] = [];
  const deps = makeDeps(db, moodle, pushes);

  const run1 = await runSyncConnection(CONN, "manual", deps);
  assert.equal(run1.status, "success");
  assert.equal(run1.coursesUpserted, 2);
  assert.equal(run1.remindersCreated, 2);
  assert.equal(run1.remindersUpdated, 0);
  assert.equal(db.courses.size, 2);
  assert.equal(db.reminders.size, 2);
  assert.equal(pushes.length, 1, "1 push agrupado quando há prazos novos");

  const run2 = await runSyncConnection(CONN, "manual", deps);
  assert.equal(run2.status, "success");
  assert.equal(run2.coursesUpserted, 2);
  assert.equal(run2.remindersCreated, 0, "nenhum prazo NOVO no 2º run");
  assert.equal(run2.remindersUpdated, 2);
  assert.equal(db.courses.size, 2, "zero duplicação de MoodleCourse");
  assert.equal(db.reminders.size, 2, "zero duplicação de Reminder");
  assert.equal(pushes.length, 1, "sem push quando não há prazo novo");
});

test("sourceId de assignment é estável: event.id muda, instance mantém → atualiza, não duplica", async () => {
  const { db, moodle } = freshSetup();
  moodle.calendarData = { events: [assignEvent(100, 42)] };
  const deps = makeDeps(db, moodle);

  await runSyncConnection(CONN, "manual", deps);
  assert.equal(db.reminders.size, 1);
  assert.ok(db.reminders.has(`${USER}:moodle_event:assign:${CONN}:42`));

  moodle.calendarData = { events: [assignEvent(999, 42)] }; // mesmo instance, id diferente
  const run2 = await runSyncConnection(CONN, "manual", deps);
  assert.equal(run2.remindersCreated, 0);
  assert.equal(run2.remindersUpdated, 1);
  assert.equal(db.reminders.size, 1, "mesmo Reminder, não duplicou");
});

test("cleanup de órfão: prazo some do Moodle → soft delete (preservado), idempotente", async () => {
  const { db, moodle } = freshSetup();
  moodle.calendarData = { events: [assignEvent(100, 42)] };
  const deps = makeDeps(db, moodle);

  await runSyncConnection(CONN, "manual", deps);
  const key = `${USER}:moodle_event:assign:${CONN}:42`;
  assert.equal(db.reminders.get(key)?.deletedAt, null);

  moodle.calendarData = { events: [] }; // prazo sumiu
  const run2 = await runSyncConnection(CONN, "manual", deps);
  assert.equal(run2.remindersSoftDeleted, 1);
  const r = db.reminders.get(key);
  assert.ok(r, "registro preservado (nunca hard delete)");
  assert.ok(r!.deletedAt instanceof Date, "deletedAt setado");
  assert.equal(r!.resolved, true);

  const run3 = await runSyncConnection(CONN, "manual", deps);
  assert.equal(run3.remindersSoftDeleted, 0, "idempotente: não re-deleta");
});

// ── Orquestrador: erros ──────────────────────────────────────────────────────

test("erro parcial: calendário falha, cursos OK → status partial + erro registrado", async () => {
  const { db, moodle } = freshSetup();
  db.seedImportedCourse(CONN, 10, "subj1"); // garante que os passos b/d (por curso) rodem
  moodle.coursesData = [{ id: 10, shortname: "C", fullname: "Curso" }];
  moodle.contentsData = [{ id: 1, modules: [{ id: 11, name: "Aula" }] }];
  moodle.gradesData = { usergrades: [{ gradeitems: [1, 2] }] };
  moodle.throwOn.calendar = new MoodleApiError("servererror", "boom");
  const deps = makeDeps(db, moodle);

  const run = await runSyncConnection(CONN, "manual", deps);
  assert.equal(run.status, "partial");
  assert.equal(run.errorCode, "servererror");
  assert.ok(run.errorMessage);
  assert.equal(moodle.calls.courses, 1);
  assert.equal(moodle.calls.grades, 1, "passo de notas (após o calendário falhar) ainda executa");
  assert.equal(run.gradeItemsCount, 2);
  assert.equal(db.status.get(CONN), "partial");
});

test("invalid_token: aborta imediatamente, chamadas subsequentes NÃO executam", async () => {
  const { db, moodle } = freshSetup();
  moodle.throwOn.courses = new MoodleTokenInvalidError("invalidtoken", "revoked");
  const deps = makeDeps(db, moodle);

  const run = await runSyncConnection(CONN, "manual", deps);
  assert.equal(run.status, "invalid_token");
  assert.equal(moodle.calls.courses, 1);
  assert.equal(moodle.calls.contents, 0, "getCourseContents não chamada");
  assert.equal(moodle.calls.calendar, 0, "getCalendarEvents não chamada");
  assert.equal(moodle.calls.grades, 0, "getGradeItems não chamada");
  assert.equal(db.status.get(CONN), "invalid_token");
});

test("sync concorrente: 2ª chamada sem aguardar a 1ª → SyncAlreadyRunningError", async () => {
  const { db, moodle } = freshSetup();
  const deps = makeDeps(db, moodle);

  const p1 = runSyncConnection(CONN, "cron", deps);
  await assert.rejects(() => runSyncConnection(CONN, "cron", deps), SyncAlreadyRunningError);
  await p1;
});

test("syncAllConnections: agrega contadores e pula invalid_token", async () => {
  const db = new FakeDb();
  db.seedConnection({ id: "a", userId: USER, siteUrl: SITE, moodleUserId: 1, encryptedToken: "e" });
  db.seedConnection({ id: "b", userId: "u2", siteUrl: SITE, moodleUserId: 2, encryptedToken: "e" });
  db.seedConnection({ id: "c", userId: "u3", siteUrl: SITE, moodleUserId: 3, encryptedToken: "e" });
  db.status.set("c", "invalid_token"); // não deve ser sincronizada
  const moodle = new FakeMoodle();
  const deps = makeDeps(db, moodle);

  const res = await runSyncAllConnections(deps);
  assert.equal(res.totalConnections, 2, "c (invalid_token) excluída da lista");
  assert.equal(res.success, 2);
  assert.equal(res.failed, 0);
});
