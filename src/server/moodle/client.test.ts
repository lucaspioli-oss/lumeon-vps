import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  throwIfMoodleException,
  validateLaunchHash,
  callMoodle,
  MoodleTokenInvalidError,
  MoodleApiError,
  MoodleTimeoutError,
  MoodleRedirectBlockedError,
  MoodleLaunchValidationError,
} from "./client";

const SITE = "https://moodle.example.edu";
const TOKEN = "deadbeef-token";

// ── Parser de errorcode (o ponto mais crítico do cliente) ────────────────────

test("throwIfMoodleException: invalidtoken → MoodleTokenInvalidError", () => {
  assert.throws(
    () => throwIfMoodleException({ exception: "moodle_exception", errorcode: "invalidtoken", message: "x" }),
    MoodleTokenInvalidError,
  );
});

test("throwIfMoodleException: accessexception → MoodleTokenInvalidError", () => {
  assert.throws(
    () => throwIfMoodleException({ exception: "x", errorcode: "accessexception", message: "x" }),
    MoodleTokenInvalidError,
  );
});

test("throwIfMoodleException: outro errorcode → MoodleApiError", () => {
  assert.throws(
    () => throwIfMoodleException({ exception: "x", errorcode: "invalidparameter", message: "x" }),
    MoodleApiError,
  );
});

test("throwIfMoodleException: payload válido (sem exception) não lança", () => {
  assert.doesNotThrow(() => throwIfMoodleException({ sitename: "USP", userid: 42 }));
  assert.doesNotThrow(() => throwIfMoodleException([{ id: 1 }]));
});

// ── callMoodle com fetch mockado ─────────────────────────────────────────────

function withMockFetch(impl: typeof fetch, fn: () => Promise<void>) {
  const orig = globalThis.fetch;
  globalThis.fetch = impl;
  return fn().finally(() => {
    globalThis.fetch = orig;
  });
}

test("callMoodle: HTTP 200 com errorcode invalidtoken → MoodleTokenInvalidError", async () => {
  await withMockFetch(
    async () =>
      ({ status: 200, ok: true, json: async () => ({ exception: "x", errorcode: "invalidtoken", message: "revoked" }) }) as Response,
    async () => {
      await assert.rejects(
        () => callMoodle(SITE, TOKEN, "core_webservice_get_site_info"),
        MoodleTokenInvalidError,
      );
    },
  );
});

test("callMoodle: happy path retorna o dado parseado", async () => {
  await withMockFetch(
    async () => ({ status: 200, ok: true, json: async () => ({ sitename: "USP", userid: 7 }) }) as Response,
    async () => {
      const info = await callMoodle<{ sitename: string }>(SITE, TOKEN, "core_webservice_get_site_info");
      assert.equal(info.sitename, "USP");
    },
  );
});

test("callMoodle: redirect 3xx → MoodleRedirectBlockedError (anti-SSRF)", async () => {
  await withMockFetch(
    async () => ({ status: 302, ok: false, json: async () => ({}) }) as Response,
    async () => {
      await assert.rejects(() => callMoodle(SITE, TOKEN, "core_webservice_get_site_info"), MoodleRedirectBlockedError);
    },
  );
});

test("callMoodle: timeout (AbortSignal) → MoodleTimeoutError após retries", async () => {
  await withMockFetch(
    async () => {
      const e = new Error("aborted");
      e.name = "TimeoutError";
      throw e;
    },
    async () => {
      await assert.rejects(() => callMoodle(SITE, TOKEN, "core_webservice_get_site_info"), MoodleTimeoutError);
    },
  );
});

// ── validateLaunchHash ───────────────────────────────────────────────────────
// Algoritmo do Moodle: siteid = md5(wwwroot + passport); base64(siteid:::token:::priv).
// O wwwroot canônico vem de getSiteInfo (fetch mockado abaixo).

function buildEncodedToken(canonicalSiteUrl: string, passport: string, token: string, priv?: string): string {
  const siteid = createHash("md5").update(`${canonicalSiteUrl}${passport}`).digest("hex");
  const decoded = priv ? `${siteid}:::${token}:::${priv}` : `${siteid}:::${token}`;
  return Buffer.from(decoded, "utf8").toString("base64");
}

// Mock de fetch que responde como getSiteInfo, devolvendo o wwwroot canônico.
function siteInfoFetch(canonicalSiteUrl: string, userid = 42): typeof fetch {
  return (async () =>
    ({
      status: 200,
      ok: true,
      json: async () => ({ sitename: "USP", username: "aluno", userid, siteurl: canonicalSiteUrl }),
    }) as Response) as unknown as typeof fetch;
}

const CANONICAL = "https://moodle.example.edu"; // wwwroot sem trailing slash

test("validateLaunchHash: siteid válido extrai token, privateToken e siteInfo", async () => {
  const passport = "812.4471";
  const encoded = buildEncodedToken(CANONICAL, passport, "real-token", "priv-token");
  // user digitou com trailing slash — validação usa o canônico de getSiteInfo, não o digitado
  await withMockFetch(siteInfoFetch(CANONICAL), async () => {
    const out = await validateLaunchHash(encoded, passport, "https://moodle.example.edu/");
    assert.equal(out.token, "real-token");
    assert.equal(out.privateToken, "priv-token");
    assert.equal(out.siteInfo.userid, 42);
    assert.equal(out.siteInfo.siteurl, CANONICAL);
  });
});

test("validateLaunchHash: privateToken ausente → null", async () => {
  const passport = "1";
  const encoded = buildEncodedToken(CANONICAL, passport, "only-token");
  await withMockFetch(siteInfoFetch(CANONICAL), async () => {
    const out = await validateLaunchHash(encoded, passport, CANONICAL);
    assert.equal(out.token, "only-token");
    assert.equal(out.privateToken, null);
  });
});

test("validateLaunchHash: passport divergente → MoodleLaunchValidationError", async () => {
  const encoded = buildEncodedToken(CANONICAL, "111", "t");
  await withMockFetch(siteInfoFetch(CANONICAL), async () => {
    await assert.rejects(() => validateLaunchHash(encoded, "999", CANONICAL), MoodleLaunchValidationError);
  });
});

test("validateLaunchHash: wwwroot canônico divergente → MoodleLaunchValidationError", async () => {
  // siteid foi gerado com um wwwroot; getSiteInfo devolve outro → não bate
  const encoded = buildEncodedToken(CANONICAL, "5", "t");
  await withMockFetch(siteInfoFetch("https://outro.moodle.edu"), async () => {
    await assert.rejects(() => validateLaunchHash(encoded, "5", CANONICAL), MoodleLaunchValidationError);
  });
});

test("validateLaunchHash: formato inválido → MoodleLaunchValidationError (sem chamar getSiteInfo)", async () => {
  await withMockFetch(
    (async () => {
      throw new Error("getSiteInfo não deveria ser chamado");
    }) as unknown as typeof fetch,
    async () => {
      await assert.rejects(() => validateLaunchHash("###", "1", CANONICAL), MoodleLaunchValidationError);
    },
  );
});
