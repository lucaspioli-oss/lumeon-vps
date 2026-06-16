/**
 * Validação constant-time do header `Authorization: Bearer <CRON_SECRET>` do cron.
 * `@/`-free (só node:crypto) → testável.
 *
 * `timingSafeEqual` exige buffers de mesmo tamanho; comparamos comprimento antes
 * (o que vaza apenas o tamanho, não o conteúdo) e curto-circuitamos.
 */

import { timingSafeEqual } from "node:crypto";

export function isAuthorizedCron(
  header: string | null | undefined,
  secret: string | undefined,
): boolean {
  if (!secret) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header ?? "", "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
