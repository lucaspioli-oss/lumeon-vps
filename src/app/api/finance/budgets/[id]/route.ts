import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { budgetUpdateSchema } from "@/lib/validations/finance";
import {
  requireAuth,
  serverError,
  withValidationAndParams,
  requireAuthWithPlan,
} from "@/lib/api-helpers";

// PUT /api/finance/budgets/[id] — atualizar
export const PUT = withValidationAndParams<
  ReturnType<typeof budgetUpdateSchema.parse>,
  { id: string }
>(budgetUpdateSchema, async (data, session, _request, { id }) => {
  const userId = session.user.id;
  try {
    const existing = await prisma.budget.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Budget not found" }, { status: 404 });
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

    const updated = await prisma.budget.update({
      where: { id },
      data: {
        ...(data.categoryId !== undefined ? { categoryId: data.categoryId ?? null } : {}),
        ...(data.name !== undefined ? { name: data.name ?? null } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.period !== undefined ? { period: data.period } : {}),
        ...(data.rolloverEnabled !== undefined ? { rolloverEnabled: data.rolloverEnabled } : {}),
        ...(data.startMonth !== undefined ? { startMonth: data.startMonth } : {}),
        ...(data.endMonth !== undefined ? { endMonth: data.endMonth ?? null } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
      include: {
        category: { select: { id: true, name: true, emoji: true, color: true } },
      },
    });
    return NextResponse.json({ budget: updated });
  } catch (error) {
    return serverError("update budget", error);
  }
});

// DELETE /api/finance/budgets/[id]
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authed = await requireAuthWithPlan();
  if (!authed.ok) return authed.response;
  try {
    const { id } = await context.params;
    const existing = await prisma.budget.findFirst({
      where: { id, userId: authed.session.user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Budget not found" }, { status: 404 });
    }
    await prisma.budget.delete({ where: { id } });
    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return serverError("delete budget", error);
  }
}
