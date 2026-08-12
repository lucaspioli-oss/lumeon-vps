import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";
import { z } from "zod";

const updateSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  brand: z.string().max(40).nullable().optional(),
  lastDigits: z.string().regex(/^\d{0,4}$/).nullable().optional(),
  scope: z.enum(["personal", "business"]).optional(),
  creditLimit: z.coerce.number().min(0).optional(),
  closingDay: z.coerce.number().int().min(1).max(31).optional(),
  dueDay: z.coerce.number().int().min(1).max(31).optional(),
  color: z.string().optional(),
  emoji: z.string().nullable().optional(),
  archived: z.boolean().optional(),
  paymentBankAccountId: z.string().nullable().optional(),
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

  const existing = await prisma.creditCard.findFirst({ where: { id, userId: session.user.id } });
  if (!existing) return NextResponse.json({ error: "Cartão não encontrado" }, { status: 404 });

  if (parsed.data.paymentBankAccountId) {
    const acc = await prisma.bankAccount.findFirst({
      where: { id: parsed.data.paymentBankAccountId, userId: session.user.id },
      select: { id: true },
    });
    if (!acc) {
      return NextResponse.json({ error: "Conta de pagamento não encontrada" }, { status: 404 });
    }
  }

  const card = await prisma.creditCard.update({
    where: { id },
    data: parsed.data,
  });
  return NextResponse.json({ card });
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const hard = url.searchParams.get("hard") === "1";

  const existing = await prisma.creditCard.findFirst({
    where: { id, userId: session.user.id },
    include: { _count: { select: { transactions: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Cartão não encontrado" }, { status: 404 });

  if (hard && existing._count.transactions === 0) {
    await prisma.creditCard.delete({ where: { id } });
    return NextResponse.json({ deleted: true, hard: true });
  }

  await prisma.creditCard.update({
    where: { id },
    data: { archived: true },
  });
  return NextResponse.json({ archived: true });
}
