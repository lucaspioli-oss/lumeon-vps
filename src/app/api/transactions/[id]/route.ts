import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { transactionUpdateSchema } from "@/lib/validations/finance";
import {
  requireAuth,
  serverError,
  withValidationAndParams,
  requireAuthWithPlan,
} from "@/lib/api-helpers";
import {
  applyTransactionEffect,
  ensureTransferCategoryId,
  revertTransactionEffect,
  validateTransfer,
} from "@/lib/finance-engine";

// PUT /api/transactions/[id] - Atualiza uma transação
export const PUT = withValidationAndParams<
  ReturnType<typeof transactionUpdateSchema.parse>,
  { id: string }
>(transactionUpdateSchema, async (data, session, _request, { id }) => {
  try {
    const userId = session.user.id;
    const existing = await prisma.transaction.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }

    if (data.categoryId) {
      const category = await prisma.category.findFirst({
        where: { id: data.categoryId, OR: [{ userId }, { isDefault: true }] },
        select: { id: true },
      });
      if (!category) {
        return NextResponse.json({ error: "Categoria não encontrada" }, { status: 404 });
      }
    }

    // Determina valores finais (depois do update) para validar e aplicar
    const finalType = (data.type ?? existing.type) as "income" | "expense" | "transfer";
    const finalAmount = data.amount ?? existing.amount;
    const finalBankAccountId =
      data.bankAccountId !== undefined ? data.bankAccountId : existing.bankAccountId;
    const finalToBankAccountId =
      data.toBankAccountId !== undefined ? data.toBankAccountId : existing.toBankAccountId;

    if (finalType === "transfer") {
      try {
        validateTransfer({
          amount: finalAmount,
          bankAccountId: finalBankAccountId,
          toBankAccountId: finalToBankAccountId,
        });
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : "Transferência inválida" },
          { status: 400 },
        );
      }
    }

    const transaction = await prisma.$transaction(async (tx) => {
      // 1. Reverte o efeito antigo nos saldos
      await revertTransactionEffect(tx, {
        type: existing.type as "income" | "expense" | "transfer",
        amount: existing.amount,
        bankAccountId: existing.bankAccountId,
        toBankAccountId: existing.toBankAccountId,
      });

      // 2. Atualiza o registro
      let categoryId = data.categoryId ?? existing.categoryId;
      if (finalType === "transfer" && existing.type !== "transfer") {
        // Mudou para transfer: força categoria "Transferência"
        categoryId = await ensureTransferCategoryId(tx, userId);
      }

      const updated = await tx.transaction.update({
        where: { id },
        data: {
          ...(data.type !== undefined ? { type: data.type } : {}),
          ...(data.amount !== undefined ? { amount: data.amount } : {}),
          ...(data.date !== undefined ? { date: data.date } : {}),
          ...(data.note !== undefined ? { note: data.note } : {}),
          ...(data.categoryId !== undefined || finalType === "transfer"
            ? { categoryId }
            : {}),
          ...(data.bankAccountId !== undefined ? { bankAccountId: data.bankAccountId } : {}),
          ...(data.toBankAccountId !== undefined ? { toBankAccountId: data.toBankAccountId } : {}),
          ...(data.creditCardId !== undefined ? { creditCardId: data.creditCardId } : {}),
        },
        include: {
          category: true,
          bankAccount: { select: { id: true, name: true, color: true, emoji: true } },
          toBankAccount: { select: { id: true, name: true, color: true, emoji: true } },
        },
      });

      // 3. Aplica o novo efeito
      await applyTransactionEffect(tx, {
        type: finalType,
        amount: finalAmount,
        bankAccountId: finalBankAccountId,
        toBankAccountId: finalToBankAccountId,
      });

      return updated;
    });

    return NextResponse.json({ transaction, previous: existing });
  } catch (error) {
    return serverError("update transaction", error);
  }
});

// DELETE /api/transactions/[id] - Deleta uma transação
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authed = await requireAuthWithPlan();
  if (!authed.ok) return authed.response;

  try {
    const { id } = await context.params;
    const existing = await prisma.transaction.findFirst({
      where: { id, userId: authed.session.user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await revertTransactionEffect(tx, {
        type: existing.type as "income" | "expense" | "transfer",
        amount: existing.amount,
        bankAccountId: existing.bankAccountId,
        toBankAccountId: existing.toBankAccountId,
      });
      await tx.transaction.delete({ where: { id } });
    });

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return serverError("delete transaction", error);
  }
}
