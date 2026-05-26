import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { goalContributionSchema } from "@/lib/validations/finance";
import {
  requireAuth,
  serverError,
  withValidationAndParams,
} from "@/lib/api-helpers";
import { getServerDate } from "@/lib/server-date";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { logAudit } from "@/lib/audit";

// GET /api/finance/goals/[id]/contributions — listar histórico
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;
  try {
    const { id } = await context.params;
    const goal = await prisma.financialGoal.findFirst({
      where: { id, userId: authed.session.user.id },
      select: { id: true },
    });
    if (!goal) return NextResponse.json({ error: "Goal not found" }, { status: 404 });

    const contributions = await prisma.goalContribution.findMany({
      where: { goalId: id },
      orderBy: { date: "desc" },
    });
    return NextResponse.json({ contributions });
  } catch (error) {
    return serverError("list contributions", error);
  }
}

// POST /api/finance/goals/[id]/contributions — adicionar aporte
export const POST = withValidationAndParams<
  ReturnType<typeof goalContributionSchema.parse>,
  { id: string }
>(goalContributionSchema, async (data, session, _request, { id }) => {
  const userId = session.user.id;
  try {
    const goal = await prisma.financialGoal.findFirst({
      where: { id, userId },
    });
    if (!goal) return NextResponse.json({ error: "Goal not found" }, { status: 404 });
    if (goal.status === "completed") {
      return NextResponse.json(
        { error: "Meta já está concluída" },
        { status: 400 },
      );
    }

    const date = data.date ?? getServerDate();
    const previousProgress = goal.targetAmount > 0
      ? (goal.currentAmount / goal.targetAmount) * 100
      : 0;

    const [contribution, updatedGoal] = await prisma.$transaction([
      prisma.goalContribution.create({
        data: {
          goalId: id,
          amount: data.amount,
          date,
          source: data.source ?? "manual",
          note: data.note ?? null,
        },
      }),
      prisma.financialGoal.update({
        where: { id },
        data: {
          currentAmount: { increment: data.amount },
        },
      }),
    ]);

    const newProgress = updatedGoal.targetAmount > 0
      ? (updatedGoal.currentAmount / updatedGoal.targetAmount) * 100
      : 0;

    // Recompensa básica por aporte
    let totalXp = REWARDS.GOAL_CONTRIBUTION.xp;
    let totalCoins = REWARDS.GOAL_CONTRIBUTION.coins;
    const milestonesReached: number[] = [];

    // Detecta cruzamento de milestones
    for (const milestone of [25, 50, 75]) {
      if (previousProgress < milestone && newProgress >= milestone) {
        milestonesReached.push(milestone);
        const reward =
          REWARDS[`GOAL_MILESTONE_${milestone}` as keyof typeof REWARDS];
        if (reward) {
          totalXp += "xp" in reward ? reward.xp : 0;
          totalCoins += "coins" in reward ? reward.coins : 0;
        }
      }
    }

    // Auto-completar + clamp do currentAmount ao targetAmount quando >= 100%.
    // O contribution.amount permanece o valor real aportado (histórico íntegro);
    // só o "currentAmount" agregado é capado pra evitar 120%/150% no UI.
    let completed = false;
    if (newProgress >= 100 && updatedGoal.status === "active") {
      const finalGoal = await prisma.financialGoal.update({
        where: { id },
        data: {
          status: "completed",
          completedAt: new Date(),
          currentAmount: updatedGoal.targetAmount,
        },
      });
      updatedGoal.status = finalGoal.status;
      updatedGoal.completedAt = finalGoal.completedAt;
      updatedGoal.currentAmount = finalGoal.currentAmount;
      totalXp += REWARDS.GOAL_COMPLETED.xp;
      totalCoins += REWARDS.GOAL_COMPLETED.coins;
      completed = true;
    }

    // Aplica XP/coins
    const stats = await prisma.userStats.findUnique({ where: { userId } });
    const previousXp = stats?.totalXp ?? 0;
    const newXp = previousXp + totalXp;
    const { level, title } = calculateLevel(newXp);

    await prisma.userStats.upsert({
      where: { userId },
      create: {
        userId,
        totalXp,
        totalCoins,
        globalStreak: 0,
        level,
        title,
      },
      update: {
        totalXp: { increment: totalXp },
        totalCoins: { increment: totalCoins },
        level,
        title,
      },
    });

    logAudit({
      userId,
      action: "xp_earn",
      amount: totalXp,
      field: "totalXp",
      before: previousXp,
      after: newXp,
      source: "goal_contribution",
      detail: `Goal "${goal.title}": +R$${data.amount.toFixed(2)}${
        completed ? " (CONCLUÍDA!)" : milestonesReached.length ? ` — milestones: ${milestonesReached.join(",")}` : ""
      }`,
    }).catch(() => {});

    return NextResponse.json({
      contribution,
      goal: updatedGoal,
      xp: totalXp,
      coins: totalCoins,
      milestonesReached,
      completed,
    });
  } catch (error) {
    return serverError("create contribution", error);
  }
});
