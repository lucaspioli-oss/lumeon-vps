import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth, serverError, requireAuthWithPlan } from "@/lib/api-helpers";

/**
 * DELETE /api/finance/goals/[id]/contributions/[contribId]
 *
 * Remove um aporte e RECONCILIA o currentAmount da meta a partir da soma real
 * das contribuições restantes (evita drift acumulado por clamps/edições). Se a
 * meta estava concluída e cai abaixo do alvo, reabre. XP/coins não são estornados.
 */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; contribId: string }> },
) {
  const authed = await requireAuthWithPlan();
  if (!authed.ok) return authed.response;
  try {
    const { id, contribId } = await context.params;
    const userId = authed.session.user.id;

    const goal = await prisma.financialGoal.findFirst({
      where: { id, userId },
      select: { id: true, targetAmount: true, status: true },
    });
    if (!goal) return NextResponse.json({ error: "Meta não encontrada" }, { status: 404 });

    const contribution = await prisma.goalContribution.findFirst({
      where: { id: contribId, goalId: id },
      select: { id: true },
    });
    if (!contribution) {
      return NextResponse.json({ error: "Aporte não encontrado" }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.goalContribution.delete({ where: { id: contribId } });

      // Reconcilia: currentAmount = soma real das contribuições restantes.
      const agg = await tx.goalContribution.aggregate({
        where: { goalId: id },
        _sum: { amount: true },
      });
      const newCurrent = agg._sum.amount ?? 0;
      const stillComplete = goal.targetAmount > 0 && newCurrent >= goal.targetAmount;

      return tx.financialGoal.update({
        where: { id },
        data: {
          currentAmount: newCurrent,
          ...(goal.status === "completed" && !stillComplete
            ? { status: "active", completedAt: null }
            : {}),
        },
      });
    });

    return NextResponse.json({ success: true, goal: updated });
  } catch (error) {
    return serverError("delete contribution", error);
  }
}
