import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";

// GET /api/recurring-transactions — Lista transações recorrentes
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const recurring = await prisma.recurringTransaction.findMany({
      where: { userId: session.user.id },
      include: { category: true },
      orderBy: { dayOfMonth: "asc" },
    });

    return NextResponse.json(recurring);
  } catch (error) {
    console.error("Error fetching recurring transactions:", error);
    return NextResponse.json({ error: "Failed to fetch" }, { status: 500 });
  }
}

// POST /api/recurring-transactions — Cria uma transação recorrente
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { type, amount, note, categoryId, dayOfMonth } = body;

    if (!type || !amount || !categoryId || !dayOfMonth) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const day = Math.min(Math.max(1, parseInt(dayOfMonth)), 31);

    // O form já cria a transação do mês corrente. A recorrência vale a partir
    // do próximo mês — marcamos lastGenerated com o mês atual para o cron pular.
    const currentMonth = getServerDate().substring(0, 7);

    const recurring = await prisma.recurringTransaction.create({
      data: {
        type,
        amount: parseFloat(amount),
        note: note || null,
        dayOfMonth: day,
        categoryId,
        userId: session.user.id,
        lastGenerated: currentMonth,
      },
      include: { category: true },
    });

    return NextResponse.json(recurring, { status: 201 });
  } catch (error) {
    console.error("Error creating recurring transaction:", error);
    return NextResponse.json({ error: "Failed to create" }, { status: 500 });
  }
}

// PUT /api/recurring-transactions — Toggle ativo/inativo ou editar
export async function PUT(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { id, active, type, amount, note, categoryId, dayOfMonth } = body;

    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const existing = await prisma.recurringTransaction.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (typeof active === "boolean") data.active = active;
    if (type) data.type = type;
    if (amount) data.amount = parseFloat(amount);
    if (note !== undefined) data.note = note || null;
    if (categoryId) data.categoryId = categoryId;
    if (dayOfMonth) data.dayOfMonth = Math.min(Math.max(1, parseInt(dayOfMonth)), 31);

    const updated = await prisma.recurringTransaction.update({
      where: { id },
      data,
      include: { category: true },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error updating recurring transaction:", error);
    return NextResponse.json({ error: "Failed to update" }, { status: 500 });
  }
}

// DELETE /api/recurring-transactions — Remove uma transação recorrente
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const existing = await prisma.recurringTransaction.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await prisma.recurringTransaction.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting recurring transaction:", error);
    return NextResponse.json({ error: "Failed to delete" }, { status: 500 });
  }
}
