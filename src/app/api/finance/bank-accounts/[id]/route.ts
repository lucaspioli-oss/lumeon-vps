import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { z } from "zod";
import { recomputeAccountBalance } from "@/lib/finance-engine";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * GET /api/finance/bank-accounts/[id]
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;

  const account = await prisma.bankAccount.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!account) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });

  return NextResponse.json({ account });
}

const updateSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  type: z.enum(["checking", "savings", "wallet", "investment", "other"]).optional(),
  scope: z.enum(["personal", "business"]).optional(),
  color: z.string().optional(),
  emoji: z.string().nullable().optional(),
  isDefault: z.boolean().optional(),
  archived: z.boolean().optional(),
  // Atualizar initialBalance recalcula o balance — usar com cuidado.
  initialBalance: z.coerce.number().optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }
  const data = parsed.data;
  const userId = session.user.id;

  const existing = await prisma.bankAccount.findFirst({ where: { id, userId } });
  if (!existing) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });

  const account = await prisma.$transaction(async (tx) => {
    if (data.isDefault === true) {
      await tx.bankAccount.updateMany({
        where: { userId, isDefault: true, NOT: { id } },
        data: { isDefault: false },
      });
    }

    const updateData: Record<string, unknown> = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.type !== undefined) updateData.type = data.type;
    if (data.scope !== undefined) updateData.scope = data.scope;
    if (data.color !== undefined) updateData.color = data.color;
    if (data.emoji !== undefined) updateData.emoji = data.emoji;
    if (data.isDefault !== undefined) updateData.isDefault = data.isDefault;
    if (data.archived !== undefined) updateData.archived = data.archived;
    if (data.initialBalance !== undefined) updateData.initialBalance = data.initialBalance;

    const updated = await tx.bankAccount.update({ where: { id }, data: updateData });

    // Se mudou o initialBalance, recalcula o balance
    if (data.initialBalance !== undefined) {
      await recomputeAccountBalance(tx, id);
    }

    return updated;
  });

  return NextResponse.json({ account });
}

/**
 * DELETE /api/finance/bank-accounts/[id]
 *
 * Por padrão arquiva (soft-delete). Se ?hard=1 e a conta tiver 0 transações, deleta de fato.
 * Não permite arquivar se for a única conta do usuário.
 */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const hard = url.searchParams.get("hard") === "1";
  const userId = session.user.id;

  const existing = await prisma.bankAccount.findFirst({
    where: { id, userId },
    include: { _count: { select: { transactions: true, transfersIn: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });

  const hasTransactions = existing._count.transactions + existing._count.transfersIn > 0;

  // Não pode arquivar/deletar se for a única conta ativa
  const activeCount = await prisma.bankAccount.count({ where: { userId, archived: false } });
  if (activeCount === 1 && !existing.archived) {
    return NextResponse.json(
      { error: "Não é possível remover sua única conta ativa. Crie outra antes." },
      { status: 400 },
    );
  }

  if (hard && !hasTransactions) {
    await prisma.bankAccount.delete({ where: { id } });
    return NextResponse.json({ deleted: true, hard: true });
  }

  // Soft-delete: arquiva. Se era a default, marca outra como default.
  await prisma.$transaction(async (tx) => {
    await tx.bankAccount.update({
      where: { id },
      data: { archived: true, isDefault: false },
    });
    if (existing.isDefault) {
      const next = await tx.bankAccount.findFirst({
        where: { userId, archived: false },
        orderBy: { createdAt: "asc" },
      });
      if (next) {
        await tx.bankAccount.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    }
  });

  return NextResponse.json({ archived: true });
}
