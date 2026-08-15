/**
 * Webhooks das marcas.
 *
 * A URL é pública. Sem validar assinatura, qualquer um injeta recovery falso e o
 * coach passa a mentir com convicção em cima de dado plantado — por isso payload
 * sem assinatura válida é rejeitado antes de qualquer escrita.
 *
 * O evento é só um GATILHO: em vez de confiar no corpo da notificação, ele dispara
 * uma sincronização curta que rebusca o dado na fonte. Assim o webhook não é um
 * caminho de escrita paralelo com regras próprias.
 */

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { syncWearable } from "./sync";
import { PROVIDERS, type WearableProvider } from "./types";

/** Janela rebuscada quando um evento chega. */
const EVENT_SYNC_DAYS = 3;

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function triggerSync(provider: WearableProvider, externalUserId: string): Promise<void> {
  const integration = await prisma.wearableIntegration.findUnique({
    where: { provider_externalUserId: { provider, externalUserId } },
    select: { userId: true },
  });

  if (!integration) return; // usuário desconhecido — ignora em silêncio

  syncWearable(integration.userId, provider, EVENT_SYNC_DAYS).catch((err) =>
    console.error(`[wearables] ${provider}: sync por webhook falhou:`, err)
  );
}

function rateLimited(request: NextRequest, key: string): boolean {
  return !rateLimit(`${key}:${getClientIp(request)}`, 60, 60 * 1000).success;
}

// ─── Whoop ───────────────────────────────────────────────────

/**
 * Assinatura Whoop: HMAC-SHA256 (base64) de `timestamp + corpo cru`, com o client
 * secret como chave.
 */
export async function handleWhoopWebhook(request: NextRequest): Promise<NextResponse> {
  try {
    if (rateLimited(request, "whoop-wh")) return NextResponse.json({ ok: true });

    const raw = await request.text();
    const signature = request.headers.get("x-whoop-signature");
    const timestamp = request.headers.get("x-whoop-signature-timestamp");
    const secret = PROVIDERS.whoop.clientSecret();

    if (!secret || !signature || !timestamp) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const expected = crypto
      .createHmac("sha256", secret)
      .update(timestamp + raw)
      .digest("base64");

    if (!timingSafeEqualString(signature, expected)) {
      console.warn("[wearables] whoop: assinatura de webhook inválida");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = JSON.parse(raw) as { user_id?: number | string; type?: string };
    if (body.user_id != null) await triggerSync("whoop", String(body.user_id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[wearables] whoop webhook error:", error);
    // 200 mesmo em erro interno: erro nosso não deve gerar retempestade de retries.
    return NextResponse.json({ ok: true });
  }
}

// ─── Polar ───────────────────────────────────────────────────

/**
 * Assinatura Polar: HMAC-SHA256 (hex) do corpo cru, com o `signature_secret_key`
 * devolvido UMA ÚNICA VEZ na criação do webhook (guardado em POLAR_WEBHOOK_SECRET).
 */
export async function handlePolarWebhook(request: NextRequest): Promise<NextResponse> {
  try {
    if (rateLimited(request, "polar-wh")) return NextResponse.json({ ok: true });

    const raw = await request.text();
    const signature = request.headers.get("polar-webhook-signature");
    const secret = process.env.POLAR_WEBHOOK_SECRET;

    if (!secret || !signature) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
    if (!timingSafeEqualString(signature, expected)) {
      console.warn("[wearables] polar: assinatura de webhook inválida");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = JSON.parse(raw) as { event?: string; user_id?: number | string };

    // PING é a validação que o Polar faz ao criar o webhook — precisa de 200.
    if (body.event === "PING") return NextResponse.json({ ok: true });

    if (body.user_id != null) await triggerSync("polar", String(body.user_id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[wearables] polar webhook error:", error);
    return NextResponse.json({ ok: true });
  }
}
