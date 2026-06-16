import { test } from "node:test";
import assert from "node:assert/strict";
import {
  qualifiesAsActivity,
  scheduleTypeToActivityType,
  scheduleSourceType,
  normalizeTitleTokens,
  titleSimilarity,
  mergeSyllabusActivities,
  type SyllabusCandidate,
  type RealActivityRef,
} from "./syllabus-activities-core";

let seq = 0;
function item(
  type: string,
  title: string,
  dateIso: string,
  confidence: number | null,
  source = "syllabus_ai",
): SyllabusCandidate {
  return {
    id: `sched_${String(++seq).padStart(3, "0")}`,
    type,
    title,
    date: new Date(dateIso),
    description: null,
    source,
    confidence,
  };
}

test("scheduleTypeToActivityType: deadline→assignment, exam→quiz, resto→null", () => {
  assert.equal(scheduleTypeToActivityType("deadline"), "assignment");
  assert.equal(scheduleTypeToActivityType("exam"), "quiz");
  assert.equal(scheduleTypeToActivityType("lecture"), null);
  assert.equal(scheduleTypeToActivityType("holiday"), null);
  assert.equal(scheduleTypeToActivityType("other"), null);
});

test("scheduleSourceType: monta o sourceType da materialização", () => {
  assert.equal(scheduleSourceType("deadline"), "moodle_schedule:deadline");
  assert.equal(scheduleSourceType("exam"), "moodle_schedule:exam");
});

test("qualifiesAsActivity: confiança ≥ 0.7 entra; slides/genéricos (0.65/0.5) não", () => {
  assert.equal(qualifiesAsActivity({ type: "deadline", source: "syllabus_ai", confidence: 0.8 }), true);
  assert.equal(qualifiesAsActivity({ type: "exam", source: "syllabus_ai", confidence: 0.7 }), true);
  assert.equal(qualifiesAsActivity({ type: "deadline", source: "syllabus_ai", confidence: 0.65 }), false);
  assert.equal(qualifiesAsActivity({ type: "deadline", source: "syllabus_ai", confidence: 0.5 }), false);
  assert.equal(qualifiesAsActivity({ type: "deadline", source: "syllabus_ai", confidence: null }), false);
});

test("qualifiesAsActivity: aula/feriado nunca entram, mesmo com confiança alta", () => {
  assert.equal(qualifiesAsActivity({ type: "lecture", source: "syllabus_ai", confidence: 0.8 }), false);
  assert.equal(qualifiesAsActivity({ type: "holiday", source: "syllabus_ai", confidence: 0.8 }), false);
});

test("qualifiesAsActivity: source=moodle dispensa confidence (vem do próprio Moodle)", () => {
  assert.equal(qualifiesAsActivity({ type: "deadline", source: "moodle", confidence: null }), true);
  assert.equal(qualifiesAsActivity({ type: "lecture", source: "moodle", confidence: null }), false);
});

test("normalizeTitleTokens: minúsculas, sem acento/pontuação/stopwords, plural simples", () => {
  assert.deepEqual(normalizeTitleTokens("Entrega da Versão FINAL do trabalho"), [
    "entrega",
    "versao",
    "final",
    "trabalho",
  ]);
  // "dos" é stopword; "temas"/"trabalhos" perdem o plural
  assert.deepEqual(normalizeTitleTokens("Envio dos temas de trabalhos"), [
    "envio",
    "tema",
    "trabalho",
  ]);
});

test("titleSimilarity: idêntico modulo caixa/acentos = 1; sem overlap = 0", () => {
  assert.equal(
    titleSimilarity("entrega da versão preliminar do trabalho", "Entrega da versão preliminar do trabalho"),
    1,
  );
  assert.equal(titleSimilarity("Prova escrita", "Entrega da P1"), 0);
  assert.equal(titleSimilarity("", "Prova"), 0);
});

test("titleSimilarity: overlap parcial (temas/trabalhos vs tema/trabalho)", () => {
  const sim = titleSimilarity(
    "Envio dos temas de trabalhos",
    "Definição do tema do trabalho (individual)",
  );
  assert.ok(sim >= 0.5, `esperava ≥ 0.5, veio ${sim}`);
});

test("merge: exclui itens de baixa confiança e tipos não entregáveis", () => {
  const items = [
    item("deadline", "Exercício 3: cálculo de porosidade", "2026-03-08T12:00:00Z", 0.65),
    item("lecture", "Apresentação da disciplina", "2026-03-06T12:00:00Z", 0.8),
    item("deadline", "Entrega da versão final do trabalho", "2026-06-26T12:00:00Z", 0.8),
  ];
  const merged = mergeSyllabusActivities(items, []);
  assert.deepEqual(
    merged.map((m) => m.title),
    ["Entrega da versão final do trabalho"],
  );
});

test("merge: oculta item que coincide com atividade real (data próxima + título similar)", () => {
  // Ementa diz 09/04 (12:00Z); a assign real vence 10/04 01:00Z (= 09/04 22:00 BRT).
  const items = [
    item("deadline", "Entrega da versão preliminar do trabalho", "2026-04-09T12:00:00Z", 0.8),
  ];
  const real: RealActivityRef[] = [
    { title: "entrega da versão preliminar do trabalho", dueDate: new Date("2026-04-10T01:00:00Z") },
  ];
  assert.deepEqual(mergeSyllabusActivities(items, real), []);
});

test("merge: NÃO oculta quando só a data coincide (título sem relação)", () => {
  const items = [item("exam", "Prova oral", "2026-04-10T12:00:00Z", 0.8)];
  const real: RealActivityRef[] = [
    { title: "Entrega da lista 5", dueDate: new Date("2026-04-10T01:00:00Z") },
  ];
  assert.equal(mergeSyllabusActivities(items, real).length, 1);
});

test("merge: NÃO oculta quando só o título coincide (datas distantes)", () => {
  const items = [item("deadline", "Entrega do relatório", "2026-05-20T12:00:00Z", 0.8)];
  const real: RealActivityRef[] = [
    { title: "Entrega do relatório", dueDate: new Date("2026-03-01T12:00:00Z") },
  ];
  assert.equal(mergeSyllabusActivities(items, real).length, 1);
});

test("merge: atividade real sem prazo não esconde ninguém", () => {
  const items = [item("deadline", "Entrega do relatório", "2026-05-20T12:00:00Z", 0.8)];
  const real: RealActivityRef[] = [{ title: "Entrega do relatório", dueDate: null }];
  assert.equal(mergeSyllabusActivities(items, real).length, 1);
});

test("merge: dedupe interno fica com o de maior confiança", () => {
  const items = [
    item("exam", "Prova 1 - 2026", "2026-04-17T12:00:00Z", 0.7),
    item("exam", "Prova escrita", "2026-04-17T12:00:00Z", 0.8),
  ];
  const merged = mergeSyllabusActivities(items, []);
  assert.deepEqual(
    merged.map((m) => m.title),
    ["Prova escrita"],
  );
});

test("merge: caso real PMI3339/141096 — só as entregas/provas do professor, sem duplicar", () => {
  // Subconjunto fiel do banco (deadline/exam + algumas lectures de controle).
  const items = [
    item("deadline", "Entrega do Exercício 1: Definição de engenharia de reservatórios", "2026-03-07T12:00:00Z", 0.5),
    item("deadline", "Exercício 3: cálculo de porosidade", "2026-03-08T12:00:00Z", 0.65),
    item("deadline", "Exercício 3b: análise de porosidade com deslocamento de grãos", "2026-03-08T12:00:00Z", 0.65),
    item("deadline", "Envio dos temas de trabalhos", "2026-03-20T12:00:00Z", 0.8),
    item("deadline", "Entrega da versão preliminar do trabalho", "2026-04-09T12:00:00Z", 0.8),
    item("exam", "Prova escrita", "2026-04-17T12:00:00Z", 0.8),
    item("exam", "Prova 1 - 2026", "2026-04-17T12:00:00Z", 0.7),
    item("exam", "Prova oral", "2026-06-12T12:00:00Z", 0.8),
    item("exam", "Prova Semestral (PS)", "2026-06-19T12:00:00Z", 0.8),
    item("deadline", "Entrega da versão final do trabalho", "2026-06-26T12:00:00Z", 0.8),
    item("exam", "Prova de Recuperação (PR)", "2026-07-17T12:00:00Z", 0.8),
    item("lecture", "Apresentação da disciplina", "2026-03-06T12:00:00Z", 0.8),
  ];
  const real: RealActivityRef[] = [
    { title: "Definição do tema do trabalho (individual)", dueDate: new Date("2026-03-21T01:00:00Z") },
    { title: "entrega da versão preliminar do trabalho", dueDate: new Date("2026-04-10T01:00:00Z") },
    { title: "Entrega da P1", dueDate: new Date("2026-04-19T02:59:00Z") },
  ];

  const merged = mergeSyllabusActivities(items, real);
  assert.deepEqual(
    merged.map((m) => m.title),
    [
      "Prova escrita", // P1 (17/04) — "Prova 1 - 2026" deduplicada; NÃO some por causa da assign "Entrega da P1"
      "Prova oral", // 12/06
      "Prova Semestral (PS)", // 19/06
      "Entrega da versão final do trabalho", // 26/06
      "Prova de Recuperação (PR)", // 17/07
    ],
  );
  // "Envio dos temas" e "versão preliminar" coincidem com assigns reais → ocultados.
  assert.ok(!merged.some((m) => m.title.includes("preliminar")));
  assert.ok(!merged.some((m) => m.title.includes("temas")));
  // Exercícios de slides (0.5–0.65) ficam fora.
  assert.ok(!merged.some((m) => m.title.includes("Exercício")));
});
