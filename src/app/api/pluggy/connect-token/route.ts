import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pluggyClient } from "@/lib/pluggy";
import { prisma } from "@/lib/db";
import { ensureWebhookRegistered } from "@/lib/pluggy-webhook-setup";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * POST /api/pluggy/connect-token
 * Gera um Connect Token para o frontend abrir o Widget da Pluggy.
 * Aceita opcionalmente um itemId para reconectar um item existente.
 */
export async function POST(request: Request) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    // Open Finance temporariamente desabilitado em todo o app
    if (!OPEN_FINANCE_ENABLED) {
      return NextResponse.json(
        {
          error:
            "A integração com Open Finance está temporariamente desativada. Em breve voltaremos!",
        },
        { status: 503 },
      );
    }

    // Verificar feature flag por usuário
    const settings = await prisma.settings.findUnique({
      where: { userId: session.user.id },
    });
    if (!settings?.openFinanceEnabled) {
      return NextResponse.json(
        { error: "Open Finance não habilitado" },
        { status: 403 }
      );
    }

    // Limite de 2 contas bancárias por usuário
    const body = await request.json().catch(() => ({}));
    const { itemId } = body as { itemId?: string };

    if (!itemId) {
      const itemCount = await prisma.pluggyItem.count({
        where: { userId: session.user.id },
      });
      if (itemCount >= 2) {
        return NextResponse.json(
          { error: "Limite de 2 contas bancárias atingido" },
          { status: 403 }
        );
      }
    }

    // Se itemId passado, verificar se pertence ao user
    let pluggyItemId: string | undefined;
    if (itemId) {
      const item = await prisma.pluggyItem.findFirst({
        where: { id: itemId, userId: session.user.id },
      });
      if (!item) {
        return NextResponse.json({ error: "Item não encontrado" }, { status: 404 });
      }
      pluggyItemId = item.pluggyItemId;
    }

    // Garantir webhook registrado (fire-and-forget, não bloqueia)
    ensureWebhookRegistered().catch(() => {});

    const { accessToken } = await pluggyClient.createConnectToken(
      pluggyItemId,
      { clientUserId: session.user.id }
    );

    return NextResponse.json({ connectToken: accessToken });
  } catch (error) {
    console.error("[Pluggy] Erro ao gerar connect token:", error);
    return NextResponse.json(
      { error: "Falha ao gerar token de conexão" },
      { status: 500 }
    );
  }
}
