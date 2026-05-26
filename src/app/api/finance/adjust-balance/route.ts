import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { withValidation, serverError } from "@/lib/api-helpers";
import { getServerDate } from "@/lib/server-date";
import { getDefaultBankAccountId } from "@/lib/finance-engine";

/**
 * POST /api/finance/adjust-balance
 *
 * Corrige o saldo total para o valor informado SEM criar uma transação de
 * receita/despesa. O ajuste não é fluxo de caixa: não deve poluir os totais de
 * "entrou/saiu", os gráficos por categoria nem o histórico de lançamentos.
 *
 * O delta é aplicado ao `balance` E ao `adjustmentOffset` da conta default — um
 * campo dedicado que isola o ajuste do `initialBalance` (que continua sendo o
 * valor real informado pelo usuário, editável sem destruir ajustes). A
 * reconciliação recalcula `balance = initialBalance + adjustmentOffset +
 * Σtransações`, então o ajuste sobrevive ao cron. Um BalanceAdjustment registra
 * a correção para auditoria.
 */
const schema = z.object({
  targetBalance: z.coerce.number(),
  reason: z.string().max(500).optional().nullable(),
});

export const POST = withValidation(schema, async (data, session) => {
  const userId = session.user.id;
  try {
    const userBankAccounts = await prisma.bankAccount.findMany({
      where: { userId, archived: false },
      select: { id: true, balance: true },
    });

    if (userBankAccounts.length === 0) {
      return NextResponse.json(
        { error: "Crie uma conta antes de ajustar o saldo" },
        { status: 400 },
      );
    }

    const currentBalance = userBankAccounts.reduce(
      (sum, a) => sum + a.balance,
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

    const bankAccountId = await getDefaultBankAccountId(prisma, userId);
    if (!bankAccountId) {
      return NextResponse.json(
        { error: "Nenhuma conta default encontrada" },
        { status: 400 },
      );
    }

    const today = getServerDate();

    await prisma.$transaction(async (tx) => {
      const acc = await tx.bankAccount.findUnique({
        where: { id: bankAccountId },
        select: { balance: true },
      });
      const oldBalance = acc?.balance ?? 0;

      await tx.bankAccount.update({
        where: { id: bankAccountId },
        data: {
          balance: { increment: delta },
          adjustmentOffset: { increment: delta },
        },
      });

      await tx.balanceAdjustment.create({
        data: {
          bankAccountId,
          oldBalance,
          newBalance: oldBalance + delta,
          delta,
          reason:
            data.reason?.trim() ||
            `Ajuste manual: saldo de ${currentBalance.toFixed(2)} para ${data.targetBalance.toFixed(2)}`,
          date: today,
        },
      });
    });

    return NextResponse.json({
      success: true,
      previousBalance: currentBalance,
      newBalance: data.targetBalance,
      delta,
    });
  } catch (error) {
    return serverError("adjust balance", error);
  }
});
