import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { sendTextMessage } from "@/lib/whatsapp";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const settings = await prisma.settings.findUnique({
      where: { userId: session.user.id },
    });

    if (!settings?.whatsappPhone || !settings?.whatsappVerified) {
      return NextResponse.json(
        { error: "WhatsApp não verificado" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    const name = user?.name?.split(" ")[0] || "Usuário";

    await sendTextMessage(
      settings.whatsappPhone,
      `${name}, isso é uma notificação de teste do Lumeon! Se você recebeu essa mensagem, as notificações estão funcionando corretamente.`
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("test notification error:", error);
    return NextResponse.json(
      { error: "Falha ao enviar notificação de teste" },
      { status: 500 }
    );
  }
}
