/**
 * Ponte entre o bot de WhatsApp do Lumeon e o Lumeon Agent Gateway (porta 3080).
 *
 * Quando o número do administrador escreve, a mensagem é oferecida ao gateway:
 * - "modo agente" / "modo lumeon" alternam o comportamento (estado fica no gateway)
 * - no modo agente, o gateway assume a conversa (Claude Code na VPS)
 * - no modo lumeon (ou gateway fora do ar), o bot normal segue o fluxo
 */

const GATEWAY_URL = process.env.AGENT_GATEWAY_URL || "http://127.0.0.1:3080";
const GATEWAY_SECRET = process.env.AGENT_GATEWAY_SECRET || "";
const ADMIN_PHONE = (process.env.AGENT_ADMIN_PHONE || "").replace(/\D/g, "");

export function isAgentAdminPhone(phone: string): boolean {
  if (!ADMIN_PHONE || !GATEWAY_SECRET) return false;
  return phone.replace(/\D/g, "") === ADMIN_PHONE;
}

/**
 * Encaminha a mensagem ao gateway. Retorna true se o gateway tratou
 * (a mensagem NÃO deve seguir para o bot normal do Lumeon).
 */
export async function tryForwardToAgent(
  phone: string,
  text: string,
  kind: "text" | "audio" | "image",
): Promise<boolean> {
  try {
    const res = await fetch(`${GATEWAY_URL}/internal/whatsapp/inbound`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-agent-secret": GATEWAY_SECRET,
      },
      body: JSON.stringify({ phone: phone.replace(/\D/g, ""), text, kind }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { handled?: boolean };
    return data.handled === true;
  } catch (error) {
    // Gateway fora do ar — o bot normal assume, sem quebrar nada
    console.error("[agent-bridge] Gateway indisponível:", error);
    return false;
  }
}
