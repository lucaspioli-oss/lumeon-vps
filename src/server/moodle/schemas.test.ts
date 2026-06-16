import { test } from "node:test";
import assert from "node:assert/strict";
import {
  discoverSchema,
  createConnectionSchema,
  createConnectionByTokenSchema,
  importCourseSchema,
} from "./schemas";

test("createConnectionSchema: sem passport → inválido (400)", () => {
  const r = createConnectionSchema.safeParse({
    siteUrl: "https://moodle.example.edu",
    encodedToken: "abc1234567",
  });
  assert.equal(r.success, false);
});

test("createConnectionSchema: body completo → válido", () => {
  const r = createConnectionSchema.safeParse({
    siteUrl: "https://moodle.example.edu",
    encodedToken: "abcdefghij",
    passport: "812.4471",
  });
  assert.equal(r.success, true);
});

test("createConnectionSchema: encodedToken curto → inválido", () => {
  const r = createConnectionSchema.safeParse({
    siteUrl: "https://moodle.example.edu",
    encodedToken: "short",
    passport: "1",
  });
  assert.equal(r.success, false);
});

test("discoverSchema: siteUrl não-URL → inválido", () => {
  assert.equal(discoverSchema.safeParse({ siteUrl: "não-é-url" }).success, false);
  assert.equal(discoverSchema.safeParse({ siteUrl: "https://moodle.example.edu" }).success, true);
});

test("createConnectionByTokenSchema: siteUrl + token válidos → ok", () => {
  const r = createConnectionByTokenSchema.safeParse({
    siteUrl: "https://edisciplinas.usp.br",
    token: "abcdef1234567890",
  });
  assert.equal(r.success, true);
});

test("createConnectionByTokenSchema: token curto → inválido", () => {
  const r = createConnectionByTokenSchema.safeParse({
    siteUrl: "https://edisciplinas.usp.br",
    token: "short",
  });
  assert.equal(r.success, false);
});

test("createConnectionByTokenSchema: siteUrl inválida → inválido", () => {
  const r = createConnectionByTokenSchema.safeParse({
    siteUrl: "não-é-url",
    token: "abcdef1234567890",
  });
  assert.equal(r.success, false);
});

test("createConnectionByTokenSchema: sem passport (não exigido) → ok", () => {
  const r = createConnectionByTokenSchema.safeParse({
    siteUrl: "https://edisciplinas.usp.br",
    token: "abcdef1234567890",
  });
  assert.equal(r.success, true);
});

test("importCourseSchema: planId não-cuid → inválido", () => {
  assert.equal(importCourseSchema.safeParse({ planId: "123" }).success, false);
  assert.equal(importCourseSchema.safeParse({ planId: "ckxyz1234567890abcdef0000" }).success, true);
});
