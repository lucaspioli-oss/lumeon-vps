import { test } from "node:test";
import assert from "node:assert/strict";
import { decideImport, buildSubjectData, pickColor } from "./import-core";

const SESSION_USER = "u1";

test("decideImport: plano inexistente → 404", () => {
  const d = decideImport({ planOwnerId: null, sessionUserId: SESSION_USER, existingStudySubjectId: null });
  assert.deepEqual(d, { ok: false, status: 404, error: "Plano não encontrado" });
});

test("decideImport: plano de outro user → 403 (não 404)", () => {
  const d = decideImport({ planOwnerId: "outro", sessionUserId: SESSION_USER, existingStudySubjectId: null });
  assert.equal(d.ok, false);
  assert.equal((d as { status: number }).status, 403);
});

test("decideImport: curso já importado → 409 com studySubjectId", () => {
  const d = decideImport({
    planOwnerId: SESSION_USER,
    sessionUserId: SESSION_USER,
    existingStudySubjectId: "subj-123",
  });
  assert.equal(d.ok, false);
  assert.equal((d as { status: number }).status, 409);
  assert.equal((d as { studySubjectId?: string }).studySubjectId, "subj-123");
});

test("decideImport: tudo certo → ok", () => {
  const d = decideImport({ planOwnerId: SESSION_USER, sessionUserId: SESSION_USER, existingStudySubjectId: null });
  assert.deepEqual(d, { ok: true });
});

test("buildSubjectData: cria StudyTopics com moodleModuleId em cada um, na ordem do Moodle", () => {
  const sections = [
    { id: 1, modules: [{ id: 11, name: "Aula A" }, { id: 12, name: "Aula B" }] },
    { id: 2, modules: [{ id: 21, name: "Aula C" }] },
  ];
  const data = buildSubjectData({ fullName: "Cálculo I", shortName: "CALC1" }, sections, 3);
  assert.equal(data.name, "Cálculo I");
  assert.equal(data.position, 3);
  assert.equal(data.topics.create.length, 3);
  for (const t of data.topics.create) {
    assert.match(t.moodleModuleId, /^cm\d+$/, "todo tópico tem moodleModuleId");
  }
  assert.deepEqual(
    data.topics.create.map((t) => [t.moodleModuleId, t.name, t.position]),
    [
      ["cm11", "Aula A", 0],
      ["cm12", "Aula B", 1],
      ["cm21", "Aula C", 2],
    ],
  );
});

test("pickColor: determinístico e dentro da paleta", () => {
  const c1 = pickColor("CALC1");
  assert.equal(c1, pickColor("CALC1"));
  assert.match(c1, /^#[0-9A-F]{6}$/i);
});
