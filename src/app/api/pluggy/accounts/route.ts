import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { creditCardsCache } from "@/app/api/finance/credit-cards/route";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * PATCH /api/pluggy/accounts
 * Atualiza campos manuais da conta (ex: billDueDay)
 */
export async function PATCH(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const { accountId, billDueDay, billClosingDay } = body;
    console.log("[Pluggy PATCH] Received:", JSON.stringify({ accountId, billDueDay, billClosingDay }));

    if (!accountId) {
      return NextResponse.json({ error: "accountId obrigatório" }, { status: 400 });
    }

    // Verify ownership
    const account = await prisma.pluggyAccount.findFirst({
      where: {
        id: accountId,
        pluggyItem: { userId: session.user.id },
      },
    });

    if (!account) {
      return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });
    }

    const clamp = (v: number) => Math.min(31, Math.max(1, Number(v)));
    const data: Record<string, unknown> = {};
    if (billDueDay !== undefined) {
      data.billDueDay = billDueDay != null ? clamp(billDueDay) : null;
    }
    if (billClosingDay !== undefined) {
      data.billClosingDay = billClosingDay != null ? clamp(billClosingDay) : null;
    }

    console.log("[Pluggy PATCH] Updating with data:", JSON.stringify(data));
    const updated = await prisma.pluggyAccount.update({
      where: { id: accountId },
      data,
    });
    console.log("[Pluggy PATCH] Updated OK:", { billDueDay: updated.billDueDay, billClosingDay: updated.billClosingDay });

    // Invalidate credit cards cache for this user
    const cacheKey = `cc-${session.user.id}`;
    creditCardsCache.delete(cacheKey);

    return NextResponse.json({ success: true, account: updated });
  } catch (error) {
    console.error("[Pluggy] Erro ao atualizar conta:", error);
    return NextResponse.json({ error: "Falha ao atualizar" }, { status: 500 });
  }
}

/**
 * GET /api/pluggy/accounts
 * Lista todas as contas bancárias conectadas do usuário
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get("itemId");

    const accounts = await prisma.pluggyAccount.findMany({
      where: {
        pluggyItem: {
          userId: session.user.id,
          ...(itemId ? { id: itemId } : {}),
        },
      },
      include: {
        pluggyItem: {
          select: {
            id: true,
            connectorName: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Calcular totais
    const totalBalance = accounts
      .filter((a) => a.type === "BANK")
      .reduce((sum, a) => sum + a.balance, 0);

    const totalCreditUsed = accounts
      .filter((a) => a.type === "CREDIT")
      .reduce((sum, a) => sum + Math.abs(a.balance), 0);

    return NextResponse.json({
      accounts,
      summary: { totalBalance, totalCreditUsed },
    });
  } catch (error) {
    console.error("[Pluggy] Erro ao listar contas:", error);
    return NextResponse.json(
      { error: "Falha ao listar contas" },
      { status: 500 }
    );
  }
}
