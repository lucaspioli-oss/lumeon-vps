import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

// PUT /api/categories/[id] — atualiza categoria do usuário
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));

    const existing = await prisma.category.findFirst({
      where: { id, userId: session.user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    const data: Record<string, string> = {};
    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name || name.length > 40) {
        return NextResponse.json({ error: "Nome inválido" }, { status: 400 });
      }
      // Checa duplicata case-insensitive
      const duplicate = await prisma.category.findFirst({
        where: {
          userId: session.user.id,
          name: { equals: name, mode: "insensitive" },
          NOT: { id },
        },
        select: { id: true },
      });
      if (duplicate) {
        return NextResponse.json(
          { error: "Já existe outra categoria com esse nome" },
          { status: 409 },
        );
      }
      data.name = name;
    }
    if (typeof body.emoji === "string") data.emoji = body.emoji.trim() || "📌";
    if (typeof body.color === "string") data.color = body.color.trim();

    const updated = await prisma.category.update({
      where: { id },
      data,
    });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error updating category:", error);
    return NextResponse.json({ error: "Failed to update" }, { status: 500 });
  }
}

// DELETE /api/categories/[id] — bloqueia se a categoria tem transações
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const { id } = await context.params;
    const existing = await prisma.category.findFirst({
      where: { id, userId: session.user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    // Bloqueia exclusão se a categoria está em uso
    const [txCount, recCount, budgetCount] = await Promise.all([
      prisma.transaction.count({ where: { categoryId: id } }),
      prisma.recurringTransaction.count({ where: { categoryId: id } }),
      prisma.budget.count({ where: { categoryId: id } }),
    ]);
    const inUse = txCount + recCount + budgetCount;
    if (inUse > 0) {
      return NextResponse.json(
        {
          error: "Categoria em uso",
          details: {
            transactions: txCount,
            recurring: recCount,
            budgets: budgetCount,
          },
          hint: "Reatribua os itens dessa categoria antes de excluí-la.",
        },
        { status: 409 },
      );
    }

    await prisma.category.delete({ where: { id } });
    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    console.error("Error deleting category:", error);
    return NextResponse.json({ error: "Failed to delete" }, { status: 500 });
  }
}
