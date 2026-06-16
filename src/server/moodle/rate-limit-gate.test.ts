import { test } from "node:test";
import assert from "node:assert/strict";
import { rateLimit } from "../../lib/rate-limit";

/**
 * Demonstra a condição que faz /api/moodle/discover responder 429: o handler faz
 * `if (!rateLimit(key, 10, 60_000).success) return 429`. Aqui exercitamos o mesmo
 * orçamento (10/min) e confirmamos que a 11ª chamada vira `success: false`.
 */
test("rateLimit (orçamento do /discover): 10 OK, 11ª excedida → success false → 429", () => {
  const key = `moodle-discover-test:${Date.now()}:${Math.random()}`;
  for (let i = 0; i < 10; i++) {
    assert.equal(rateLimit(key, 10, 60_000).success, true, `chamada ${i + 1} dentro do orçamento`);
  }
  assert.equal(rateLimit(key, 10, 60_000).success, false, "11ª chamada excede → gate dispara 429");
});
