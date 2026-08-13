import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { createOrReuseLinkCode, isPendingLinkCode } from "@/lib/whatsapp-link";

// Vínculo de WhatsApp por mensagem do usuário — substitui o par
// verify-phone/confirm-phone (OTP outbound, morto pelo 131047 da Cloud API).
//
// POST — cria (ou devolve, enquanto válido) o código + o deep link wa.me.
// GET  — poll do app: "a mensagem já chegou?". Precisa ser barato.

/**
 * POST: código de vínculo do usuário logado.
 *
 * Idempotente enquanto houver código pendente: o app chama ao abrir a tela e
 * de novo no "Abrir de novo" — gerar um código diferente a cada toque
 * invalidaria o que o usuário talvez já tenha colado no WhatsApp.
 */
export async function POST(_request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Barato de propósito: nenhuma mensagem é enviada aqui, só uma linha no
    // banco. O limite existe contra abuso, não contra uso normal.
    const rl = rateLimit(`wa-link:${session.user.id}`, 10, 60 * 60 * 1000);
    if (!rl.success) {
      return NextResponse.json(
        { error: "Muitas solicitações. Aguarde alguns minutos." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } }
      );
    }

    const existing = await prisma.settings.findUnique({
      where: { userId: session.user.id },
      select: { whatsappVerified: true },
    });
    if (existing?.whatsappVerified) {
      return NextResponse.json({ error: "ALREADY_VERIFIED" }, { status: 409 });
    }

    const link = await createOrReuseLinkCode(session.user.id);
    if (!link) {
      // Sem número do negócio não há link possível — melhor um erro honesto
      // que um wa.me quebrado que o usuário vai tentar três vezes.
      console.error("[wa-link] Número do negócio indisponível (env + Graph API falharam).");
      return NextResponse.json(
        { error: "WhatsApp indisponível no momento. Tente novamente em instantes." },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      code: link.code,
      deepLink: link.deepLink,
      expiresAt: link.expiresAt.toISOString(),
    });
  } catch (error) {
    console.error("[wa-link] POST error:", error);
    return NextResponse.json({ error: "Falha ao gerar código de vínculo" }, { status: 500 });
  }
}

/** GET: estado do vínculo (endpoint de poll do app — uma leitura de Settings). */
export async function GET(_request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const settings = await prisma.settings.findUnique({
      where: { userId: session.user.id },
      select: {
        whatsappVerified: true,
        whatsappPhone: true,
        whatsappVerifyCode: true,
        whatsappVerifyExp: true,
      },
    });

    if (settings?.whatsappVerified) {
      return NextResponse.json({ verified: true, phone: settings.whatsappPhone });
    }

    if (isPendingLinkCode(settings?.whatsappVerifyCode, settings?.whatsappVerifyExp)) {
      return NextResponse.json({
        verified: false,
        pending: true,
        code: settings!.whatsappVerifyCode,
        expiresAt: settings!.whatsappVerifyExp!.toISOString(),
      });
    }

    return NextResponse.json({ verified: false, pending: false });
  } catch (error) {
    console.error("[wa-link] GET error:", error);
    return NextResponse.json({ error: "Falha ao consultar vínculo" }, { status: 500 });
  }
}
