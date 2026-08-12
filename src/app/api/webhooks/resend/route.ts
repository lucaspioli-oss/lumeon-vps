import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * POST /api/webhooks/resend?secret=<RESEND_WEBHOOK_SECRET>
 *
 * Recebe eventos de e-mail da Resend (delivered/opened/clicked/bounced/
 * complained) e grava em EmailEvent, correlacionando pelo id da mensagem
 * (data.email_id == EmailEvent.externalId do envio). Em bounce/complaint,
 * marca Settings.emailOptOut p/ suprimir envios futuros (higiene de lista).
 *
 * Auth: segredo compartilhado na query (?secret=...), comparado em tempo
 * constante com RESEND_WEBHOOK_SECRET. Fail-closed se a env não estiver setada
 * (a ativação — criar o webhook no painel Resend com este secret — é do @devops).
 */

const TYPE_TO_KIND: Record<string, string> = {
  "email.delivered": "delivered",
  "email.opened": "opened",
  "email.clicked": "clicked",
  "email.bounced": "bounced",
  "email.complained": "complained",
};

function authorized(req: NextRequest): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return false;
  const got = req.nextUrl.searchParams.get("secret") || "";
  const a = Buffer.from(got, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let event: { type?: string; data?: { email_id?: string; to?: string | string[] } };
  try {
    event = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const kind = event.type ? TYPE_TO_KIND[event.type] : undefined;
  const externalId = event.data?.email_id || null;
  if (!kind) return NextResponse.json({ ok: true, ignored: event.type ?? null });

  // Correlaciona com o envio (EmailEvent kind="sent") p/ recuperar userId/emailKey.
  const origin = externalId
    ? await prisma.emailEvent.findFirst({ where: { externalId, kind: "sent" }, select: { userId: true, emailKey: true } })
    : null;

  const toAddr = Array.isArray(event.data?.to) ? event.data?.to[0] : event.data?.to;

  await prisma.emailEvent
    .create({
      data: {
        userId: origin?.userId ?? null,
        email: toAddr ?? null,
        emailKey: origin?.emailKey ?? "unknown",
        externalId,
        kind,
      },
    })
    .catch((err) => console.error("[webhooks/resend] EmailEvent create:", err));

  // Higiene de lista: bounce duro / reclamação de spam → opt-out automático.
  if ((kind === "bounced" || kind === "complained") && origin?.userId) {
    await prisma.settings
      .updateMany({ where: { userId: origin.userId }, data: { emailOptOut: true, emailOptOutAt: new Date() } })
      .catch((err) => console.error("[webhooks/resend] opt-out:", err));
  }

  return NextResponse.json({ ok: true, kind });
}
