/**
 * Roteador do cutover v1 → v2.
 *
 * O v1 continua sendo a PORTA DE ENTRADA do WhatsApp (webhook, fila, dedup,
 * transcrição de áudio, mídia). O que este módulo decide é apenas qual CÉREBRO
 * responde: o legado ou o Lu Brain v2.
 *
 * Interruptor por ambiente (sem env, nada muda — o v1 segue atendendo todo mundo):
 *   WHATSAPP_V2_USERS=<userId>[,<userId>...]   → só esses usuários usam o v2
 *   WHATSAPP_V2_ENABLED=1                      → todos usam o v2
 *
 * A ordem recomendada de promoção é: shadow (já rodando) → allowlist com a sua
 * própria conta → geral.
 */

export function isV2EnabledFor(userId: string): boolean {
  const all = process.env.WHATSAPP_V2_ENABLED;
  if (all === "1" || all === "true" || all === "all") return true;

  const allowlist = (process.env.WHATSAPP_V2_USERS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return allowlist.includes(userId);
}
