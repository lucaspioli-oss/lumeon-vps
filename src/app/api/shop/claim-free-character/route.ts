import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { characterId } = await request.json();
    if (!characterId) {
      return NextResponse.json({ error: "characterId obrigatório" }, { status: 400 });
    }

    // Check user has no character purchases yet
    const purchaseCount = await prisma.userCharacterPurchase.count({
      where: { userId: session.user.id },
    });

    if (purchaseCount > 0) {
      // Idempotente: retorna o personagem já escolhido em vez de errar
      // (cobre caso de re-tentativa após loop no onboarding)
      const existing = await prisma.userCharacterPurchase.findFirst({
        where: { userId: session.user.id },
      });
      const character = existing
        ? await prisma.characterTemplate.findUnique({ where: { id: existing.characterId } })
        : null;
      return NextResponse.json({
        character: character
          ? { id: character.id, name: character.name, slug: character.slug, rarity: character.rarity, previewUrl: character.previewUrl }
          : null,
        alreadyClaimed: true,
      });
    }

    // Validate character is a starter
    const character = await prisma.characterTemplate.findUnique({
      where: { id: characterId },
    });

    if (!character || !character.available) {
      return NextResponse.json({ error: "Personagem não encontrado" }, { status: 404 });
    }

    if (!character.isStarter) {
      return NextResponse.json({ error: "Apenas personagens iniciais podem ser escolhidos gratuitamente" }, { status: 400 });
    }

    // Create purchase + auto-equip first character
    const existingRoom = await prisma.userRoom.findUnique({
      where: { userId: session.user.id },
      select: { templateId: true },
    });

    const txOps: Parameters<typeof prisma.$transaction>[0] = [
      prisma.userCharacterPurchase.create({
        data: {
          userId: session.user.id,
          characterId,
          paidCoins: 0,
          isFreeGift: true,
        },
      }),
    ];

    if (existingRoom) {
      // Already has a UserRoom — just update characterId
      txOps.push(
        prisma.userRoom.update({
          where: { userId: session.user.id },
          data: { characterId, selectedAt: new Date() },
        }),
      );
    }
    // If no UserRoom yet, don't create one with empty templateId —
    // it will be created when user picks their first room

    await prisma.$transaction(txOps);

    return NextResponse.json({
      character: {
        id: character.id,
        name: character.name,
        slug: character.slug,
        rarity: character.rarity,
        previewUrl: character.previewUrl,
      },
    });
  } catch (error) {
    console.error("Error claiming free character:", error);
    return NextResponse.json({ error: "Failed to claim character" }, { status: 500 });
  }
}
