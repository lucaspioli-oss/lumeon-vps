import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * GET /api/pluggy/transactions
 * Lista transações importadas da Pluggy com filtros
 * Query params: accountId, from (YYYY-MM-DD), to (YYYY-MM-DD), type (DEBIT|CREDIT), page, limit
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const accountId = searchParams.get("accountId");
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const type = searchParams.get("type");
    const page = parseInt(searchParams.get("page") ?? "1", 10);
    const limit = Math.min(parseInt(searchParams.get("limit") ?? "50", 10), 200);
    const skip = (page - 1) * limit;

    // Garantir que só vê transações de suas próprias contas
    const where = {
      pluggyAccount: {
        pluggyItem: {
          userId: session.user.id,
        },
        ...(accountId ? { id: accountId } : {}),
      },
      ...(from || to
        ? {
            date: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(type ? { type } : {}),
    };

    const [transactions, total] = await Promise.all([
      prisma.pluggyTransaction.findMany({
        where,
        include: {
          pluggyAccount: {
            select: {
              id: true,
              name: true,
              type: true,
              pluggyItem: {
                select: { connectorName: true },
              },
            },
          },
        },
        orderBy: { date: "desc" },
        skip,
        take: limit,
      }),
      prisma.pluggyTransaction.count({ where }),
    ]);

    return NextResponse.json({
      transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("[Pluggy] Erro ao listar transações:", error);
    return NextResponse.json(
      { error: "Falha ao listar transações" },
      { status: 500 }
    );
  }
}
