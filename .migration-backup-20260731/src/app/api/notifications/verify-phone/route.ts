import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { sendTextMessage, normalizePhone, isValidE164 } from "@/lib/whatsapp";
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

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 min

    // Check if this is a Brazilian mobile number with potential 9-digit ambiguity
    const isBrAmbiguous =
      normalized.startsWith("+55") &&
      normalized.length === 14 &&
      normalized[5] === "9";

    if (isBrAmbiguous) {
      // Two-code system: generate different codes for each format
      const codeCom9 = String(Math.floor(100000 + Math.random() * 900000));
      let codeSem9 = String(Math.floor(100000 + Math.random() * 900000));
      // Ensure codes are different
      while (codeSem9 === codeCom9) {
        codeSem9 = String(Math.floor(100000 + Math.random() * 900000));
      }

      const phoneCom9 = normalized;
      const phoneSem9 = normalized.slice(0, 5) + normalized.slice(6);

      // Store both codes as JSON in whatsappVerifyCode
      const verifyData = JSON.stringify({
        com9: codeCom9,
        sem9: codeSem9,
        phoneCom9,
        phoneSem9,
      });

      await prisma.settings.upsert({
        where: { userId: session.user.id },
        create: {
          userId: session.user.id,
          whatsappPhone: phoneCom9, // temporary, will be corrected on confirm
          whatsappVerifyCode: verifyData,
          whatsappVerifyExp: expiresAt,
          whatsappVerified: false,
        },
        update: {
          whatsappPhone: phoneCom9,
          whatsappVerifyCode: verifyData,
          whatsappVerifyExp: expiresAt,
          whatsappVerified: false,
        },
      });

      // Send different codes to each number
      const msgCom9 = `Seu código de verificação Lumeon: *${codeCom9}*\n\nEsse código expira em 10 minutos.`;
      const msgSem9 = `Seu código de verificação Lumeon: *${codeSem9}*\n\nEsse código expira em 10 minutos.`;

      // 'operational': o usuário acabou de pedir o código na tela — não é disparo
      // proativo, então continua saindo mesmo no modo replies-only.
      await sendTextMessage(phoneCom9, msgCom9, { kind: "operational" });
      sendTextMessage(phoneSem9, msgSem9, { kind: "operational" }).catch(() => {});

      console.log(`[verify-phone] Two-code OTP sent: com9=${phoneCom9} sem9=${phoneSem9}`);
      return NextResponse.json({ ok: true, phone: phoneCom9 });
    }

    // Non-ambiguous number: single code (original flow)
    const code = String(Math.floor(100000 + Math.random() * 900000));

    await prisma.settings.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        whatsappPhone: normalized,
        whatsappVerifyCode: code,
        whatsappVerifyExp: expiresAt,
        whatsappVerified: false,
      },
      update: {
        whatsappPhone: normalized,
        whatsappVerifyCode: code,
        whatsappVerifyExp: expiresAt,
        whatsappVerified: false,
      },
    });

    await sendTextMessage(
      normalized,
      `Seu código de verificação Lumeon: *${code}*\n\nEsse código expira em 10 minutos.`,
      { kind: "operational" }
    );

    return NextResponse.json({ ok: true, phone: normalized });
  } catch (error) {
    console.error("verify-phone error:", error);
    return NextResponse.json(
      { error: "Falha ao enviar código de verificação" },
      { status: 500 }
    );
  }
}
