import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getFriendshipStatus } from "@/lib/friendship";
import { BADGES } from "@/lib/constants";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  const { username } = await params;

  const user = await prisma.user.findUnique({
    where: { username: username.toLowerCase() },
    select: {
      id: true,
      username: true,
      name: true,
      image: true,
      profilePublic: true,
      stats: {
        select: {
          level: true,
          title: true,
          totalXp: true,
          globalStreak: true,
          bestStreak: true,
          perfectStreak: true,
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
  }

  // Determine viewer relationship
  const session = await auth();
  const viewerId = session?.user?.id;
  let friendshipStatus: "none" | "friends" | "pending_sent" | "pending_received" | "self" = "none";
  let friendshipId: string | null = null;

  if (viewerId) {
    if (viewerId === user.id) {
      friendshipStatus = "self";
    } else {
      const result = await getFriendshipStatus(viewerId, user.id);
      friendshipStatus = result.status;
      friendshipId = result.friendshipId;
    }
  }

  // Determine access level
  const isSelf = friendshipStatus === "self";
  const isFriend = friendshipStatus === "friends";
  const isPublic = user.profilePublic;
  const hasFullAccess = isSelf || isFriend || isPublic;

  // Base data (always visible)
  const response: Record<string, unknown> = {
    username: user.username,
    name: user.name,
    image: user.image,
    level: user.stats?.level ?? 1,
    title: user.stats?.title ?? "Iniciante",
    profilePublic: user.profilePublic,
    friendshipStatus,
    friendshipId,
  };

  // Extended data (public or friend)
  if (hasFullAccess) {
    response.globalStreak = user.stats?.globalStreak ?? 0;
    response.bestStreak = user.stats?.bestStreak ?? 0;
    response.perfectStreak = user.stats?.perfectStreak ?? 0;

    // Get unlocked badges
    const userBadges = await prisma.userBadge.findMany({
      where: { userId: user.id },
      select: { badgeId: true, unlockedAt: true },
    });

    const unlockedMap = new Map(userBadges.map((ub) => [ub.badgeId, ub.unlockedAt]));

    response.badges = BADGES
      .filter((b) => unlockedMap.has(b.id))
      .map((b) => ({
        ...b,
        unlocked: true,
        unlockedAt: unlockedMap.get(b.id)?.toISOString() ?? null,
      }));

    response.totalBadges = userBadges.length;
  }

  // Self-only data
  if (isSelf) {
    response.totalXp = user.stats?.totalXp ?? 0;
  }

  return NextResponse.json(response);
}
