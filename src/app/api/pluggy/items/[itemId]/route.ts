import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { pluggyClient } from "@/lib/pluggy";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * DELETE /api/pluggy/items/[itemId]
 * Remove uma conexão bancária (item) do usuário
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    // Open Finance inativo por custo. Remover conexão chama a API da Pluggy e
    // apaga o item local em cascata — com a integração desligada, o certo é
    // não fazer nem uma coisa nem outra. Os 11 itens ficam preservados.
    if (!OPEN_FINANCE_ENABLED) {
      return NextResponse.json(
        { error: "Open Finance temporariamente indisponível" },
        { status: 503 }
      );
    }

    const { itemId } = await params;

    // Buscar item e verificar ownership
    const item = await prisma.pluggyItem.findFirst({
      where: { id: itemId, userId: session.user.id },
    });

    if (!item) {
      return NextResponse.json(
        { error: "Item não encontrado" },
        { status: 404 }
      );
    }

    // Deletar na Pluggy (ignorar erro se já foi deletado lá)
    try {
      await pluggyClient.deleteItem(item.pluggyItemId);
    } catch (err) {
      console.warn("[Pluggy] Item já deletado na Pluggy ou erro:", err);
    }

    // Deletar localmente (cascade deleta accounts e transactions)
    await prisma.pluggyItem.delete({
      where: { id: itemId },
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("[Pluggy] Erro ao deletar item:", error);
    return NextResponse.json(
      { error: "Falha ao remover conexão" },
      { status: 500 }
    );
  }
}
