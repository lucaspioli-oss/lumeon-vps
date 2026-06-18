import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { z } from "zod";
import { withValidation } from "@/lib/api-helpers";
import { getUserCurrency } from "@/lib/finance/currency";

/**
 * GET /api/finance/bank-accounts
 *   ?includeArchived=1 → inclui arquivadas
 *   ?scope=personal|business|all → filtra por escopo
 */
export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = new URL(request.url);
  const includeArchived = url.searchParams.get("includeArchived") === "1";
  const scope = url.searchParams.get("scope");

  const where: Record<string, unknown> = { userId: session.user.id };
  if (!includeArchived) where.archived = false;
  if (scope && scope !== "all") where.scope = scope;

  const accounts = await prisma.bankAccount.findMany({
    where,
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      type: true,
      scope: true,
      balance: true,
      initialBalance: true,
      currency: true,
      color: true,
      emoji: true,
      isDefault: true,
      archived: true,
      createdAt: true,
      _count: { select: { transactions: true, transfersIn: true } },
    },
  });

  // Total agregado
  const totalBalance = accounts
    .filter((a) => !a.archived)
    .reduce((s, a) => s + a.balance, 0);

  return NextResponse.json({ accounts, totalBalance });
}

const createSchema = z.object({
  name: z.string().min(1).max(60),
  type: z.enum(["checking", "savings", "wallet", "investment", "other"]).default("checking"),
  scope: z.enum(["personal", "business"]).default("personal"),
  initialBalance: z.coerce.number().default(0),
  currency: z.string().default("BRL"),
  color: z.string().default("#8B5CF6"),
  emoji: z.string().nullable().optional(),
  isDefault: z.boolean().default(false),
});

export const POST = withValidation(createSchema, async (data, session) => {
  const userId = session.user.id;

  // Carimbo server-side da moeda de conta (ignora data.currency do client).
  const currency = await getUserCurrency(userId);

  // Se isDefault=true, desmarca as outras
  const account = await prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.bankAccount.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    // Se for a primeira conta do user, força isDefault=true
    const existingCount = await tx.bankAccount.count({ where: { userId, archived: false } });
    const finalIsDefault = data.isDefault || existingCount === 0;

    return await tx.bankAccount.create({
      data: {
        userId,
        name: data.name,
        type: data.type,
        scope: data.scope,
        balance: data.initialBalance,
        initialBalance: data.initialBalance,
        currency,
        color: data.color,
        emoji: data.emoji ?? null,
        isDefault: finalIsDefault,
      },
    });
  });

  return NextResponse.json({ account });
});
