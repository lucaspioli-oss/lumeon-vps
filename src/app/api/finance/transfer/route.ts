import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { withValidation } from "@/lib/api-helpers";
import {
  applyTransactionEffect,
  ensureTransferCategoryId,
  validateTransfer,
} from "@/lib/finance-engine";
import { getServerDate } from "@/lib/server-date";

const schema = z.object({
  fromAccountId: z.string().min(1),
  toAccountId: z.string().min(1),
  amount: z.coerce.number().positive().max(99_999_999),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(500).optional().nullable(),
});

/**
 * POST /api/finance/transfer
 *
 * Atalho dedicado para criar transferência entre contas.
 * Equivalente a POST /api/transactions com type=transfer.
 */
export const POST = withValidation(schema, async (data, session) => {
  const userId = session.user.id;

  // Valida ownership das duas contas
  const accounts = await prisma.bankAccount.findMany({
    where: { id: { in: [data.fromAccountId, data.toAccountId] }, userId },
    select: { id: true },
  });
  if (accounts.length !== 2) {
    return NextResponse.json(
      { error: "Conta de origem ou destino não pertence a você" },
      { status: 403 },
    );
  }

  try {
    validateTransfer({
      amount: data.amount,
      bankAccountId: data.fromAccountId,
      toBankAccountId: data.toAccountId,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Transferência inválida" },
      { status: 400 },
    );
  }

  const today = getServerDate();
  const date = data.date && data.date <= today ? data.date : today;

  const result = await prisma.$transaction(async (tx) => {
    const categoryId = await ensureTransferCategoryId(tx, userId);

    const created = await tx.transaction.create({
      data: {
        userId,
        type: "transfer",
        amount: data.amount,
        date,
        note: data.note ?? null,
        categoryId,
        bankAccountId: data.fromAccountId,
        toBankAccountId: data.toAccountId,
        source: "manual",
      },
      include: {
        bankAccount: { select: { id: true, name: true, color: true, emoji: true } },
        toBankAccount: { select: { id: true, name: true, color: true, emoji: true } },
      },
    });

    await applyTransactionEffect(tx, {
      type: "transfer",
      amount: data.amount,
      bankAccountId: data.fromAccountId,
      toBankAccountId: data.toAccountId,
    });

    return created;
  });

  return NextResponse.json({ transfer: result });
});
