import { test } from "node:test";
import assert from "node:assert/strict";
import { mapLaunchError } from "./launch-errors";
import {
  MoodleLaunchValidationError,
  MoodleTokenInvalidError,
  MoodleTimeoutError,
  MoodleRedirectBlockedError,
  MoodleApiError,
} from "./client";

test("mapLaunchError: validação de launch (passport/formato) → 400", () => {
  const m = mapLaunchError(new MoodleLaunchValidationError());
  assert.equal(m?.status, 400);
  assert.equal(m?.error, "Callback inválido. Tente conectar novamente.");
});

test("mapLaunchError: token já inválido → 400 com mensagem distinta", () => {
  const m = mapLaunchError(new MoodleTokenInvalidError("invalidtoken", "x"));
  assert.equal(m?.status, 400);
  assert.equal(m?.error, "Sessão Moodle expirou antes de salvar. Tente novamente.");
  assert.notEqual(m?.error, "Callback inválido. Tente conectar novamente.");
});

test("mapLaunchError: timeout/redirect → 502", () => {
  assert.equal(mapLaunchError(new MoodleTimeoutError())?.status, 502);
  assert.equal(mapLaunchError(new MoodleRedirectBlockedError())?.status, 502);
});

test("mapLaunchError: erro não reconhecido → null (handler usa 500)", () => {
  assert.equal(mapLaunchError(new MoodleApiError("x", "y")), null);
  assert.equal(mapLaunchError(new Error("boom")), null);
});
