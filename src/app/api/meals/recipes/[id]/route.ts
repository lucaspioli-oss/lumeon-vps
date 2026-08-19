import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";
import {
  attachRecipeUserMeta,
  normalizeRecipeInput,
  recipeInclude,
  sanitizeFoodIds,
} from "@/server/meals/recipeLibrary";

// PATCH /api/meals/recipes/:id — o cliente sempre manda o conjunto COMPLETO de itens,
// então a lista é substituída inteira (delete + create numa transação).
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const me = result.session.user.id;

    const { id } = await params;
    const existing = await prisma.recipe.findFirst({
      where: { id, userId: me },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const parsed = normalizeRecipeInput(await request.json());
    if (!parsed.ok) {
      return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
    }
    const { items, ...recipeData } = parsed.data;
    // Fora da transação de propósito: é só leitura e não precisa segurar o lock.
    const safeItems = await sanitizeFoodIds(items);

    const recipe = await prisma.$transaction(async (tx) => {
      await tx.recipeItem.deleteMany({ where: { recipeId: id } });
      return tx.recipe.update({
        where: { id },
        data: { ...recipeData, items: { create: safeItems } },
        include: recipeInclude,
      });
    });

    const [dto] = await attachRecipeUserMeta([recipe], me);
    return NextResponse.json({ ok: true, recipe: dto });
  } catch (error) {
    console.error("Error updating recipe:", error);
    return NextResponse.json({ ok: false, error: "update_failed" }, { status: 500 });
  }
}

// DELETE /api/meals/recipes/:id — cascata leva itens, favoritos e usos.
// As refeições JÁ registradas no diário não são tocadas (é o que a UI promete):
// elas guardam os macros congelados, não uma FK para a composição.
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const me = result.session.user.id;

    const { id } = await params;
    const existing = await prisma.recipe.findFirst({
      where: { id, userId: me },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    await prisma.recipe.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error deleting recipe:", error);
    return NextResponse.json({ ok: false, error: "delete_failed" }, { status: 500 });
  }
}
