import { test } from "node:test";
import assert from "node:assert/strict";
import {
  startOfWeekBrt,
  dayKeyBrt,
  computeStreakDays,
  computeStudyQueue,
  type CycleSubject,
} from "./cycle-core";

function subj(partial: Partial<CycleSubject> & { id: string }): CycleSubject {
  return { name: partial.id, color: null, weight: 3, position: 0, weekSeconds: 0, ...partial };
}

test("startOfWeekBrt: quarta-feira BRT volta para segunda 00:00 BRT", () => {
  // 2026-06-10 é uma quarta; 15:00 UTC = 12:00 BRT
  const wed = new Date("2026-06-10T15:00:00.000Z");
  const monday = startOfWeekBrt(wed);
  // Segunda 2026-06-08 00:00 BRT = 03:00 UTC
  assert.equal(monday.toISOString(), "2026-06-08T03:00:00.000Z");
});

test("startOfWeekBrt: madrugada de segunda em UTC ainda é domingo em BRT", () => {
  // 2026-06-08T01:00Z = domingo 22:00 BRT → semana anterior
  const edge = new Date("2026-06-08T01:00:00.000Z");
  assert.equal(startOfWeekBrt(edge).toISOString(), "2026-06-01T03:00:00.000Z");
});

test("dayKeyBrt: 00:30 UTC pertence ao dia anterior em BRT", () => {
  assert.equal(dayKeyBrt(new Date("2026-06-10T00:30:00.000Z")), "2026-06-09");
  assert.equal(dayKeyBrt(new Date("2026-06-10T12:00:00.000Z")), "2026-06-10");
});

test("computeStreakDays: conta dias consecutivos terminando hoje", () => {
  const now = new Date("2026-06-10T18:00:00.000Z"); // 15:00 BRT
  const sessions = [
    new Date("2026-06-10T14:00:00.000Z"), // hoje
    new Date("2026-06-09T14:00:00.000Z"),
    new Date("2026-06-08T14:00:00.000Z"),
    new Date("2026-06-05T14:00:00.000Z"), // buraco no dia 6-7 — não conta
  ];
  assert.equal(computeStreakDays(sessions, now), 3);
});

test("computeStreakDays: hoje sem sessão não quebra o streak de ontem", () => {
  const now = new Date("2026-06-10T18:00:00.000Z");
  const sessions = [
    new Date("2026-06-09T14:00:00.000Z"),
    new Date("2026-06-08T14:00:00.000Z"),
  ];
  assert.equal(computeStreakDays(sessions, now), 2);
});

test("computeStreakDays: sem sessões = 0", () => {
  assert.equal(computeStreakDays([], new Date("2026-06-10T18:00:00.000Z")), 0);
});

test("computeStudyQueue: semana zerada ordena por peso, desempate por posição", () => {
  const queue = computeStudyQueue([
    subj({ id: "a", weight: 3, position: 0 }),
    subj({ id: "b", weight: 5, position: 1 }),
    subj({ id: "c", weight: 3, position: 2 }),
  ]);
  assert.deepEqual(
    queue.map((q) => q.subjectId),
    ["b", "a", "c"],
  );
  assert.equal(queue[0].reason, "no_study_yet");
});

test("computeStudyQueue: estudar uma matéria a move para o fim da fila", () => {
  const queue = computeStudyQueue([
    subj({ id: "a", weight: 3, position: 0, weekSeconds: 3600 }),
    subj({ id: "b", weight: 3, position: 1 }),
    subj({ id: "c", weight: 3, position: 2 }),
  ]);
  assert.deepEqual(
    queue.map((q) => q.subjectId),
    ["b", "c", "a"],
  );
  assert.equal(queue[2].reason, "on_track");
  assert.equal(queue[0].reason, "no_study_yet");
});

test("computeStudyQueue: peso maior exige proporcionalmente mais tempo", () => {
  // b (peso 5) estudou o mesmo que a (peso 1) → b continua devendo
  const queue = computeStudyQueue([
    subj({ id: "a", weight: 1, position: 0, weekSeconds: 1800 }),
    subj({ id: "b", weight: 5, position: 1, weekSeconds: 1800 }),
  ]);
  assert.equal(queue[0].subjectId, "b");
  assert.equal(queue[0].reason, "behind_target");
});

test("computeStudyQueue: lista vazia retorna vazio", () => {
  assert.deepEqual(computeStudyQueue([]), []);
});
