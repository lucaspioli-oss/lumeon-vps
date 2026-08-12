import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { sendTextMessage, isProactiveOutboundAllowed } from "@/lib/whatsapp";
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

    // Determine verification format. Two-code (BR ambiguity) is stored as a
    // JSON object; single code is stored as a plain numeric string.
    // IMPORTANT: a plain numeric string like "482913" is ALSO valid JSON
    // (JSON.parse returns the number, no throw), so we must NOT rely on a
    // try/catch around JSON.parse to distinguish the two formats — that bug
    // rejected every non-Brazilian number (e.g. +49) with a 500.
    let verifiedPhone: string | null = null;

    let verifyData: unknown = null;
    try {
      verifyData = JSON.parse(settings.whatsappVerifyCode);
    } catch {
      verifyData = null;
    }

    const isTwoCode =
      typeof verifyData === "object" &&
      verifyData !== null &&
      typeof (verifyData as Record<string, unknown>).com9 === "string" &&
      typeof (verifyData as Record<string, unknown>).sem9 === "string";

    if (isTwoCode) {
      // Two-code system: check which code matches to determine correct number
      const vd = verifyData as {
        com9: string;
        sem9: string;
        phoneCom9: string;
        phoneSem9: string;
      };
      if (code === vd.com9) {
        verifiedPhone = vd.phoneCom9;
        console.log(`[confirm-phone] Matched COM 9: ${verifiedPhone}`);
      } else if (code === vd.sem9) {
        verifiedPhone = vd.phoneSem9;
        console.log(`[confirm-phone] Matched SEM 9: ${verifiedPhone}`);
      } else {
        return NextResponse.json(
          { error: "Código incorreto." },
          { status: 400 }
        );
      }
    } else {
      // Single code (original flow) — stored as a plain numeric string
      if (String(code) !== String(settings.whatsappVerifyCode)) {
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

    // No modo replies-only o WhatsApp não manda mais lembrete — a mensagem de
    // boas-vindas não pode prometer o que o canal não vai entregar.
    const boasVindas = isProactiveOutboundAllowed()
      ? `${name}, seu WhatsApp foi conectado ao Lumeon com sucesso! A partir de agora você receberá notificações por aqui. Configure seus lembretes em Configurações > Notificações.`
      : `${name}, seu WhatsApp foi conectado ao Lumeon com sucesso! Agora é só me mandar mensagem por aqui para registrar gastos, hábitos e refeições. Seus lembretes chegam pelo app.`;

    sendTextMessage(verifiedPhone, boasVindas, { kind: "operational" }).catch(() => {});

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
