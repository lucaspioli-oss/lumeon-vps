import { test } from "node:test";
import assert from "node:assert/strict";
import { encryptToken, decryptToken, parseEncKey } from "./moodle-token";

test("round-trip: decrypt(encrypt(x)) === x", () => {
  const plain = "abc123:moodle-token:xyz";
  const restored = decryptToken(encryptToken(plain));
  assert.equal(restored, plain);
});

test("cada cifragem usa IV novo (ciphertexts diferentes para o mesmo plaintext)", () => {
  const a = encryptToken("same");
  const b = encryptToken("same");
  assert.notEqual(a, b);
  assert.equal(decryptToken(a), "same");
  assert.equal(decryptToken(b), "same");
});

test("rejeita ciphertext com tag de autenticação adulterada", () => {
  const enc = encryptToken("sensitive");
  const parts = enc.split(".");
  // corrompe 1 byte da tag (parte [2])
  const tag = Buffer.from(parts[2], "base64");
  tag[0] ^= 0xff;
  parts[2] = tag.toString("base64");
  assert.throws(() => decryptToken(parts.join(".")));
});

test("AAD: decrypt falha se o aad não bater", () => {
  const enc = encryptToken("secret", "user-1:conn-1");
  assert.equal(decryptToken(enc, "user-1:conn-1"), "secret");
  assert.throws(() => decryptToken(enc, "user-2:conn-9"));
  assert.throws(() => decryptToken(enc)); // sem aad também falha
});

test("rejeita formato/versão inválidos", () => {
  assert.throws(() => decryptToken("v2.aaa.bbb.ccc"));
  assert.throws(() => decryptToken("not-a-valid-blob"));
});

test("parseEncKey: erro se ausente", () => {
  assert.throws(() => parseEncKey(undefined), /ausente/);
  assert.throws(() => parseEncKey(""), /ausente/);
});

test("parseEncKey: recusa hex e tamanho errado, aceita base64 de 32 bytes", () => {
  // 64 chars hex = formato proibido
  assert.throws(() => parseEncKey("a".repeat(64)), /base64/);
  // base64 curto (16 bytes)
  assert.throws(() => parseEncKey(Buffer.alloc(16).toString("base64")));
  // base64 válido de 32 bytes não lança
  assert.doesNotThrow(() => parseEncKey(Buffer.alloc(32, 7).toString("base64")));
});
