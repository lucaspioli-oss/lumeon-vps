import { pluggyClient } from "./pluggy";
import { OPEN_FINANCE_ENABLED } from "./feature-flags";

const WEBHOOK_BASE_URL = "https://lumeonapp.com/api/pluggy/webhook";

/**
 * URL completa do webhook — COM o `?token=`.
 *
 * Bug histórico (corrigido em 07/ago/2026): registrávamos a URL sem o token,
 * mas `api/pluggy/webhook/route.ts` rejeita 401 quando o parâmetro não bate
 * com `PLUGGY_WEBHOOK_SECRET`. Resultado: 100% das entregas da Pluggy foram
 * recusadas — 1.698 rejeições no log e ZERO webhooks aceitos desde março.
 * Se o secret não estiver setado, a rota não exige token e a URL crua serve.
 */
function webhookUrl(): string {
  const secret = process.env.PLUGGY_WEBHOOK_SECRET;
  return secret
    ? `${WEBHOOK_BASE_URL}?token=${encodeURIComponent(secret)}`
    : WEBHOOK_BASE_URL;
}

/**
 * Garante que o webhook "all" está registrado na Pluggy.
 * Idempotente — se já existir com a URL correta, não faz nada.
 *
 * No-op enquanto `OPEN_FINANCE_ENABLED` for false: registrar o webhook é
 * justamente o que reabre o fluxo de entrega (e o custo).
 */
export async function ensureWebhookRegistered(): Promise<void> {
  if (!OPEN_FINANCE_ENABLED) return;

  const WEBHOOK_URL = webhookUrl();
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
