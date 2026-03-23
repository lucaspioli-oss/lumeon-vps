import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  const [notifications, messages, unreadBadges] = await Promise.all([
    prisma.inAppNotification.count({
      where: { userId, read: false },
    }),
    prisma.message.count({
      where: {
        readAt: null,
        senderId: { not: userId },
        conversation: {
          OR: [{ user1Id: userId }, { user2Id: userId }],
        },
      },
    }),
    prisma.inAppNotification.findMany({
      where: { userId, read: false, type: "badge_unlocked" },
      select: { id: true, metadata: true },
      orderBy: { createdAt: "asc" },
      take: 5,
    }),
  ]);

  return NextResponse.json({
    count: notifications + messages,
    notifications,
    messages,
    unreadBadges: unreadBadges.map((b) => ({
      id: b.id,
      badgeId: (b.metadata as Record<string, string> | null)?.badgeId ?? null,
    })),
  });
}
