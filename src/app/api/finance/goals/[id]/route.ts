import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { goalUpdateSchema } from "@/lib/validations/finance";
import {
  requireAuth,
  serverError,
  withValidationAndParams,
  requireAuthWithPlan,
} from "@/lib/api-helpers";

export const PUT = withValidationAndParams<
  ReturnType<typeof goalUpdateSchema.parse>,
  { id: string }
>(goalUpdateSchema, async (data, session, _request, { id }) => {
  const userId = session.user.id;
  try {
    const existing = await prisma.financialGoal.findFirst({
      where: { id, userId },
      select: { id: true, status: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Goal not found" }, { status: 404 });
    }

    const completedAt =
      data.status === "completed" && existing.status !== "completed"
        ? new Date()
        : data.status && data.status !== "completed"
        ? null
        : undefined;

    const updated = await prisma.financialGoal.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description ?? null } : {}),
        ...(data.emoji !== undefined ? { emoji: data.emoji } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.targetAmount !== undefined ? { targetAmount: data.targetAmount } : {}),
        ...(data.currentAmount !== undefined ? { currentAmount: data.currentAmount } : {}),
        ...(data.targetDate !== undefined ? { targetDate: data.targetDate ?? null } : {}),
        ...(data.color !== undefined ? { color: data.color } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(completedAt !== undefined ? { completedAt } : {}),
      },
    });
    return NextResponse.json({ goal: updated });
  } catch (error) {
    return serverError("update goal", error);
  }
});

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authed = await requireAuthWithPlan();
  if (!authed.ok) return authed.response;
  try {
    const { id } = await context.params;
    const existing = await prisma.financialGoal.findFirst({
      where: { id, userId: authed.session.user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Goal not found" }, { status: 404 });
    }
    await prisma.financialGoal.delete({ where: { id } });
    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return serverError("delete goal", error);
  }
}
