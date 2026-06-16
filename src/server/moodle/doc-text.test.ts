import { test } from "node:test";
import assert from "node:assert/strict";
import { detectFormat } from "./doc-text";

// Só `detectFormat` (puro). `extractText` carrega pdf-parse/mammoth/officeparser via
// import dinâmico e é exercido no teste de integração contra arquivos reais (PMI3340).

test("detectFormat: PDF por mime ou extensão", () => {
  assert.equal(detectFormat("application/pdf", null), "pdf");
  assert.equal(detectFormat(null, "plano.PDF"), "pdf");
});

test("detectFormat: DOCX/PPTX por mime ou extensão", () => {
  assert.equal(
    detectFormat("application/vnd.openxmlformats-officedocument.wordprocessingml.document", null),
    "docx",
  );
  assert.equal(detectFormat(null, "trabalho.docx"), "docx");
  assert.equal(
    detectFormat("application/vnd.openxmlformats-officedocument.presentationml.presentation", null),
    "pptx",
  );
  assert.equal(detectFormat(null, "aula.pptx"), "pptx");
});

test("detectFormat: texto", () => {
  assert.equal(detectFormat("text/plain", null), "text");
  assert.equal(detectFormat(null, "notas.md"), "text");
});

test("detectFormat: legado/desconhecido → unsupported", () => {
  assert.equal(detectFormat("application/msword", "antigo.doc"), "unsupported");
  assert.equal(detectFormat("application/vnd.ms-powerpoint", "antigo.ppt"), "unsupported");
  assert.equal(detectFormat("image/png", "scan.png"), "unsupported");
  assert.equal(detectFormat(null, null), "unsupported");
});
