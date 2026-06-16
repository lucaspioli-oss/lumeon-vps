import { test } from "node:test";
import assert from "node:assert/strict";
import { isAuthorizedCron } from "./cron-auth";

const SECRET = "s3cr3t-cron-value";

test("isAuthorizedCron: Bearer correto → true", () => {
  assert.equal(isAuthorizedCron(`Bearer ${SECRET}`, SECRET), true);
});

test("isAuthorizedCron: header ausente → false (cron não roda)", () => {
  assert.equal(isAuthorizedCron(null, SECRET), false);
  assert.equal(isAuthorizedCron(undefined, SECRET), false);
  assert.equal(isAuthorizedCron("", SECRET), false);
});

test("isAuthorizedCron: Bearer errado → false", () => {
  assert.equal(isAuthorizedCron("Bearer errado", SECRET), false);
  assert.equal(isAuthorizedCron(SECRET, SECRET), false, "sem prefixo Bearer");
});

test("isAuthorizedCron: CRON_SECRET não configurado → false", () => {
  assert.equal(isAuthorizedCron(`Bearer ${SECRET}`, undefined), false);
  assert.equal(isAuthorizedCron(`Bearer ${SECRET}`, ""), false);
});
