import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerDate } from "@/lib/server-date";
import {
  recurringCreateSchema,
  recurringUpdateSchema,
} from "@/lib/validations/finance";
import {
  parseQuery,
  requireAuth,
  serverError,
  withValidation,
  requireAuthWithPlan,
} from "@/lib/api-helpers";
import { z } from "zod";

// GET /api/recurring-transactions — Lista transações recorrentes
export async function GET() {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;

  try {
    const recurring = await prisma.recurringTransaction.findMany({
      where: { userId: authed.session.user.id },
      include: { category: true },
      orderBy: { dayOfMonth: "asc" },
    });
    return NextResponse.json(recurring);
  } catch (error) {
    return serverError("fetch recurring transactions", error);
  }
}

// POST /api/recurring-transactions — Cria uma transação recorrente
export const POST = withValidation(
  recurringCreateSchema,
  async (data, session) => {
    try {
      const userId = session.user.id;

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

      // O form já cria a transação do mês corrente. A recorrência vale a partir
      // do próximo mês — marcamos lastGenerated com o mês atual para o cron pular.
      const currentMonth = getServerDate().substring(0, 7);

      const recurring = await prisma.recurringTransaction.create({
        data: {
          type: data.type,
          amount: data.amount,
          note: data.note ?? null,
          dayOfMonth: data.dayOfMonth,
          categoryId: data.categoryId,
          userId,
          active: data.active ?? true,
          lastGenerated: currentMonth,
          frequency: data.frequency ?? "monthly",
          weekDay: data.weekDay ?? null,
          monthWeek: data.monthWeek ?? null,
          startDate: data.startDate ?? null,
          endDate: data.endDate ?? null,
        },
        include: { category: true },
      });

      return NextResponse.json(recurring, { status: 201 });
    } catch (error) {
      return serverError("create recurring transaction", error);
    }
  },
);

const recurringPutSchema = recurringUpdateSchema.extend({
  id: z.string().min(1),
});

// PUT /api/recurring-transactions — Toggle ativo/inativo ou editar
export const PUT = withValidation(recurringPutSchema, async (data, session) => {
  try {
    const userId = session.user.id;
    const existing = await prisma.recurringTransaction.findFirst({
      where: { id: data.id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Se mudando categoria, garante que pertence ao user (ou é default).
    if (data.categoryId !== undefined && data.categoryId !== existing.categoryId) {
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

    const updated = await prisma.recurringTransaction.update({
      where: { id: data.id },
      data: {
        ...(data.active !== undefined ? { active: data.active } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.note !== undefined ? { note: data.note ?? null } : {}),
        ...(data.categoryId !== undefined
          ? { categoryId: data.categoryId }
          : {}),
        ...(data.dayOfMonth !== undefined
          ? { dayOfMonth: data.dayOfMonth }
          : {}),
        ...(data.frequency !== undefined ? { frequency: data.frequency } : {}),
        ...(data.weekDay !== undefined ? { weekDay: data.weekDay } : {}),
        ...(data.monthWeek !== undefined ? { monthWeek: data.monthWeek } : {}),
        ...(data.startDate !== undefined ? { startDate: data.startDate } : {}),
        ...(data.endDate !== undefined ? { endDate: data.endDate } : {}),
      },
      include: { category: true },
    });
    return NextResponse.json(updated);
  } catch (error) {
    return serverError("update recurring transaction", error);
  }
});

// DELETE /api/recurring-transactions?id=... — Remove
export async function DELETE(request: NextRequest) {
  const authed = await requireAuthWithPlan();
  if (!authed.ok) return authed.response;

  const query = parseQuery(
    request,
    z.object({ id: z.string().min(1, "Missing id") }),
  );
  if (!query.ok) return query.response;

  try {
    const existing = await prisma.recurringTransaction.findFirst({
      where: { id: query.data.id, userId: authed.session.user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    await prisma.recurringTransaction.delete({ where: { id: query.data.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("delete recurring transaction", error);
  }
}
