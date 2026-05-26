import "server-only";

/**
 * Broadcast server-side via HTTP Broadcast API do Supabase Realtime.
 * Stateless (não mantém WebSocket aberto no servidor) — ideal para route
 * handlers. Usa a service_role key e nunca é exposto ao cliente.
 *
 * Fail-safe: NUNCA lança. Se a entrega realtime falhar, a mensagem já foi
 * persistida no banco e aparece no próximo carregamento.
 */
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export async function broadcast(
  topic: string,
  event: string,
  payload: unknown,
): Promise<void> {
  if (!URL || !SERVICE_KEY) {
    console.warn("[broadcast] Supabase env ausente — pulando realtime");
    return;
  }
  try {
    const res = await fetch(`${URL}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
      },
      body: JSON.stringify({ messages: [{ topic, event, payload }] }),
    });
    if (!res.ok) {
      console.warn("[broadcast] HTTP", res.status, await res.text().catch(() => ""));
    }
  } catch (e) {
    console.warn("[broadcast] falhou:", e);
  }
}
