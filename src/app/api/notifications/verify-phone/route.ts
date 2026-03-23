import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { sendTextMessage, normalizePhone, isValidE164, resolveBrazilianPhone } from "@/lib/whatsapp";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Rate limit: max 3 OTP sends per hour per user
    const rl = rateLimit(`otp-send:${session.user.id}`, 3, 60 * 60 * 1000);
    if (!rl.success) {
      return NextResponse.json(
        { error: "Muitas solicitações. Aguarde antes de solicitar outro código." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } }
      );
    }

    const { phone } = await request.json();
    const normalized = normalizePhone(phone || "");

    if (!isValidE164(normalized)) {
      return NextResponse.json(
        { error: "Número inválido. Use formato +5585999999999" },
        { status: 400 }
      );
    }

    // Para números brasileiros com 9 após o DDD, verifica quais formatos existem no WhatsApp
    const { phoneToSave, phonesToSend } = await resolveBrazilianPhone(normalized);

    // Gera código de 6 dígitos
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 min

    // Salva o número correto
    await prisma.settings.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        whatsappPhone: phoneToSave,
        whatsappVerifyCode: code,
        whatsappVerifyExp: expiresAt,
        whatsappVerified: false,
      },
      update: {
        whatsappPhone: phoneToSave,
        whatsappVerifyCode: code,
        whatsappVerifyExp: expiresAt,
        whatsappVerified: false,
      },
    });

    const otpMessage = `Seu código de verificação Lumeon: *${code}*\n\nEsse código expira em 10 minutos.`;

    // Envia para o(s) número(s) correto(s) — pode ser 1 ou 2 se ambos existirem no WhatsApp
    await sendTextMessage(phonesToSend[0], otpMessage);
    for (const extra of phonesToSend.slice(1)) {
      sendTextMessage(extra, otpMessage).catch(() => {});
    }

    return NextResponse.json({ ok: true, phone: phoneToSave });
  } catch (error) {
    console.error("verify-phone error:", error);
    return NextResponse.json(
      { error: "Falha ao enviar código de verificação" },
      { status: 500 }
    );
  }
}
