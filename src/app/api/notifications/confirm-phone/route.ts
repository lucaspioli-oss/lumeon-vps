import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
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
      // Invalidate code to prevent further brute force attempts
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

    if (code !== settings.whatsappVerifyCode) {
      return NextResponse.json(
        { error: "Código incorreto." },
        { status: 400 }
      );
    }

    // Marca como verificado
    await prisma.settings.update({
      where: { userId: session.user.id },
      data: {
        whatsappVerified: true,
        whatsappOptIn: true,
        whatsappVerifyCode: null,
        whatsappVerifyExp: null,
      },
    });

    return NextResponse.json({ ok: true, verified: true });
  } catch (error) {
    console.error("confirm-phone error:", error);
    return NextResponse.json(
      { error: "Falha ao confirmar código" },
      { status: 500 }
    );
  }
}
