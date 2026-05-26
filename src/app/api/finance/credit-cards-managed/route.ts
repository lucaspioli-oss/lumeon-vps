import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { z } from "zod";
import { withValidation } from "@/lib/api-helpers";

/**
 * GET /api/finance/credit-cards-managed
 *
 * Cartões cadastrados manualmente pelo usuário (model CreditCard).
 * Diferente de /api/finance/credit-cards (cartões via Pluggy/Open Finance).
 */
export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const includeArchived = url.searchParams.get("includeArchived") === "1";
  const scope = url.searchParams.get("scope");

  const where: Record<string, unknown> = { userId: session.user.id };
  if (!includeArchived) where.archived = false;
  if (scope && scope !== "all") where.scope = scope;

  const cards = await prisma.creditCard.findMany({
    where,
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      brand: true,
      lastDigits: true,
      scope: true,
      creditLimit: true,
      closingDay: true,
      dueDay: true,
      color: true,
      emoji: true,
      archived: true,
      paymentBankAccountId: true,
      createdAt: true,
      _count: { select: { transactions: true, invoices: true } },
    },
  });

  return NextResponse.json({ cards });
}

const createSchema = z.object({
  name: z.string().min(1).max(60),
  brand: z.string().max(40).nullable().optional(),
  lastDigits: z.string().regex(/^\d{0,4}$/).nullable().optional(),
  scope: z.enum(["personal", "business"]).default("personal"),
  creditLimit: z.coerce.number().min(0).default(0),
  closingDay: z.coerce.number().int().min(1).max(31).default(20),
  dueDay: z.coerce.number().int().min(1).max(31).default(28),
  color: z.string().default("#FF2E9F"),
  emoji: z.string().nullable().optional(),
  paymentBankAccountId: z.string().nullable().optional(),
});

async function assertPaymentAccountOwnership(
  bankAccountId: string,
  userId: string,
): Promise<boolean> {
  const acc = await prisma.bankAccount.findFirst({
    where: { id: bankAccountId, userId },
    select: { id: true },
  });
  return !!acc;
}

export const POST = withValidation(createSchema, async (data, session) => {
  if (data.paymentBankAccountId) {
    const ok = await assertPaymentAccountOwnership(data.paymentBankAccountId, session.user.id);
    if (!ok) {
      return NextResponse.json({ error: "Conta de pagamento não encontrada" }, { status: 404 });
    }
  }
  const card = await prisma.creditCard.create({
    data: {
      userId: session.user.id,
      name: data.name,
      brand: data.brand ?? null,
      lastDigits: data.lastDigits ?? null,
      scope: data.scope,
      creditLimit: data.creditLimit,
      closingDay: data.closingDay,
      dueDay: data.dueDay,
      color: data.color,
      emoji: data.emoji ?? null,
      paymentBankAccountId: data.paymentBankAccountId ?? null,
    },
  });
  return NextResponse.json({ card });
});
