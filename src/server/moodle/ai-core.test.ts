import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeAiDate,
  parseAnalysis,
  AiAnalysisParseError,
  mapAnalysisToScheduleItems,
  deriveContentStatus,
  materialContentChanged,
  buildAnalysisMessages,
  kindFromDocType,
  confidenceForDocType,
  processClaimedMaterial,
  drainProcessable,
  drainSubject,
  planScheduleSync,
  reanalyzeSubject,
  type AiDb,
  type AiDeps,
  type DocAnalysis,
  type ExistingScheduleItem,
  type ProcessableMaterial,
  type ScheduleItemInput,
  type SubjectConnection,
} from "./ai-core";

// ── Fixtures ─────────────────────────────────────────────────────────────────────

const SAMPLE: DocAnalysis = {
  documentType: "syllabus",
  summary: "Plano de ensino da disciplina.",
  lectures: [{ date: "2026-03-15", topic: "Introdução" }],
  exams: [{ date: "2026-06-20", title: "Prova 1" }],
  deliverables: [{ date: "2026-05-10", title: "Trabalho A" }],
  subjectTopic: "cálculo diferencial e integral",
  coverObjects: ["símbolo de integral", "gráfico de curva"],
};

const CONN: SubjectConnection = { siteUrl: "https://site.edu", userId: "u1", encryptedToken: "enc" };

function mat(over: Partial<ProcessableMaterial> = {}): ProcessableMaterial {
  return {
    id: "m1",
    studySubjectId: "s1",
    moodleCourseId: 10,
    connectionId: "c1",
    kind: "reading",
    title: "Plano de Ensino",
    sectionName: "Apresentação",
    fileUrl: "https://site.edu/pluginfile/1/x.pdf",
    fileName: "x.pdf",
    mimeType: "application/pdf",
    contentHash: null,
    ...over,
  };
}

interface Calls {
  chat: number;
  logUsage: number;
  claimed: string[];
  results: Record<string, { aiStatus: string; aiDocType: string | null; kind: string | null; contentHash: string | null }>;
  schedule: Record<string, number>;
  marked: Record<string, string>;
  fetched: number;
}

function makeDeps(over: {
  processable?: ProcessableMaterial[];
  subjectMaterials?: Record<string, ProcessableMaterial[]>;
  connections?: Record<string, SubjectConnection | null>;
  statuses?: Record<string, Array<{ aiStatus: string }>>;
  claimResult?: (id: string) => boolean;
  resetCount?: number;
  fetchFile?: AiDeps["fetchFile"];
  extract?: AiDeps["extract"];
  chat?: AiDeps["chat"];
  hash?: AiDeps["hash"];
  canAnalyze?: AiDeps["canAnalyze"];
} = {}): { deps: AiDeps; calls: Calls } {
  const calls: Calls = {
    chat: 0,
    logUsage: 0,
    claimed: [],
    results: {},
    schedule: {},
    marked: {},
    fetched: 0,
  };
  const db: AiDb = {
    listProcessableMaterials: async (limit) => (over.processable ?? []).slice(0, limit),
    listSubjectMaterials: async (sid) => over.subjectMaterials?.[sid] ?? [],
    getSubjectConnection: async (sid) =>
      sid in (over.connections ?? {}) ? (over.connections as Record<string, SubjectConnection | null>)[sid] : CONN,
    claimMaterial: async (id) => {
      calls.claimed.push(id);
      return over.claimResult ? over.claimResult(id) : true;
    },
    setMaterialResult: async (id, r) => {
      calls.results[id] = { aiStatus: r.aiStatus, aiDocType: r.aiDocType, kind: r.kind, contentHash: r.contentHash };
    },
    replaceScheduleItems: async (id, items) => {
      calls.schedule[id] = items.length;
      return items.length;
    },
    resetSubjectMaterials: async () => over.resetCount ?? 0,
    listMaterialStatuses: async (sid) => over.statuses?.[sid] ?? [],
    markSubjectAnalyzed: async (sid, status) => {
      calls.marked[sid] = status;
    },
  };
  const deps: AiDeps = {
    db,
    fetchFile:
      over.fetchFile ??
      (async () => {
        calls.fetched++;
        return { buffer: Buffer.from("conteudo"), mimeType: "application/pdf", fileName: "x.pdf" };
      }),
    extract: over.extract ?? (async () => ({ text: "Aula em 15/03/2026: Introdução.", format: "pdf", empty: false })),
    chat:
      over.chat ??
      (async () => {
        calls.chat++;
        return { content: JSON.stringify(SAMPLE), inputTokens: 100, outputTokens: 50 };
      }),
    decrypt: () => "decrypted-token",
    tokenAad: () => "aad",
    hash: over.hash ?? ((t) => `hash:${t.length}`),
    canAnalyze: over.canAnalyze ?? (async () => true),
    logUsage: async () => {
      calls.logUsage++;
    },
    now: () => new Date("2026-06-01T00:00:00.000Z"),
  };
  return { deps, calls };
}

// ── normalizeAiDate ─────────────────────────────────────────────────────────────

test("normalizeAiDate: ISO YYYY-MM-DD vira meio-dia UTC", () => {
  assert.equal(normalizeAiDate("2026-03-15"), "2026-03-15T12:00:00.000Z");
});

test("normalizeAiDate: pt-BR DD/MM/YYYY e DD/MM/YY", () => {
  assert.equal(normalizeAiDate("15/03/2026"), "2026-03-15T12:00:00.000Z");
  assert.equal(normalizeAiDate("05/01/26"), "2026-01-05T12:00:00.000Z");
});

test("normalizeAiDate: ISO datetime usa só a data", () => {
  assert.equal(normalizeAiDate("2026-03-15T23:30:00Z"), "2026-03-15T12:00:00.000Z");
});

test("normalizeAiDate: data irreal e lixo → null", () => {
  assert.equal(normalizeAiDate("31/02/2026"), null);
  assert.equal(normalizeAiDate("amanhã"), null);
  assert.equal(normalizeAiDate(""), null);
  assert.equal(normalizeAiDate(42 as unknown), null);
});

// ── parseAnalysis ───────────────────────────────────────────────────────────────

test("parseAnalysis: JSON válido completo", () => {
  const a = parseAnalysis(JSON.stringify(SAMPLE));
  assert.equal(a.documentType, "syllabus");
  assert.equal(a.lectures.length, 1);
  assert.equal(a.exams[0].title, "Prova 1");
});

test("parseAnalysis: documentType desconhecido → other; campos faltando → vazios", () => {
  const a = parseAnalysis(JSON.stringify({ documentType: "xpto", summary: 1 }));
  assert.equal(a.documentType, "other");
  assert.equal(a.summary, "");
  assert.deepEqual(a.lectures, []);
  assert.deepEqual(a.deliverables, []);
});

test("parseAnalysis: itens sem data/label são descartados", () => {
  const a = parseAnalysis(
    JSON.stringify({ lectures: [{ date: "2026-03-15", topic: "ok" }, { date: "", topic: "x" }, { topic: "y" }] }),
  );
  assert.equal(a.lectures.length, 1);
});

test("parseAnalysis: não-JSON lança AiAnalysisParseError", () => {
  assert.throws(() => parseAnalysis("isto não é json"), AiAnalysisParseError);
});

// ── mapAnalysisToScheduleItems ──────────────────────────────────────────────────

test("mapAnalysisToScheduleItems: lectures/exams/deliverables → lecture/exam/deadline", () => {
  const items = mapAnalysisToScheduleItems(SAMPLE, { studySubjectId: "s1", moodleCourseId: 10, sourceMaterialId: "m1" });
  assert.equal(items.length, 3);
  const types = items.map((i) => i.type).sort();
  assert.deepEqual(types, ["deadline", "exam", "lecture"]);
  assert.ok(items.every((i) => i.source === "syllabus_ai" && i.sourceMaterialId === "m1"));
  assert.ok(items.every((i) => i.confidence === confidenceForDocType("syllabus")));
});

test("mapAnalysisToScheduleItems: descarta datas inválidas e deduplica", () => {
  const a: DocAnalysis = {
    documentType: "other",
    summary: "",
    lectures: [
      { date: "2026-03-15", topic: "Aula" },
      { date: "2026-03-15", topic: "Aula" }, // duplicata exata
      { date: "data ruim", topic: "Aula X" }, // inválida
    ],
    exams: [],
    deliverables: [],
    subjectTopic: null,
    coverObjects: [],
  };
  const items = mapAnalysisToScheduleItems(a, { studySubjectId: "s1", moodleCourseId: 10, sourceMaterialId: "m1" });
  assert.equal(items.length, 1);
});

// ── deriveContentStatus ─────────────────────────────────────────────────────────

test("deriveContentStatus: cobre todos os ramos", () => {
  assert.equal(deriveContentStatus([]), "ready");
  assert.equal(deriveContentStatus([{ aiStatus: "pending" }, { aiStatus: "done" }]), "analyzing");
  assert.equal(deriveContentStatus([{ aiStatus: "processing" }]), "analyzing");
  assert.equal(deriveContentStatus([{ aiStatus: "done" }, { aiStatus: "skipped" }]), "ready");
  assert.equal(deriveContentStatus([{ aiStatus: "error" }, { aiStatus: "done" }]), "partial");
  assert.equal(deriveContentStatus([{ aiStatus: "error" }]), "error");
});

// ── materialContentChanged ──────────────────────────────────────────────────────

test("materialContentChanged: só quando timemodified novo difere", () => {
  assert.equal(materialContentChanged(100, 200), true);
  assert.equal(materialContentChanged(100, 100), false);
  assert.equal(materialContentChanged(null, 100), true);
  assert.equal(materialContentChanged(100, null), false); // sem novo valor, não afirma mudança
});

// ── buildAnalysisMessages / kindFromDocType ─────────────────────────────────────

test("buildAnalysisMessages: 2 mensagens, inclui ano de referência e texto", () => {
  const msgs = buildAnalysisMessages({
    docTitle: "Plano",
    sectionName: "Sec",
    format: "pdf",
    referenceYear: 2026,
    text: "TEXTO-DO-DOC",
  });
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].role, "system");
  assert.match(msgs[1].content, /2026/);
  assert.match(msgs[1].content, /TEXTO-DO-DOC/);
});

test("kindFromDocType: refina só syllabus/slide/reading", () => {
  assert.equal(kindFromDocType("syllabus"), "syllabus");
  assert.equal(kindFromDocType("lecture_slides"), "slide");
  assert.equal(kindFromDocType("reading"), "reading");
  assert.equal(kindFromDocType("assignment_brief"), null);
  assert.equal(kindFromDocType("other"), null);
});

// ── processClaimedMaterial ──────────────────────────────────────────────────────

test("processClaimedMaterial: caminho feliz → done + schedule + IA + usage", async () => {
  const { deps, calls } = makeDeps();
  const out = await processClaimedMaterial(mat(), CONN, deps);
  assert.equal(out.status, "done");
  assert.equal(out.scheduleItems, 3);
  assert.equal(calls.chat, 1);
  assert.equal(calls.logUsage, 1);
  assert.equal(calls.results["m1"].aiStatus, "done");
  assert.equal(calls.results["m1"].aiDocType, "syllabus");
  assert.equal(calls.results["m1"].kind, "syllabus");
  assert.ok(calls.results["m1"].contentHash);
});

test("processClaimedMaterial: sem fileUrl → skipped, sem IA", async () => {
  const { deps, calls } = makeDeps();
  const out = await processClaimedMaterial(mat({ fileUrl: null }), CONN, deps);
  assert.equal(out.status, "skipped");
  assert.equal(calls.chat, 0);
  assert.equal(calls.schedule["m1"], 0);
});

test("processClaimedMaterial: kind=link → skipped", async () => {
  const { deps } = makeDeps();
  const out = await processClaimedMaterial(mat({ kind: "link" }), CONN, deps);
  assert.equal(out.status, "skipped");
});

test("processClaimedMaterial: formato não suportado (zip) → skipped sem baixar", async () => {
  let fetched = 0;
  const { deps } = makeDeps({
    fetchFile: async () => {
      fetched++;
      return { buffer: Buffer.from("x"), mimeType: "application/zip", fileName: "z.zip" };
    },
  });
  const out = await processClaimedMaterial(mat({ mimeType: "application/zip", fileName: "z.zip" }), CONN, deps);
  assert.equal(out.status, "skipped");
  assert.equal(out.reason, "unsupported_format");
  assert.equal(fetched, 0); // nem baixou
});

test("processClaimedMaterial: arquivo grande demais → skipped (não error)", async () => {
  const { deps } = makeDeps({
    fetchFile: async () => {
      const e = new Error("too large");
      e.name = "MoodleFileTooLargeError";
      throw e;
    },
  });
  const out = await processClaimedMaterial(mat(), CONN, deps);
  assert.equal(out.status, "skipped");
  assert.equal(out.reason, "MoodleFileTooLargeError");
});

test("processClaimedMaterial: texto vazio (PDF escaneado) → skipped", async () => {
  const { deps, calls } = makeDeps({ extract: async () => ({ text: "", format: "pdf", empty: true }) });
  const out = await processClaimedMaterial(mat(), CONN, deps);
  assert.equal(out.status, "skipped");
  assert.equal(calls.chat, 0);
});

test("processClaimedMaterial: hash inalterado → done sem IA nem schedule", async () => {
  const { deps, calls } = makeDeps({ hash: () => "H" });
  const out = await processClaimedMaterial(mat({ contentHash: "H" }), CONN, deps);
  assert.equal(out.status, "done");
  assert.equal(out.reason, "unchanged");
  assert.equal(calls.chat, 0);
  assert.equal(calls.schedule["m1"], undefined); // não reescreve schedule
});

test("processClaimedMaterial: gate negado → skipped", async () => {
  const { deps, calls } = makeDeps({ canAnalyze: async () => false });
  const out = await processClaimedMaterial(mat(), CONN, deps);
  assert.equal(out.status, "skipped");
  assert.equal(out.reason, "monthly_limit");
  assert.equal(calls.chat, 0);
});

test("processClaimedMaterial: falha no download → error", async () => {
  const { deps } = makeDeps({
    fetchFile: async () => {
      throw new Error("boom");
    },
  });
  const out = await processClaimedMaterial(mat(), CONN, deps);
  assert.equal(out.status, "error");
});

test("processClaimedMaterial: IA devolve não-JSON → error", async () => {
  const { deps } = makeDeps({ chat: async () => ({ content: "lixo", inputTokens: 1, outputTokens: 1 }) });
  const out = await processClaimedMaterial(mat(), CONN, deps);
  assert.equal(out.status, "error");
});

// ── drainProcessable / drainSubject / reanalyzeSubject ──────────────────────────

test("drainProcessable: processa, marca status derivado da disciplina", async () => {
  const { deps, calls } = makeDeps({
    processable: [mat()],
    connections: { s1: CONN },
    statuses: { s1: [{ aiStatus: "done" }] },
  });
  const summary = await drainProcessable(deps, 12);
  assert.equal(summary.processed, 1);
  assert.equal(summary.done, 1);
  assert.equal(summary.subjects, 1);
  assert.equal(calls.marked["s1"], "ready");
});

test("drainProcessable: claim perdido → não processa", async () => {
  const { deps, calls } = makeDeps({ processable: [mat()], claimResult: () => false });
  const summary = await drainProcessable(deps, 12);
  assert.equal(summary.processed, 0);
  assert.equal(calls.chat, 0);
  assert.deepEqual(calls.marked, {});
});

test("drainProcessable: sem conexão → error determinístico", async () => {
  const { deps, calls } = makeDeps({
    processable: [mat()],
    connections: { s1: null },
    statuses: { s1: [{ aiStatus: "error" }] },
  });
  const summary = await drainProcessable(deps, 12);
  assert.equal(summary.error, 1);
  assert.equal(calls.results["m1"].aiStatus, "error");
  assert.equal(calls.marked["s1"], "error");
});

test("drainSubject: usa materiais da disciplina", async () => {
  const { deps } = makeDeps({
    subjectMaterials: { s1: [mat()] },
    connections: { s1: CONN },
    statuses: { s1: [{ aiStatus: "done" }] },
  });
  const summary = await drainSubject("s1", deps);
  assert.equal(summary.processed, 1);
  assert.equal(summary.done, 1);
});

test("reanalyzeSubject: reseta e devolve analyzing", async () => {
  const { deps, calls } = makeDeps({
    resetCount: 5,
    statuses: { s1: [{ aiStatus: "pending" }, { aiStatus: "pending" }] },
  });
  const res = await reanalyzeSubject("s1", deps);
  assert.equal(res.materialsQueued, 5);
  assert.equal(res.status, "analyzing");
  assert.equal(calls.marked["s1"], "analyzing");
});

// ── planScheduleSync (diff da reanálise) ─────────────────────────────────────────

let syncSeq = 0;
function existingItem(
  type: string,
  title: string,
  dateIso: string,
  over: Partial<ExistingScheduleItem> = {},
): ExistingScheduleItem {
  return {
    id: `csi_${String(++syncSeq).padStart(3, "0")}`,
    type,
    title,
    date: new Date(dateIso),
    endDate: null,
    description: null,
    confidence: 0.8,
    ...over,
  };
}

function incomingItem(
  type: string,
  title: string,
  dateIso: string,
  over: Partial<ScheduleItemInput> = {},
): ScheduleItemInput {
  return {
    studySubjectId: "s1",
    moodleCourseId: 10,
    type: type as ScheduleItemInput["type"],
    title,
    date: new Date(dateIso).toISOString(),
    endDate: null,
    description: null,
    source: "syllabus_ai",
    sourceMaterialId: "m1",
    confidence: 0.8,
    ...over,
  };
}

test("planScheduleSync: conjuntos idênticos → nenhuma operação (ids preservados)", () => {
  const ex = [
    existingItem("deadline", "Entrega da versão final do trabalho", "2026-06-26T12:00:00Z"),
    existingItem("exam", "Prova oral", "2026-06-12T12:00:00Z"),
  ];
  const inc = [
    incomingItem("exam", "Prova oral", "2026-06-12T12:00:00Z"),
    incomingItem("deadline", "Entrega da versão final do trabalho", "2026-06-26T12:00:00Z"),
  ];
  const plan = planScheduleSync(ex, inc);
  assert.deepEqual(plan, { deleteIds: [], creates: [], updates: [] });
});

test("planScheduleSync: match exato é case-insensitive no título", () => {
  const ex = [existingItem("deadline", "Entrega da P1", "2026-04-19T12:00:00Z")];
  const inc = [incomingItem("deadline", "entrega da p1", "2026-04-19T12:00:00Z")];
  const plan = planScheduleSync(ex, inc);
  assert.deepEqual(plan, { deleteIds: [], creates: [], updates: [] });
});

test("planScheduleSync: item removido → delete; item novo → create", () => {
  const ex = [existingItem("exam", "Prova escrita", "2026-04-17T12:00:00Z")];
  const inc = [incomingItem("exam", "Prova de Recuperação (PR)", "2026-07-17T12:00:00Z")];
  const plan = planScheduleSync(ex, inc);
  assert.deepEqual(plan.deleteIds, [ex[0].id]);
  assert.equal(plan.creates.length, 1);
  assert.equal(plan.creates[0].title, "Prova de Recuperação (PR)");
  assert.deepEqual(plan.updates, []);
});

test("planScheduleSync: data movida (type|title único) → UPDATE com dateChanged", () => {
  const ex = [existingItem("deadline", "Entrega da versão final do trabalho", "2026-06-26T12:00:00Z")];
  const inc = [incomingItem("deadline", "Entrega da versão final do trabalho", "2026-07-03T12:00:00Z")];
  const plan = planScheduleSync(ex, inc);
  assert.deepEqual(plan.deleteIds, []);
  assert.deepEqual(plan.creates, []);
  assert.equal(plan.updates.length, 1);
  assert.equal(plan.updates[0].id, ex[0].id);
  assert.equal(plan.updates[0].dateChanged, true);
  assert.equal(plan.updates[0].data.date?.toISOString(), "2026-07-03T12:00:00.000Z");
});

test("planScheduleSync: (type|title) ambíguo nas sobras → recria em vez de adivinhar", () => {
  // Dois "Exercício" antigos em datas que não batem com os dois novos → não dá p/
  // saber qual moveu p/ qual; delete+create evita reprogramar o lembrete errado.
  const ex = [
    existingItem("deadline", "Exercício", "2026-03-08T12:00:00Z"),
    existingItem("deadline", "Exercício", "2026-03-15T12:00:00Z"),
  ];
  const inc = [
    incomingItem("deadline", "Exercício", "2026-03-09T12:00:00Z"),
    incomingItem("deadline", "Exercício", "2026-03-16T12:00:00Z"),
  ];
  const plan = planScheduleSync(ex, inc);
  assert.deepEqual(plan.deleteIds.sort(), ex.map((e) => e.id).sort());
  assert.equal(plan.creates.length, 2);
  assert.deepEqual(plan.updates, []);
});

test("planScheduleSync: refresca campos secundários no match exato (sem dateChanged)", () => {
  const ex = [
    existingItem("exam", "Prova escrita", "2026-04-17T12:00:00Z", { confidence: 0.65, description: null }),
  ];
  const inc = [
    incomingItem("exam", "Prova escrita", "2026-04-17T12:00:00Z", { confidence: 0.8, description: "P1" }),
  ];
  const plan = planScheduleSync(ex, inc);
  assert.equal(plan.updates.length, 1);
  assert.equal(plan.updates[0].dateChanged, false);
  assert.deepEqual(plan.updates[0].data, { description: "P1", confidence: 0.8 });
});

test("planScheduleSync: extração vazia → apaga tudo (paridade com o comportamento antigo)", () => {
  const ex = [
    existingItem("lecture", "Apresentação da disciplina", "2026-03-06T12:00:00Z"),
    existingItem("exam", "Prova oral", "2026-06-12T12:00:00Z"),
  ];
  const plan = planScheduleSync(ex, []);
  assert.deepEqual(plan.deleteIds.sort(), ex.map((e) => e.id).sort());
  assert.deepEqual(plan.creates, []);
  assert.deepEqual(plan.updates, []);
});
