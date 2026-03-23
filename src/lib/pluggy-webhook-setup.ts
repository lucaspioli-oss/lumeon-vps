import { pluggyClient } from "./pluggy";

const WEBHOOK_URL = "https://lumeonapp.com/api/pluggy/webhook";

/**
 * Garante que o webhook "all" está registrado na Pluggy.
 * Idempotente — se já existir com a URL correta, não faz nada.
 */
export async function ensureWebhookRegistered(): Promise<void> {
  try {
    const { results } = await pluggyClient.fetchWebhooks();

    const existing = results.find(
      (w) => w.url === WEBHOOK_URL && w.event === "all" && !w.disabledAt
    );

    if (existing) {
      console.log("[Pluggy] Webhook já registrado:", existing.id);
      return;
    }

    // Desativar webhooks antigos com URL diferente ou desabilitados
    for (const w of results) {
      if (w.url !== WEBHOOK_URL || w.disabledAt) {
        try {
          await pluggyClient.deleteWebhook(w.id);
          console.log("[Pluggy] Webhook antigo removido:", w.id);
        } catch {
          // ignore
        }
      }
    }

    const created = await pluggyClient.createWebhook("all", WEBHOOK_URL);
    console.log("[Pluggy] Webhook registrado:", created.id, created.url);
  } catch (err) {
    console.error("[Pluggy] Erro ao registrar webhook:", err);
  }
}
