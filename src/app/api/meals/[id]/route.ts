import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { id } = await params;
    const body = await request.json();
    const { date, type, quality, time, note, caloriesKcal, proteinG, carbsG, fatG, estimateSource, estimateJson, items } = body;

    const existing = await prisma.meal.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Meal not found" }, { status: 404 });
    }

    // If items are provided, delete existing and recreate
    if (Array.isArray(items)) {
      await prisma.mealItemEstimate.deleteMany({ where: { mealId: id } });
      if (items.length > 0) {
        await prisma.mealItemEstimate.createMany({
          data: items.map((item: { name: string; portion?: string; caloriesKcal?: number; proteinG?: number; carbsG?: number; fatG?: number }) => ({
            mealId: id,
            name: String(item.name),
            portion: item.portion || null,
            caloriesKcal: item.caloriesKcal != null ? Math.round(Number(item.caloriesKcal)) : null,
            proteinG: item.proteinG != null ? Math.round(Number(item.proteinG) * 10) / 10 : null,
            carbsG: item.carbsG != null ? Math.round(Number(item.carbsG) * 10) / 10 : null,
            fatG: item.fatG != null ? Math.round(Number(item.fatG) * 10) / 10 : null,
          })),
        });
      }
    }

    const meal = await prisma.meal.update({
      where: { id },
      data: {
        date,
        type,
        quality,
        time,
        note,
        ...(caloriesKcal !== undefined ? { caloriesKcal: caloriesKcal != null ? Math.round(Number(caloriesKcal)) : null } : {}),
        ...(proteinG !== undefined ? { proteinG: proteinG != null ? Math.round(Number(proteinG) * 10) / 10 : null } : {}),
        ...(carbsG !== undefined ? { carbsG: carbsG != null ? Math.round(Number(carbsG) * 10) / 10 : null } : {}),
        ...(fatG !== undefined ? { fatG: fatG != null ? Math.round(Number(fatG) * 10) / 10 : null } : {}),
        ...(estimateSource !== undefined ? { estimateSource: estimateSource || null } : {}),
        ...(estimateJson !== undefined ? { estimateJson: estimateJson || null } : {}),
      },
    });

    return NextResponse.json(meal);
  } catch (error) {
    console.error("Error updating meal:", error);
    return NextResponse.json({ error: "Failed to update meal" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { id } = await params;
    const existing = await prisma.meal.findFirst({
      where: { id, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Meal not found" }, { status: 404 });
    }

    await prisma.meal.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting meal:", error);
    return NextResponse.json({ error: "Failed to delete meal" }, { status: 500 });
  }
}
