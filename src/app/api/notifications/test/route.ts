import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { sendUserChannels } from "@/lib/user-channels";

export async function POST(_request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    const name = user?.name?.split(" ")[0] || "Usuário";
    const message = `${name}, isso é uma notificação de teste do Lumeon! Se você recebeu essa mensagem, as notificações estão funcionando corretamente.`;

    // Mode 'both' garante que o teste confirma ambos os canais ao mesmo tempo —
    // é exatamente esse o ponto do botão.
    const result = await sendUserChannels({
      userId: session.user.id,
      title: "Lumeon",
      body: message,
      mode: "both",
      // O usuário acabou de apertar "testar" — é ele pedindo a mensagem.
      kind: "operational",
    });

    if (!result.pushSent && !result.whatsappSent) {
      return NextResponse.json(
        {
          error:
            "Nenhum canal disponível. Verifique se o app está instalado/logado e se o WhatsApp está vinculado.",
          skipReason: result.skipReason,
        },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      pushSent: result.pushSent,
      whatsappSent: result.whatsappSent,
    });
  } catch (error) {
    console.error("test notification error:", error);
    return NextResponse.json(
      { error: "Falha ao enviar notificação de teste" },
      { status: 500 },
    );
  }
}
