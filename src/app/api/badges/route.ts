import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { BADGES } from "@/lib/constants";
import type { BadgeWithStatus } from "@/types";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userBadges = await prisma.userBadge.findMany({
      where: { userId: session.user.id },
    });
    const unlockedMap = new Map(
      userBadges.map(b => [b.badgeId, b.unlockedAt.toISOString()])
    );

    const badges: BadgeWithStatus[] = BADGES.map(badge => ({
      ...badge,
      unlocked: unlockedMap.has(badge.id),
      unlockedAt: unlockedMap.get(badge.id) ?? undefined,
    }));

    return NextResponse.json({
      badges,
      totalUnlocked: userBadges.length,
      totalBadges: BADGES.length,
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch badges" }, { status: 500 });
  }
}
