import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Token assinado (HMAC-SHA256) para links de unsubscribe de e-mail.
 * Formato: `${userId}.${hmacBase64Url}` — stateless, não precisa de tabela de
 * tokens. A chave é o NEXTAUTH_SECRET (já presente no ambiente).
 */
const SECRET = process.env.NEXTAUTH_SECRET || process.env.CRON_SECRET || "lumeon-email";

function b64url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function sign(userId: string): string {
  return b64url(createHmac("sha256", SECRET).update(userId).digest());
}

export function signEmailToken(userId: string): string {
  return `${userId}.${sign(userId)}`;
}

/** Verifica o token e devolve o userId, ou null se inválido. */
export function verifyEmailToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const idx = token.lastIndexOf(".");
  if (idx <= 0) return null;
  const userId = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = sign(userId);
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return null;
  return timingSafeEqual(a, b) ? userId : null;
}

/** URL completa de unsubscribe para um usuário. */
export function buildUnsubscribeUrl(userId: string): string {
  const base = process.env.NEXTAUTH_URL || "https://lumeonapp.com";
  return `${base}/api/email/unsubscribe?token=${encodeURIComponent(signEmailToken(userId))}`;
}
