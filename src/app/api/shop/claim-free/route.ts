import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { templateId } = await request.json();
    if (!templateId) {
      return NextResponse.json({ error: "templateId obrigatório" }, { status: 400 });
    }

    // Check user has no purchases yet (first room)
    const purchaseCount = await prisma.userRoomPurchase.count({
      where: { userId: session.user.id },
    });

    if (purchaseCount > 0) {
      // Idempotente: retorna o quarto já escolhido em vez de errar
      // (cobre caso de re-tentativa após loop no onboarding)
      const existing = await prisma.userRoomPurchase.findFirst({
        where: { userId: session.user.id },
      });
      const template = existing
        ? await prisma.roomTemplate.findUnique({ where: { id: existing.templateId } })
        : null;
      return NextResponse.json({
        template: template
          ? { id: template.id, name: template.name, rarity: template.rarity, previewUrl: template.previewUrl }
          : null,
        alreadyClaimed: true,
      });
    }

    // Validate template is common
    const template = await prisma.roomTemplate.findUnique({
      where: { id: templateId },
    });

    if (!template || !template.available) {
      return NextResponse.json({ error: "Template não encontrado" }, { status: 404 });
    }

    if (template.rarity !== "common") {
      return NextResponse.json({ error: "Apenas quartos comuns podem ser escolhidos gratuitamente" }, { status: 400 });
    }

    // Transaction: create purchase + create active room
    await prisma.$transaction([
      prisma.userRoomPurchase.create({
        data: {
          userId: session.user.id,
          templateId,
          paidCoins: 0,
          isFreeGift: true,
        },
      }),
      prisma.userRoom.create({
        data: {
          userId: session.user.id,
          templateId,
        },
      }),
    ]);

    return NextResponse.json({
      template: {
        id: template.id,
        name: template.name,
        rarity: template.rarity,
        previewUrl: template.previewUrl,
      },
    });
  } catch (error) {
    console.error("Error claiming free room:", error);
    return NextResponse.json({ error: "Failed to claim room" }, { status: 500 });
  }
}
