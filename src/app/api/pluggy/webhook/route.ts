import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { pluggyClient } from "@/lib/pluggy";
import {
  syncItem,
  syncAccounts,
  syncTransactions,
  deleteTransactions,
  fullSync,
} from "@/lib/pluggy-sync";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";

/**
 * Pluggy Webhook Endpoint
 * Recebe notificações de eventos do Pluggy (items, transações, etc.)
 * Docs: https://docs.pluggy.ai/docs/webhooks
 *
 * IMPORTANTE: Responder com 2XX em até 5 segundos.
 * Processamento pesado é feito APÓS a resposta (fire-and-forget).
 */

interface PluggyWebhookPayload {
  event: string;
  eventId: string;
  itemId?: string;
  accountId?: string;
  transactionIds?: string[];
  transactionsCreatedAtFrom?: string;
  createdTransactionsLink?: string;
  clientUserId?: string;
  triggeredBy?: "USER" | "CLIENT" | "SYNC" | "INTERNAL";
  connectorId?: number;
  data?: Record<string, unknown>;
}

/**
 * Processa o evento em background (fire-and-forget)
 */
async function processEvent(payload: PluggyWebhookPayload, logId: string) {
  try {
    const { event, itemId, accountId, transactionIds } = payload;

    switch (event) {
      // ── Item events ──────────────────────────────────

      case "item/created":
      case "item/updated":
      case "item/login_succeeded": {
        if (!itemId) break;

        // Verificar se o item existe localmente — se não, auto-criar
        let exists = await prisma.pluggyItem.findUnique({
          where: { pluggyItemId: itemId },
        });

        if (!exists) {
          // Auto-criar: busca dados do item na Pluggy pra descobrir o userId
          try {
            const pluggyItem = await pluggyClient.fetchItem(itemId);
            const userId = payload.clientUserId || pluggyItem.clientUserId;
            if (!userId) {
              console.log(`[Pluggy Webhook] Item ${itemId} sem userId, ignorando`);
              break;
            }
            // Verificar se o userId existe no banco
            const user = await prisma.user.findUnique({ where: { id: userId } });
            if (!user) {
              console.log(`[Pluggy Webhook] userId ${userId} não encontrado, ignorando`);
              break;
            }
            exists = await prisma.pluggyItem.create({
              data: {
                pluggyItemId: itemId,
                connectorName: pluggyItem.connector?.name ?? null,
                connectorId: pluggyItem.connector?.id ?? null,
                status: "CONNECTING",
                userId,
              },
            });
            console.log(`[Pluggy Webhook] Item ${itemId} auto-criado para user ${userId}`);
          } catch (err) {
            console.error(`[Pluggy Webhook] Falha ao auto-criar item ${itemId}:`, err);
            break;
          }
        }

        // Sync completo: item → accounts → transactions
        await fullSync(itemId);

        // Award badge for Pluggy connection (non-blocking)
        const connectedItem = await prisma.pluggyItem.findUnique({
          where: { pluggyItemId: itemId },
          select: { userId: true, status: true },
        });
        if (connectedItem?.status === "CONNECTED") {
          const { checkBadges } = await import("@/lib/badges");
          checkBadges(connectedItem.userId, "pluggy").catch(() => {});
        }
        break;
      }

      case "item/error": {
        if (!itemId) break;
        const item = await prisma.pluggyItem.findUnique({
          where: { pluggyItemId: itemId },
        });
        if (!item) break;

        // Atualizar status para ERROR
        await syncItem(itemId);
        break;
      }

      case "item/deleted": {
        if (!itemId) break;
        // Marcar como DISCONNECTED (manter dados históricos)
        await prisma.pluggyItem.updateMany({
          where: { pluggyItemId: itemId },
          data: { status: "DISCONNECTED", errorMessage: null },
        });
        break;
      }

      case "item/waiting_user_input":
      case "item/waiting_user_action": {
        if (!itemId) break;
        await prisma.pluggyItem.updateMany({
          where: { pluggyItemId: itemId },
          data: { status: "UPDATING" },
        });
        break;
      }

      // ── Transaction events ───────────────────────────

      case "transactions/created":
      case "transactions/updated": {
        if (!accountId) break;
        // Sync transações da conta (com filtro de data se disponível)
        await syncAccounts(itemId!);
        await syncTransactions(
          accountId,
          payload.transactionsCreatedAtFrom?.split("T")[0]
        );
        break;
      }

      case "transactions/deleted": {
        if (!transactionIds?.length) break;
        await deleteTransactions(transactionIds);
        break;
      }

      // ── Connector events ─────────────────────────────

      case "connector/status_updated": {
        // Apenas log, sem ação necessária
        break;
      }

      default: {
        console.log(
          `[Pluggy Webhook] Evento não tratado: ${event}`,
          JSON.stringify(payload)
        );
      }
    }

    // Atualizar log como processado
    await prisma.pluggyWebhookLog.update({
      where: { id: logId },
      data: { status: "processed" },
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(`[Pluggy Webhook] Erro ao processar evento:`, errorMsg);

    // Atualizar log com erro
    await prisma.pluggyWebhookLog
      .update({
        where: { id: logId },
        data: { status: "error", error: errorMsg },
      })
      .catch(() => {});
  }
}

export async function POST(request: NextRequest) {
  try {
    // Open Finance inativo (custo) — ver OPEN_FINANCE_ENABLED. Responde 200 de
    // propósito, e não 401/503: com erro a Pluggy re-tenta e mantém a entrega
    // na fila dela. 200 encerra o ciclo. Nada é processado, nada é gravado, e
    // não logamos — era esse log que produzia 1.698 linhas de ruído.
    if (!OPEN_FINANCE_ENABLED) {
      return NextResponse.json({ received: true, ignored: "open_finance_disabled" });
    }

    // Webhook authentication via secret token in URL
    const webhookSecret = process.env.PLUGGY_WEBHOOK_SECRET;
    if (webhookSecret) {
      const token = new URL(request.url).searchParams.get("token");
      if (token !== webhookSecret) {
        console.log("[Pluggy Webhook] Rejected: invalid or missing token");
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    // Rate limit by IP: max 30 requests per minute
    const ip = getClientIp(request);
    const rl = rateLimit(`pluggy-wh:${ip}`, 30, 60 * 1000);
    if (!rl.success) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const payload: PluggyWebhookPayload = await request.json();

    console.log(
      `[Pluggy Webhook] event=${payload.event} eventId=${payload.eventId} itemId=${payload.itemId ?? "n/a"}`
    );

    // 1. Idempotência: verificar se já processamos este eventId
    if (payload.eventId) {
      const existing = await prisma.pluggyWebhookLog.findFirst({
        where: { eventId: payload.eventId },
      });
      if (existing) {
        console.log(`[Pluggy Webhook] Evento duplicado ignorado: ${payload.eventId}`);
        return NextResponse.json({ received: true });
      }
    }

    // 2. Gravar log de auditoria
    const log = await prisma.pluggyWebhookLog.create({
      data: {
        eventId: payload.eventId,
        event: payload.event,
        itemId: payload.itemId ?? null,
        payload: payload as Record<string, unknown>,
      },
    });

    // 3. Processar em background (fire-and-forget) — responde 200 imediatamente
    processEvent(payload, log.id).catch((err) =>
      console.error("[Pluggy Webhook] Erro não capturado:", err)
    );

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[Pluggy Webhook] Erro ao receber payload:", error);
    return NextResponse.json({ received: true, error: "parse_error" });
  }
}

// Pluggy pode fazer GET para verificar se o endpoint existe
export async function GET() {
  return NextResponse.json({ status: "ok", service: "pluggy-webhook" });
}
