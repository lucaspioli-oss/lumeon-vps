import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { withValidation } from "@/lib/api-helpers";
import { applyTransactionEffect, ensureCardPaymentCategoryId } from "@/lib/finance-engine";
import { getServerDate } from "@/lib/server-date";

/**
 * POST /api/finance/credit-card-invoices/pay
 *
 * Marca uma fatura como paga (parcial ou total) e cria a expense correspondente
 * na conta de pagamento, debitando o saldo. A fatura é resolvida (ou criada)
 * pelo par (creditCardId, monthYear).
 *
 * Body:
 *   creditCardId: string
 *   monthYear: "YYYY-MM"
 *   amount: number  // valor pago
 *   bankAccountId?: string  // override, senão usa CreditCard.paymentBankAccountId
 *   date?: "YYYY-MM-DD"  // default = hoje
 */
const paySchema = z.object({
  creditCardId: z.string().min(1),
  monthYear: z.string().regex(/^\d{4}-\d{2}$/, "monthYear deve ser YYYY-MM"),
  amount: z.coerce.number().positive(),
  bankAccountId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(200).optional(),
});

export const POST = withValidation(paySchema, async (data, session) => {
  const userId = session.user.id;

  const card = await prisma.creditCard.findFirst({
    where: { id: data.creditCardId, userId },
    select: {
      id: true,
      name: true,
      closingDay: true,
      dueDay: true,
      paymentBankAccountId: true,
    },
  });
  if (!card) {
    return NextResponse.json({ error: "Cartão não encontrado" }, { status: 404 });
  }

  const bankAccountId = data.bankAccountId ?? card.paymentBankAccountId;
  if (!bankAccountId) {
    return NextResponse.json(
      { error: "Conta de pagamento não definida. Vincule uma conta ao cartão ou informe bankAccountId." },
      { status: 400 },
    );
  }

  const bankAccount = await prisma.bankAccount.findFirst({
    where: { id: bankAccountId, userId, archived: false },
    select: { id: true, name: true, balance: true },
  });
  if (!bankAccount) {
    return NextResponse.json({ error: "Conta bancária não encontrada" }, { status: 404 });
  }

  // closingDate / dueDate calculados a partir de monthYear + closingDay/dueDay do cartão
  const [year, month] = data.monthYear.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const closingDay = Math.min(card.closingDay, lastDay);
  const dueDay = Math.min(card.dueDay, lastDay);
  const closingDate = `${data.monthYear}-${String(closingDay).padStart(2, "0")}`;
  const dueDate = `${data.monthYear}-${String(dueDay).padStart(2, "0")}`;
  const paidDate = data.date ?? getServerDate();

  const result = await prisma.$transaction(async (tx) => {
    // Upsert da fatura
    const invoice = await tx.creditCardInvoice.upsert({
      where: {
        creditCardId_monthYear: {
          creditCardId: card.id,
          monthYear: data.monthYear,
        },
      },
      create: {
        creditCardId: card.id,
        monthYear: data.monthYear,
        totalAmount: data.amount,
        paidAmount: data.amount,
        paid: true,
        paidDate,
        closingDate,
        dueDate,
      },
      update: {
        paidAmount: { increment: data.amount },
        paid: true,
        paidDate,
      },
    });

    const categoryId = await ensureCardPaymentCategoryId(tx, userId);

    // Cria a expense na conta de pagamento
    const transaction = await tx.transaction.create({
      data: {
        userId,
        type: "expense",
        amount: data.amount,
        date: paidDate,
        note: data.note ?? `Pagamento fatura ${card.name} (${data.monthYear})`,
        categoryId,
        bankAccountId,
        source: "card_payment",
        sourceRef: invoice.id,
      },
    });

    await applyTransactionEffect(tx, {
      type: "expense",
      amount: data.amount,
      bankAccountId,
      toBankAccountId: null,
    });

    return { invoice, transaction };
  });

  return NextResponse.json({
    invoice: result.invoice,
    transaction: result.transaction,
  });
});
