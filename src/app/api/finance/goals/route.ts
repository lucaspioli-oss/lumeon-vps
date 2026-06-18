import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { goalCreateSchema } from "@/lib/validations/finance";
import {
  parseQuery,
  requireAuth,
  serverError,
  withValidation,
} from "@/lib/api-helpers";
import { z } from "zod";
import { getServerDate } from "@/lib/server-date";
import { projectGoalCompletion } from "@/lib/finance/goals";
import { getUserCurrency } from "@/lib/finance/currency";

const listQuerySchema = z.object({
  status: z.enum(["active", "completed", "abandoned", "paused", "all"]).optional(),
});

// GET /api/finance/goals?status=active
export async function GET(request: NextRequest) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;
  const query = parseQuery(request, listQuerySchema);
  if (!query.ok) return query.response;

  try {
    const status = query.data.status ?? "active";
    const goals = await prisma.financialGoal.findMany({
      where: {
        userId: authed.session.user.id,
        ...(status !== "all" ? { status } : {}),
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: { contributions: { select: { amount: true, date: true }, take: 100, orderBy: { date: "desc" } } },
    });

    const enriched = await Promise.all(
      goals.map(async (g) => {
        const projection = await projectGoalCompletion(g.id);
        return {
          ...g,
          progress: g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0,
          remaining: Math.max(0, g.targetAmount - g.currentAmount),
          projection,
        };
      }),
    );

    return NextResponse.json({ goals: enriched });
  } catch (error) {
    return serverError("list goals", error);
  }
}

// POST /api/finance/goals
export const POST = withValidation(goalCreateSchema, async (data, session) => {
  try {
    const startDate = data.startDate ?? getServerDate();
    // Carimbo server-side da moeda de conta (ignora data.currency do client).
    const currency = await getUserCurrency(session.user.id);
    const goal = await prisma.financialGoal.create({
      data: {
        userId: session.user.id,
        title: data.title,
        description: data.description ?? null,
        emoji: data.emoji ?? "🎯",
        type: data.type,
        targetAmount: data.targetAmount,
        currentAmount: data.currentAmount ?? 0,
        currency,
        targetDate: data.targetDate ?? null,
        startDate,
        color: data.color ?? "#8B5CF6",
      },
    });
    return NextResponse.json({ goal }, { status: 201 });
  } catch (error) {
    return serverError("create goal", error);
  }
});
