import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { pluggyClient } from "@/lib/pluggy";
import { fullSync } from "@/lib/pluggy-sync";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * POST /api/pluggy/items/[itemId]/sync
 * Dispara "Atualizar agora" — re-sincroniza um item manualmente
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    // Open Finance inativo por custo — "Atualizar agora" é o disparo mais caro
    // (sync completo contra a API da Pluggy).
    if (!OPEN_FINANCE_ENABLED) {
      return NextResponse.json(
        { error: "Open Finance temporariamente indisponível" },
        { status: 503 }
      );
    }

    // Verificar feature flag
    const settings = await prisma.settings.findUnique({
      where: { userId: session.user.id },
    });
    if (!settings?.openFinanceEnabled) {
      return NextResponse.json(
        { error: "Open Finance não habilitado" },
        { status: 403 }
      );
    }

    const { itemId } = await params;

    const item = await prisma.pluggyItem.findFirst({
      where: { id: itemId, userId: session.user.id },
    });

    if (!item) {
      return NextResponse.json(
        { error: "Item não encontrado" },
        { status: 404 }
      );
    }

    // Atualizar status para UPDATING
    await prisma.pluggyItem.update({
      where: { id: itemId },
      data: { status: "UPDATING" },
    });

    // Disparar update na Pluggy (re-sync com a instituição)
    try {
      await pluggyClient.updateItem(item.pluggyItemId);
    } catch (err) {
      console.warn("[Pluggy] Erro ao solicitar update na Pluggy:", err);
    }

    // Sync local em background
    fullSync(item.pluggyItemId).catch((err) =>
      console.error("[Pluggy] Erro no sync manual:", err)
    );

    return NextResponse.json({ syncing: true });
  } catch (error) {
    console.error("[Pluggy] Erro ao iniciar sync:", error);
    return NextResponse.json(
      { error: "Falha ao sincronizar" },
      { status: 500 }
    );
  }
}
