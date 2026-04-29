import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { sendTextMessage } from "@/lib/whatsapp";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Rate limit: max 5 OTP confirmation attempts per 10 minutes
    const rl = rateLimit(`otp-confirm:${session.user.id}`, 5, 10 * 60 * 1000);
    if (!rl.success) {
      await prisma.settings.update({
        where: { userId: session.user.id },
        data: { whatsappVerifyCode: null, whatsappVerifyExp: null },
      }).catch(() => {});
      return NextResponse.json(
        { error: "Muitas tentativas. Solicite um novo código." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } }
      );
    }

    const { code } = await request.json();

    const settings = await prisma.settings.findUnique({
      where: { userId: session.user.id },
    });

    if (!settings?.whatsappVerifyCode || !settings?.whatsappVerifyExp) {
      return NextResponse.json(
        { error: "Nenhum código pendente. Solicite um novo." },
        { status: 400 }
      );
    }

    if (new Date() > settings.whatsappVerifyExp) {
      return NextResponse.json(
        { error: "Código expirado. Solicite um novo." },
        { status: 400 }
      );
    }

    // Check if this is a two-code verification (JSON format)
    let verifiedPhone: string | null = null;

    try {
      const verifyData = JSON.parse(settings.whatsappVerifyCode);
      if (verifyData.com9 && verifyData.sem9) {
        // Two-code system: check which code matches to determine correct number
        if (code === verifyData.com9) {
          verifiedPhone = verifyData.phoneCom9;
          console.log(`[confirm-phone] Matched COM 9: ${verifiedPhone}`);
        } else if (code === verifyData.sem9) {
          verifiedPhone = verifyData.phoneSem9;
          console.log(`[confirm-phone] Matched SEM 9: ${verifiedPhone}`);
        } else {
          return NextResponse.json(
            { error: "Código incorreto." },
            { status: 400 }
          );
        }
      }
    } catch {
      // Not JSON — single code (original flow)
      if (code !== settings.whatsappVerifyCode) {
        return NextResponse.json(
          { error: "Código incorreto." },
          { status: 400 }
        );
      }
      verifiedPhone = settings.whatsappPhone;
    }

    if (!verifiedPhone) {
      return NextResponse.json(
        { error: "Erro ao verificar número." },
        { status: 500 }
      );
    }

    // Save the CORRECT phone number (the one that actually delivered the code)
    await prisma.settings.update({
      where: { userId: session.user.id },
      data: {
        whatsappPhone: verifiedPhone,
        whatsappVerified: true,
        whatsappOptIn: true,
        whatsappVerifyCode: null,
        whatsappVerifyExp: null,
      },
    });

    // Send confirmation message to the verified number
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true },
    });
    const name = user?.name?.split(" ")[0] || "Usuário";

    sendTextMessage(
      verifiedPhone,
      `${name}, seu WhatsApp foi conectado ao Lumeon com sucesso! A partir de agora você receberá notificações por aqui. Configure seus lembretes em Configurações > Notificações.`
    ).catch(() => {});

    console.log(`[confirm-phone] Verified: ${verifiedPhone} for user ${session.user.id}`);

    return NextResponse.json({ ok: true, verified: true, phone: verifiedPhone });
  } catch (error) {
    console.error("confirm-phone error:", error);
    return NextResponse.json(
      { error: "Falha ao confirmar código" },
      { status: 500 }
    );
  }
}
