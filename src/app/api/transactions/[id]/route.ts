import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { transactionUpdateSchema } from "@/lib/validations/finance";
import {
  requireAuth,
  serverError,
  withValidationAndParams,
} from "@/lib/api-helpers";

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
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 },
      );
    }

    if (data.categoryId) {
      const category = await prisma.category.findFirst({
        where: {
          id: data.categoryId,
          OR: [{ userId }, { isDefault: true }],
        },
        select: { id: true },
      });
      if (!category) {
        return NextResponse.json(
          { error: "Categoria não encontrada" },
          { status: 404 },
        );
      }
    }

    const transaction = await prisma.transaction.update({
      where: { id },
      data: {
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.date !== undefined ? { date: data.date } : {}),
        ...(data.note !== undefined ? { note: data.note } : {}),
        ...(data.categoryId !== undefined
          ? { categoryId: data.categoryId }
          : {}),
      },
      include: { category: true },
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
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;

  try {
    const { id } = await context.params;
    const existing = await prisma.transaction.findFirst({
      where: { id, userId: authed.session.user.id },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 },
      );
    }

    await prisma.transaction.delete({ where: { id } });

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return serverError("delete transaction", error);
  }
}
