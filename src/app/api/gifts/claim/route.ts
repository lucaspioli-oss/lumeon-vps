import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;

  const { giftId, selectedRoomId, selectedCharId } = await request.json();

  if (!giftId) return NextResponse.json({ error: "giftId required" }, { status: 400 });

  const gift = await prisma.userGift.findFirst({
    where: { id: giftId, userId: session.user.id, claimedAt: null },
  });

  if (!gift) return NextResponse.json({ error: "Gift not found or already claimed" }, { status: 404 });

  // Validate choices against what's expected
  if (gift.roomChoices > 0 && !selectedRoomId)
    return NextResponse.json({ error: "Room selection required" }, { status: 400 });
  if (gift.charChoices > 0 && !selectedCharId)
    return NextResponse.json({ error: "Character selection required" }, { status: 400 });

  // Verify items aren't already owned
  if (selectedRoomId) {
    const alreadyOwned = await prisma.userRoomPurchase.findUnique({
      where: { userId_templateId: { userId: session.user.id, templateId: selectedRoomId } },
    });
    if (alreadyOwned) return NextResponse.json({ error: "Room already owned" }, { status: 400 });
  }

  if (selectedCharId) {
    const alreadyOwned = await prisma.userCharacterPurchase.findUnique({
      where: { userId_characterId: { userId: session.user.id, characterId: selectedCharId } },
    });
    if (alreadyOwned) return NextResponse.json({ error: "Character already owned" }, { status: 400 });
  }

  // Process everything in a transaction
  await prisma.$transaction(async (tx) => {
    // Mark gift as claimed
    await tx.userGift.update({
      where: { id: gift.id },
      data: { claimedAt: new Date() },
    });

    // Add coins
    if (gift.coins > 0) {
      await tx.userStats.upsert({
        where: { userId: session.user.id },
        create: { userId: session.user.id, totalXp: 0, totalCoins: gift.coins, globalStreak: 0, level: 1, title: "Iniciante" },
        update: { totalCoins: { increment: gift.coins } },
      });
    }

    // Unlock room
    if (selectedRoomId) {
      await tx.userRoomPurchase.create({
        data: { userId: session.user.id, templateId: selectedRoomId, paidCoins: 0, isFreeGift: true },
      });
    }

    // Unlock character
    if (selectedCharId) {
      await tx.userCharacterPurchase.create({
        data: { userId: session.user.id, characterId: selectedCharId, paidCoins: 0, isFreeGift: true },
      });
    }
  });

  // Return updated coin balance
  const stats = await prisma.userStats.findUnique({ where: { userId: session.user.id }, select: { totalCoins: true } });

  return NextResponse.json({ ok: true, totalCoins: stats?.totalCoins ?? 0 });
}
