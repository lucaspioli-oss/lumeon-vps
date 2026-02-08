import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  syncItem,
  syncAccounts,
  syncTransactions,
  deleteTransactions,
  fullSync,
} from "@/lib/pluggy-sync";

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
        // Verificar se o item existe localmente
        const exists = await prisma.pluggyItem.findUnique({
          where: { pluggyItemId: itemId },
        });
        if (!exists) break;

        // Sync completo: item → accounts → transactions
        await fullSync(itemId);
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
    const payload: PluggyWebhookPayload = await request.json();

    console.log(
      `[Pluggy Webhook] event=${payload.event} eventId=${payload.eventId} itemId=${payload.itemId ?? "n/a"}`
    );

    // 1. Gravar log de auditoria (sem dados sensíveis)
    const log = await prisma.pluggyWebhookLog.create({
      data: {
        eventId: payload.eventId,
        event: payload.event,
        itemId: payload.itemId ?? null,
        payload: payload as Record<string, unknown>,
      },
    });

    // 2. Processar em background (fire-and-forget) — responde 200 imediatamente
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
