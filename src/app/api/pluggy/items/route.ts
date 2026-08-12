import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { pluggyClient } from "@/lib/pluggy";
import { fullSync } from "@/lib/pluggy-sync";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * GET /api/pluggy/items
 * Lista todos os items (conexões bancárias) do usuário
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const items = await prisma.pluggyItem.findMany({
      where: { userId: session.user.id },
      include: {
        accounts: {
          select: {
            id: true,
            pluggyAccountId: true,
            type: true,
            subtype: true,
            name: true,
            balance: true,
            currencyCode: true,
            creditLimit: true,
            lastSyncAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ items });
  } catch (error) {
    console.error("[Pluggy] Erro ao listar items:", error);
    return NextResponse.json(
      { error: "Falha ao listar conexões" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/pluggy/items
 * Registra um novo item após o Widget da Pluggy conectar um banco.
 * Body: { itemId: string } — o itemId retornado pelo Widget
 */
export async function POST(request: Request) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    // Open Finance inativo por custo — criar conexão chama a API da Pluggy.
    // O GET acima segue liberado: lê só o Postgres local.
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

    const body = await request.json();
    const { itemId } = body as { itemId?: string };

    if (!itemId) {
      return NextResponse.json(
        { error: "itemId é obrigatório" },
        { status: 400 }
      );
    }

    // Verificar se já existe
    const existing = await prisma.pluggyItem.findUnique({
      where: { pluggyItemId: itemId },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Item já registrado" },
        { status: 409 }
      );
    }

    // Buscar dados do item na Pluggy
    const pluggyItem = await pluggyClient.fetchItem(itemId);

    // Persistir
    const localItem = await prisma.pluggyItem.create({
      data: {
        pluggyItemId: itemId,
        connectorName: pluggyItem.connector?.name ?? null,
        connectorId: pluggyItem.connector?.id ?? null,
        status: "CONNECTING",
        userId: session.user.id,
      },
    });

    // Disparar sync completo em background (fire-and-forget)
    fullSync(itemId).catch((err) =>
      console.error("[Pluggy] Erro no sync inicial:", err)
    );

    return NextResponse.json({ item: localItem }, { status: 201 });
  } catch (error) {
    console.error("[Pluggy] Erro ao registrar item:", error);
    return NextResponse.json(
      { error: "Falha ao registrar conexão bancária" },
      { status: 500 }
    );
  }
}
