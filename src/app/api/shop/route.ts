import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { calculateLevel } from "@/lib/levels";
import { isAdmin } from "@/lib/admin";
import { pickLocale, localizeRow } from "@/lib/locale";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loc = pickLocale(request.headers.get("accept-language"));

    const [templates, purchases, characters, charPurchases, stats, activeRoom] = await Promise.all([
      prisma.roomTemplate.findMany({
        where: { available: true },
        orderBy: [{ sortOrder: "asc" }, { priceCoins: "asc" }],
      }),
      prisma.userRoomPurchase.findMany({
        where: { userId: session.user.id },
        select: { templateId: true },
      }),
      prisma.characterTemplate.findMany({
        where: { available: true },
        orderBy: [{ sortOrder: "asc" }, { priceCoins: "asc" }],
      }),
      prisma.userCharacterPurchase.findMany({
        where: { userId: session.user.id },
        select: { characterId: true },
      }),
      prisma.userStats.findUnique({
        where: { userId: session.user.id },
        select: { totalCoins: true, totalXp: true },
      }),
      prisma.userRoom.findUnique({
        where: { userId: session.user.id },
        select: { templateId: true, characterId: true },
      }),
    ]);

    const ownedIds = new Set(purchases.map((p) => p.templateId));
    const ownedCharIds = new Set(charPurchases.map((p) => p.characterId));
    const userLevel = stats ? calculateLevel(stats.totalXp).level : 1;
    const admin = isAdmin(session.user.email);

    // Admin: auto-unlock all items (create missing purchases silently)
    if (admin) {
      const missingRooms = templates.filter((t) => !ownedIds.has(t.id));
      const missingChars = characters.filter((c) => !ownedCharIds.has(c.id));
      const ops = [
        ...missingRooms.map((t) =>
          prisma.userRoomPurchase.create({ data: { userId: session.user.id, templateId: t.id, paidCoins: 0, isFreeGift: true } })
        ),
        ...missingChars.map((c) =>
          prisma.userCharacterPurchase.create({ data: { userId: session.user.id, characterId: c.id, paidCoins: 0, isFreeGift: true } })
        ),
      ];
      if (ops.length > 0) await Promise.all(ops).catch(() => {});
      // Mark all as owned for response
      templates.forEach((t) => ownedIds.add(t.id));
      characters.forEach((c) => ownedCharIds.add(c.id));
    }

    const templatesWithOwnership = templates.map((t) => {
      const lz = localizeRow(t, loc);
      return {
      id: t.id,
      name: lz.name,
      description: lz.description,
      rarity: t.rarity,
      priceCoins: t.priceCoins,
      requiredLevel: t.requiredLevel,
      previewUrl: t.previewUrl,
      thumbnailUrl: t.thumbnailUrl,
      featured: t.featured,
      sortOrder: t.sortOrder,
      owned: ownedIds.has(t.id),
      isActive: activeRoom?.templateId === t.id,
      };
    });

    const charactersWithOwnership = characters.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      rarity: c.rarity,
      priceCoins: c.priceCoins,
      requiredLevel: c.requiredLevel,
      previewUrl: c.previewUrl,
      thumbnailUrl: c.thumbnailUrl,
      isStarter: c.isStarter,
      starterGender: c.starterGender,
      featured: c.featured,
      sortOrder: c.sortOrder,
      owned: ownedCharIds.has(c.id),
      isActive: activeRoom?.characterId === c.id,
    }));

    return NextResponse.json({
      templates: templatesWithOwnership,
      characters: charactersWithOwnership,
      coins: stats?.totalCoins ?? 0,
      userLevel,
      hasRoom: !!activeRoom,
      hasCharacter: !!activeRoom?.characterId,
    });
  } catch (error) {
    console.error("Error fetching shop:", error);
    return NextResponse.json({ error: "Failed to fetch shop" }, { status: 500 });
  }
}
