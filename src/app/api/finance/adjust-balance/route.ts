import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { withValidation, serverError } from "@/lib/api-helpers";
import { getServerDate } from "@/lib/server-date";

/**
 * POST /api/finance/adjust-balance
 *
 * Recebe o saldo "real" que o usuário tem na conta e cria uma transação
 * de ajuste com a diferença entre o saldo atual calculado e o informado.
 * Persiste a operação como Transaction para manter histórico auditável.
 */
const schema = z.object({
  targetBalance: z.coerce.number(),
  reason: z.string().max(500).optional().nullable(),
});

const ADJUSTMENT_CATEGORY_NAME = "Ajuste de saldo";

async function ensureAdjustmentCategory(userId: string): Promise<string> {
  const existing = await prisma.category.findFirst({
    where: { userId, name: ADJUSTMENT_CATEGORY_NAME },
    select: { id: true },
  });
  if (existing) return existing.id;
  const created = await prisma.category.create({
    data: {
      userId,
      name: ADJUSTMENT_CATEGORY_NAME,
      emoji: "⚖️",
      color: "#64748b",
      isDefault: false,
    },
    select: { id: true },
  });
  return created.id;
}

export const POST = withValidation(schema, async (data, session) => {
  const userId = session.user.id;
  try {
    // Calcula saldo atual (somatório de todas transações manuais)
    const txs = await prisma.transaction.findMany({
      where: { userId },
      select: { type: true, amount: true },
    });
    const currentBalance = txs.reduce(
      (sum, t) => sum + (t.type === "income" ? t.amount : -t.amount),
      0,
    );

    const delta = data.targetBalance - currentBalance;

    if (Math.abs(delta) < 0.005) {
      return NextResponse.json({
        success: true,
        message: "Saldo já está correto — nenhum ajuste necessário",
        previousBalance: currentBalance,
        newBalance: currentBalance,
        delta: 0,
      });
    }

    const categoryId = await ensureAdjustmentCategory(userId);
    const today = getServerDate();
    const isPositive = delta > 0;

    const transaction = await prisma.transaction.create({
      data: {
        userId,
        type: isPositive ? "income" : "expense",
        amount: Math.abs(delta),
        date: today,
        note:
          (data.reason?.trim() || "") ||
          `Ajuste manual: saldo de ${currentBalance.toFixed(2)} para ${data.targetBalance.toFixed(2)}`,
        categoryId,
        source: "manual",
        sourceRef: "balance-adjustment",
      },
      include: { category: true },
    });

    return NextResponse.json({
      success: true,
      transaction,
      previousBalance: currentBalance,
      newBalance: data.targetBalance,
      delta,
    });
  } catch (error) {
    return serverError("adjust balance", error);
  }
});
