import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const gift = await prisma.userGift.findFirst({
    where: { userId: session.user.id, claimedAt: null },
    orderBy: { createdAt: "asc" },
  });

  if (!gift) return NextResponse.json({ gift: null });

  // Fetch available rooms and characters (excluding already owned)
  const [ownedRooms, ownedChars, allRooms, allChars] = await Promise.all([
    prisma.userRoomPurchase.findMany({ where: { userId: session.user.id }, select: { templateId: true } }),
    prisma.userCharacterPurchase.findMany({ where: { userId: session.user.id }, select: { characterId: true } }),
    prisma.roomTemplate.findMany({ where: { available: true }, select: { id: true, name: true, rarity: true, thumbnailUrl: true, previewUrl: true }, orderBy: { sortOrder: "asc" } }),
    prisma.characterTemplate.findMany({ where: { available: true }, select: { id: true, name: true, rarity: true, thumbnailUrl: true, previewUrl: true }, orderBy: { sortOrder: "asc" } }),
  ]);

  const ownedRoomIds = new Set(ownedRooms.map((r) => r.templateId));
  const ownedCharIds = new Set(ownedChars.map((c) => c.characterId));

  return NextResponse.json({
    gift: {
      id: gift.id,
      coins: gift.coins,
      roomChoices: gift.roomChoices,
      charChoices: gift.charChoices,
      message: gift.message,
    },
    rooms: allRooms
      .filter((r) => !ownedRoomIds.has(r.id))
      .map((r) => ({ id: r.id, name: r.name, rarity: r.rarity, thumbnailUrl: r.thumbnailUrl ?? r.previewUrl, type: "room" as const })),
    characters: allChars
      .filter((c) => !ownedCharIds.has(c.id))
      .map((c) => ({ id: c.id, name: c.name, rarity: c.rarity, thumbnailUrl: c.previewUrl ?? c.thumbnailUrl, type: "character" as const })),
  });
}
