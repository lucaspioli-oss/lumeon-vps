import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { pluggyClient } from "@/lib/pluggy";

/**
 * DELETE /api/pluggy/items/[itemId]
 * Remove uma conexão bancária (item) do usuário
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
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
