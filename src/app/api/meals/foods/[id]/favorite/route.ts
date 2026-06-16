import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

// POST /api/meals/foods/[id]/favorite — toggle de favorito (premium).
// Favorita qualquer alimento visível (próprio ou global verificado).
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const me = result.session.user.id;

    const { id } = await params;
    const food = await prisma.food.findUnique({ where: { id }, select: { id: true } });
    if (!food) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const existing = await prisma.foodFavorite.findUnique({
      where: { userId_foodId: { userId: me, foodId: id } },
    });

    let isFavorite: boolean;
    if (existing) {
      await prisma.foodFavorite.delete({ where: { userId_foodId: { userId: me, foodId: id } } });
      isFavorite = false;
    } else {
      await prisma.foodFavorite.create({ data: { userId: me, foodId: id } });
      isFavorite = true;
    }

    return NextResponse.json({ ok: true, isFavorite });
  } catch (error) {
    console.error("Error toggling food favorite:", error);
    return NextResponse.json({ ok: false, error: "favorite_failed" }, { status: 500 });
  }
}
