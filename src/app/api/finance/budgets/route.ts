import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { budgetCreateSchema } from "@/lib/validations/finance";
import {
  parseQuery,
  requireAuth,
  serverError,
  withValidation,
} from "@/lib/api-helpers";
import { listBudgetsWithProgress } from "@/lib/finance/budgets";
import { getServerDate } from "@/lib/server-date";

const listQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

// GET /api/finance/budgets?month=YYYY-MM — lista com progresso
export async function GET(request: NextRequest) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;

  const query = parseQuery(request, listQuerySchema);
  if (!query.ok) return query.response;

  try {
    const monthYear = query.data.month ?? getServerDate().substring(0, 7);
    const budgets = await listBudgetsWithProgress(
      authed.session.user.id,
      monthYear,
    );
    return NextResponse.json({ budgets, monthYear });
  } catch (error) {
    return serverError("list budgets", error);
  }
}

// POST /api/finance/budgets — cria novo orçamento
export const POST = withValidation(budgetCreateSchema, async (data, session) => {
  const userId = session.user.id;
  try {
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

    const budget = await prisma.budget.create({
      data: {
        userId,
        categoryId: data.categoryId ?? null,
        name: data.name ?? null,
        amount: data.amount,
        period: data.period,
        rolloverEnabled: data.rolloverEnabled ?? false,
        startMonth: data.startMonth,
        endMonth: data.endMonth ?? null,
        active: data.active ?? true,
      },
      include: {
        category: { select: { id: true, name: true, emoji: true, color: true } },
      },
    });
    return NextResponse.json({ budget }, { status: 201 });
  } catch (error) {
    return serverError("create budget", error);
  }
});
