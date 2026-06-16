import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fetchMoodleFile,
  hostnameOf,
  sameHost,
  withToken,
  filenameFromDisposition,
  MoodleFileSsrfError,
  MoodleFileTooLargeError,
  MoodleFileHttpError,
  MoodleFileTimeoutError,
  MoodleFileError,
} from "./file-fetch";

const SITE = "https://moodle.edu";

// ── Helpers puros ───────────────────────────────────────────────────────────────

test("hostnameOf / sameHost", () => {
  assert.equal(hostnameOf("https://A.EDU/x"), "a.edu");
  assert.equal(hostnameOf("não-url"), null);
  assert.equal(sameHost("https://a.edu/1", "https://a.edu/2"), true);
  assert.equal(sameHost("https://a.edu", "https://b.edu"), false);
});

test("withToken: anexa ? ou & e não duplica", () => {
  assert.equal(withToken("https://a.edu/f", "T"), "https://a.edu/f?token=T");
  assert.equal(withToken("https://a.edu/f?x=1", "T"), "https://a.edu/f?x=1&token=T");
  assert.equal(withToken("https://a.edu/f?token=Z", "T"), "https://a.edu/f?token=Z");
});

test("filenameFromDisposition: filename e filename*", () => {
  assert.equal(filenameFromDisposition('attachment; filename="plano.pdf"'), "plano.pdf");
  assert.equal(filenameFromDisposition("attachment; filename*=UTF-8''pl%20ano.pdf"), "pl ano.pdf");
  assert.equal(filenameFromDisposition(null), null);
});

// ── Fakes de fetch ──────────────────────────────────────────────────────────────

function bytesResponse(n: number, headers: Record<string, string> = {}): Response {
  return new Response(new Uint8Array(n), { status: 200, headers });
}

/** Resposta em stream SEM content-length (testa o cap por streaming). */
function streamResponse(total: number, headers: Record<string, string> = {}): Response {
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= total) return controller.close();
      const n = Math.min(1024, total - sent);
      controller.enqueue(new Uint8Array(n));
      sent += n;
    },
  });
  return new Response(stream, { status: 200, headers });
}

// ── fetchMoodleFile ─────────────────────────────────────────────────────────────

test("fetchMoodleFile: bloqueia host diferente (SSRF) sem chamar fetch", async () => {
  let called = false;
  await assert.rejects(
    fetchMoodleFile(SITE, "T", "https://evil.com/x.pdf", {
      fetchImpl: async () => {
        called = true;
        return bytesResponse(1);
      },
    }),
    MoodleFileSsrfError,
  );
  assert.equal(called, false);
});

test("fetchMoodleFile: protocolo não-http bloqueado", async () => {
  await assert.rejects(
    fetchMoodleFile(SITE, "T", "file:///etc/passwd", { fetchImpl: async () => bytesResponse(1) }),
    MoodleFileSsrfError,
  );
});

test("fetchMoodleFile: caminho feliz devolve buffer/mime/fileName e anexa token", async () => {
  let seenUrl = "";
  const res = await fetchMoodleFile(SITE, "TOKEN", "https://moodle.edu/pluginfile/x.pdf", {
    fetchImpl: async (url) => {
      seenUrl = String(url);
      return bytesResponse(2048, {
        "content-type": "application/pdf",
        "content-disposition": 'attachment; filename="x.pdf"',
      });
    },
  });
  assert.match(seenUrl, /token=TOKEN/);
  assert.equal(res.bytes, 2048);
  assert.equal(res.mimeType, "application/pdf");
  assert.equal(res.fileName, "x.pdf");
});

test("fetchMoodleFile: segue redirect do MESMO host", async () => {
  let n = 0;
  const res = await fetchMoodleFile(SITE, "T", "https://moodle.edu/a.pdf", {
    fetchImpl: async (url) => {
      n++;
      if (String(url).includes("/a.pdf")) {
        return new Response(null, { status: 302, headers: { location: "https://moodle.edu/real.pdf" } });
      }
      return bytesResponse(10, { "content-type": "application/pdf" });
    },
  });
  assert.equal(n, 2);
  assert.equal(res.bytes, 10);
});

test("fetchMoodleFile: redirect cross-host bloqueado", async () => {
  await assert.rejects(
    fetchMoodleFile(SITE, "T", "https://moodle.edu/a.pdf", {
      fetchImpl: async () =>
        new Response(null, { status: 302, headers: { location: "https://evil.com/x" } }),
    }),
    MoodleFileSsrfError,
  );
});

test("fetchMoodleFile: rejeita por Content-Length acima do limite", async () => {
  await assert.rejects(
    fetchMoodleFile(SITE, "T", "https://moodle.edu/big.pdf", {
      maxBytes: 1000,
      fetchImpl: async () => bytesResponse(50, { "content-length": "999999" }),
    }),
    MoodleFileTooLargeError,
  );
});

test("fetchMoodleFile: rejeita por streaming acima do limite (sem content-length)", async () => {
  await assert.rejects(
    fetchMoodleFile(SITE, "T", "https://moodle.edu/big.pdf", {
      maxBytes: 2000,
      fetchImpl: async () => streamResponse(10000),
    }),
    MoodleFileTooLargeError,
  );
});

test("fetchMoodleFile: HTTP 404 → MoodleFileHttpError", async () => {
  await assert.rejects(
    fetchMoodleFile(SITE, "T", "https://moodle.edu/x.pdf", {
      fetchImpl: async () => new Response("não achou", { status: 404 }),
    }),
    MoodleFileHttpError,
  );
});

test("fetchMoodleFile: timeout (AbortError) → MoodleFileTimeoutError", async () => {
  await assert.rejects(
    fetchMoodleFile(SITE, "T", "https://moodle.edu/x.pdf", {
      fetchImpl: async () => {
        const e = new Error("aborted");
        e.name = "TimeoutError";
        throw e;
      },
    }),
    MoodleFileTimeoutError,
  );
});

test("fetchMoodleFile: erro de rede genérico → MoodleFileError", async () => {
  await assert.rejects(
    fetchMoodleFile(SITE, "T", "https://moodle.edu/x.pdf", {
      fetchImpl: async () => {
        throw new Error("ECONNRESET");
      },
    }),
    MoodleFileError,
  );
});
