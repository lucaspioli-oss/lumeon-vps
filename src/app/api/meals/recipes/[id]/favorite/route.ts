import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

// POST /api/meals/recipes/:id/favorite — toggle, igual ao de alimentos.
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const me = result.session.user.id;

    const { id } = await params;
    // Posse conferida ANTES do toggle: sem isto dava para favoritar composição alheia
    // chutando o id (o favorito é chaveado por [userId, recipeId], não valida dono).
    const recipe = await prisma.recipe.findFirst({
      where: { id, userId: me },
      select: { id: true },
    });
    if (!recipe) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const key = { userId_recipeId: { userId: me, recipeId: id } };
    const existing = await prisma.recipeFavorite.findUnique({ where: key });

    if (existing) {
      await prisma.recipeFavorite.delete({ where: key });
      return NextResponse.json({ ok: true, isFavorite: false });
    }

    await prisma.recipeFavorite.create({ data: { userId: me, recipeId: id } });
    return NextResponse.json({ ok: true, isFavorite: true });
  } catch (error) {
    console.error("Error toggling recipe favorite:", error);
    return NextResponse.json({ ok: false, error: "favorite_failed" }, { status: 500 });
  }
}
