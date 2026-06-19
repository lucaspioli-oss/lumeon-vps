import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";
import { attachUserMeta, normalizeFoodInput } from "@/server/meals/foodLibrary";
import { getServerLocale } from "@/lib/server-locale";

// PATCH /api/meals/foods/[id] — só o dono edita; globais não.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const me = result.session.user.id;

    const { id } = await params;
    const existing = await prisma.food.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }
    if (existing.userId !== me) {
      return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = normalizeFoodInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
    }

    const food = await prisma.food.update({ where: { id }, data: parsed.data });
    const locale = await getServerLocale();
    const [dto] = await attachUserMeta([food], me, locale);
    return NextResponse.json({ ok: true, food: dto });
  } catch (error) {
    console.error("Error updating food:", error);
    return NextResponse.json({ ok: false, error: "update_failed" }, { status: 500 });
  }
}

// DELETE /api/meals/foods/[id] — só o dono exclui; globais não.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const me = result.session.user.id;

    const { id } = await params;
    const existing = await prisma.food.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }
    if (existing.userId !== me) {
      return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    // FoodFavorite / FoodUsage caem por cascade. MealItemEstimate.foodId é
    // denormalizado (sem FK) e permanece como histórico.
    await prisma.food.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error deleting food:", error);
    return NextResponse.json({ ok: false, error: "delete_failed" }, { status: 500 });
  }
}
