import { prisma } from "@/lib/db";

export type FriendshipRelation = "none" | "friends" | "pending_sent" | "pending_received";

export async function getFriendCount(userId: string): Promise<number> {
  return prisma.friendship.count({
    where: {
      status: "accepted",
      OR: [
        { requesterId: userId },
        { addresseeId: userId },
      ],
    },
  });
}

export async function getFriendshipStatus(
  userId: string,
  targetUserId: string
): Promise<{ status: FriendshipRelation; friendshipId: string | null }> {
  const friendship = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requesterId: userId, addresseeId: targetUserId },
        { requesterId: targetUserId, addresseeId: userId },
      ],
    },
    select: { id: true, status: true, requesterId: true },
  });

  if (!friendship) return { status: "none", friendshipId: null };
  if (friendship.status === "accepted") return { status: "friends", friendshipId: friendship.id };
  if (friendship.status === "pending") {
    return {
      status: friendship.requesterId === userId ? "pending_sent" : "pending_received",
      friendshipId: friendship.id,
    };
  }
  return { status: "none", friendshipId: null };
}

export async function areFriends(userId: string, targetUserId: string): Promise<boolean> {
  const count = await prisma.friendship.count({
    where: {
      status: "accepted",
      OR: [
        { requesterId: userId, addresseeId: targetUserId },
        { requesterId: targetUserId, addresseeId: userId },
      ],
    },
  });
  return count > 0;
}
