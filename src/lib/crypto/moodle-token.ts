/**
 * Cifragem de tokens Moodle at rest — AES-256-GCM.
 *
 * Tokens de web service do Moodle são credenciais de longa duração (não expiram
 * por padrão). Guardá-los em claro no banco seria equivalente a guardar senha em
 * claro. Este helper cifra/decifra com AES-256-GCM (confidencialidade + integridade
 * autenticada via tag).
 *
 * Formato armazenado (string única, partes separadas por "."):
 *
 *     v1.<base64(iv)>.<base64(authTag)>.<base64(ciphertext)>
 *
 * - `v1` é o prefixo de versão. Rotação de chave (futuro) = re-cifrar tudo e
 *   bumpar para `v2`, mantendo o decrypt capaz de ler versões antigas.
 * - `iv` (nonce) tem 12 bytes aleatórios POR REGISTRO (requisito do GCM).
 * - `authTag` tem 16 bytes.
 *
 * Chave: env `MOODLE_TOKEN_ENC_KEY`, **base64 padrão de 32 bytes (44 chars com
 * padding `=`)**. Apenas base64 — hex é recusado de propósito para não haver
 * ambiguidade de formato. Gerar com: `openssl rand -base64 32`.
 *
 * A chave é validada NO CARREGAMENTO DO MÓDULO (top-level): se faltar ou tiver
 * tamanho errado, o processo falha no boot do Next — não numa request arbitrária.
 *
 * Limitações conscientes do MVP (ver docs/moodle-integration-spec.md):
 * - Sem rotação automática de chave (rotação = re-encrypt all + bump de prefixo).
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12; // nonce recomendado para GCM
const KEY_BYTES = 32; // AES-256
const VERSION = "v1";

/**
 * Decodifica e valida a chave de cifragem a partir do valor cru da env.
 * Função pura e exportada para teste — não lê `process.env` por dentro.
 *
 * @throws Error se a chave faltar, não for base64 válido ou não tiver 32 bytes.
 */
export function parseEncKey(raw: string | undefined): Buffer {
  if (!raw || raw.trim() === "") {
    throw new Error(
      "MOODLE_TOKEN_ENC_KEY ausente. Gere com `openssl rand -base64 32` e defina no .env.",
    );
  }
  const trimmed = raw.trim();
  // Recusa hex explicitamente: base64 padrão de 32 bytes tem 44 chars com padding.
  if (!/^[A-Za-z0-9+/]{43}=$/.test(trimmed)) {
    throw new Error(
      "MOODLE_TOKEN_ENC_KEY deve ser base64 padrão de 32 bytes (44 chars, ex.: saída de `openssl rand -base64 32`). Hex não é aceito.",
    );
  }
  const key = Buffer.from(trimmed, "base64");
  if (key.length !== KEY_BYTES) {
    throw new Error(
      `MOODLE_TOKEN_ENC_KEY deve decodificar para ${KEY_BYTES} bytes; veio ${key.length}.`,
    );
  }
  return key;
}

// Validação no carregamento do módulo — falha cedo, no boot.
const KEY = parseEncKey(process.env.MOODLE_TOKEN_ENC_KEY);

/**
 * Cifra um token (ou qualquer string sensível).
 *
 * @param plaintext valor em claro
 * @param aad  Additional Authenticated Data opcional. Quando informado, o mesmo
 *   `aad` é obrigatório no decrypt — usar para amarrar o ciphertext a um contexto
 *   (ex.: `userId:connectionId`) e impedir que um ciphertext seja "trocado" para
 *   outra linha. Reservado para a Fase 3; não usado ainda.
 */
export function encryptToken(plaintext: string, aad?: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, KEY, iv);
  if (aad) cipher.setAAD(Buffer.from(aad, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [
    VERSION,
    iv.toString("base64"),
    authTag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(".");
}

/**
 * Decifra um valor produzido por {@link encryptToken}.
 *
 * @throws Error se o formato/versão for inválido ou a tag de autenticação não bater
 *   (valor adulterado, chave errada, ou `aad` ausente/divergente).
 */
export function decryptToken(stored: string, aad?: string): string {
  const parts = stored.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Formato de token cifrado inválido ou versão não suportada.");
  }
  const [, ivB64, tagB64, ctB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(ctB64, "base64");

  const decipher = createDecipheriv(ALGORITHM, KEY, iv);
  if (aad) decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(authTag);
  // decipher.final() lança se a tag não validar — integridade garantida.
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
