import { NextRequest, NextResponse } from "next/server";
import { appendFile, mkdir } from "fs/promises";
import {
  getWebhookVerifyToken,
  verifyWebhookSignature,
  mapCloudMessageToBaileys,
  type CloudInboundMessage,
} from "@/lib/whatsapp-cloud";
import { handleIncomingMessage } from "@/lib/whatsapp-bot";
import { tryConsumeLinkCode } from "@/lib/whatsapp-link";
import { incrementCounter } from "@/lib/metrics";

// Reactions do usuário a mensagens da Lu = feedback de qualidade a custo zero
// (👎 marca resposta ruim para revisão). Log em caminho ABSOLUTO fora do
// working tree — sobrevive aos deploys blue/green.
const FEEDBACK_LOG_DIR = "/home/ubuntu/logs";
const FEEDBACK_LOG_FILE = `${FEEDBACK_LOG_DIR}/wpp-feedback.jsonl`;

async function logReactionFeedback(m: CloudInboundMessage): Promise<void> {
  try {
    await mkdir(FEEDBACK_LOG_DIR, { recursive: true });
    const record = {
      ts: new Date().toISOString(),
      from: m.from,
      emoji: m.reaction?.emoji || null, // null = reaction removida
      targetMessageId: m.reaction?.message_id || null,
    };
    await appendFile(FEEDBACK_LOG_FILE, JSON.stringify(record) + "\n", "utf8");
    incrementCounter("whatsapp_reactions_received_total");
  } catch (err) {
    console.error("[wa-webhook] Falha ao registrar reaction:", err);
  }
}

// Webhook da Meta Cloud API (WhatsApp Business Platform).
//
// GET  — handshake de verificação: a Meta manda hub.verify_token + hub.challenge
//        ao salvar a URL no painel do app; respondemos o challenge se o token bate.
// POST — eventos. `messages` (inbound do usuário) vira proto.IWebMessageInfo via
//        mapCloudMessageToBaileys e segue para o whatsapp-bot SEM MUDANÇA no bot.
//        `statuses` (sent/delivered/read/failed) só gera métrica/log.
//
// Regras da Meta: responder 200 rápido (processamento pesado é fire-and-forget;
// o dedup por message id no bot absorve retries) e validar X-Hub-Signature-256.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  const expected = getWebhookVerifyToken();
  if (mode === "subscribe" && expected && token === expected && challenge) {
    console.log("[wa-webhook] Handshake de verificação OK.");
    return new NextResponse(challenge, { status: 200 });
  }
  console.warn("[wa-webhook] Handshake recusado (verify_token não confere).");
  return new NextResponse("Forbidden", { status: 403 });
}

interface CloudStatus {
  id?: string;
  status?: string;
  recipient_id?: string;
  errors?: Array<{ code?: number; title?: string; error_data?: { details?: string } }>;
}

interface CloudWebhookBody {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        messages?: CloudInboundMessage[];
        statuses?: CloudStatus[];
      };
    }>;
  }>;
}

export async function POST(request: NextRequest) {
  const raw = await request.text();

  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyWebhookSignature(raw, signature)) {
    console.warn("[wa-webhook] Assinatura inválida — POST descartado.");
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let body: CloudWebhookBody;
  try {
    body = JSON.parse(raw) as CloudWebhookBody;
  } catch {
    return NextResponse.json({ received: true });
  }

  try {
    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== "messages") continue;
        const value = change.value;

        for (const m of value?.messages ?? []) {
          // Reaction não vai para o bot (não é comando) — vira feedback logado.
          if (m.type === "reaction") {
            logReactionFeedback(m).catch(() => {});
            continue;
          }
          // Vínculo de número ("Vincular Lumeon LUM-XXXX") é consumido antes do
          // bot: não é comando, é a prova de posse do número. Uma query
          // indexada por código — só roda se o texto casar o padrão.
          const linked = await tryConsumeLinkCode(m).catch((err) => {
            console.error("[wa-webhook] Erro no vínculo por código:", err);
            return false;
          });
          if (linked) continue;

          const mapped = mapCloudMessageToBaileys(m);
          if (!mapped) continue;
          incrementCounter("whatsapp_messages_received_total");
          // Fire-and-forget: a Meta espera 200 em segundos; o bot pode levar
          // 10s+ (LLM). Retry da Meta é absorvido pelo dedup por msg id no bot.
          handleIncomingMessage(mapped.msg, mapped.jid).catch((err) => {
            console.error("[wa-webhook] Bot handler error:", err);
          });
        }

        for (const s of value?.statuses ?? []) {
          if (s.status === "failed") {
            incrementCounter("whatsapp_delivery_failed_total");
            const err = s.errors?.[0];
            console.error(
              `[wa-webhook] Entrega FALHOU para ${s.recipient_id} (msg ${s.id}): ` +
                `code=${err?.code ?? "?"} ${err?.title ?? ""} ${err?.error_data?.details ?? ""}`
            );
          }
        }
      }
    }
  } catch (err) {
    // Nunca devolver 5xx por erro nosso de processamento — a Meta pausa o
    // webhook depois de falhas repetidas. Logar e seguir.
    console.error("[wa-webhook] Erro processando evento:", err);
  }

  return NextResponse.json({ received: true });
}
