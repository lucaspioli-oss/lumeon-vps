import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getFriendshipStatus } from "@/lib/friendship";
import { BADGES } from "@/lib/constants";
import { PublicProfile } from "@/components/social/public-profile";
import type { BadgeWithStatus } from "@/types";

interface Props {
  params: Promise<{ username: string }>;
}

export default async function UserProfilePage({ params }: Props) {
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
          globalStreak: true,
          bestStreak: true,
          perfectStreak: true,
        },
      },
    },
  });

  if (!user || !user.username) {
    notFound();
  }

  // Get viewer session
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

  const isSelf = friendshipStatus === "self";
  const isFriend = friendshipStatus === "friends";
  const hasFullAccess = isSelf || isFriend || user.profilePublic;

  // Build profile data
  const profileData: Record<string, unknown> = {
    username: user.username,
    name: user.name,
    image: user.image,
    level: user.stats?.level ?? 1,
    title: user.stats?.title ?? "Iniciante",
    profilePublic: user.profilePublic,
    friendshipStatus,
    friendshipId,
  };

  if (hasFullAccess) {
    profileData.globalStreak = user.stats?.globalStreak ?? 0;
    profileData.bestStreak = user.stats?.bestStreak ?? 0;
    profileData.perfectStreak = user.stats?.perfectStreak ?? 0;

    // Get badges
    const userBadges = await prisma.userBadge.findMany({
      where: { userId: user.id },
      select: { badgeId: true, unlockedAt: true },
    });

    const unlockedMap = new Map(userBadges.map((ub) => [ub.badgeId, ub.unlockedAt]));

    const badges: BadgeWithStatus[] = BADGES.map((badge) => ({
      ...badge,
      unlocked: unlockedMap.has(badge.id),
      unlockedAt: unlockedMap.get(badge.id)?.toISOString() ?? null,
    }));

    profileData.badges = badges;
    profileData.totalBadges = userBadges.length;

    // Get room
    const userRoom = await prisma.userRoom.findUnique({
      where: { userId: user.id },
      include: {
        template: {
          select: { name: true, rarity: true, previewUrl: true, thumbnailUrl: true },
        },
      },
    });

    if (userRoom) {
      profileData.roomPreviewUrl = userRoom.template.thumbnailUrl || userRoom.template.previewUrl;
      profileData.roomTemplateName = userRoom.template.name;
      profileData.roomRarity = userRoom.template.rarity;
    }
  }

  return <PublicProfile data={profileData as Parameters<typeof PublicProfile>[0]["data"]} />;
}
