import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // Get accepted friendships
    const friendships = await prisma.friendship.findMany({
      where: {
        status: "accepted",
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      select: { requesterId: true, addresseeId: true },
    });

    const friendIds = friendships.map((f) =>
      f.requesterId === userId ? f.addresseeId : f.requesterId
    );
    const allUserIds = [userId, ...friendIds];

    // Get hex counts per user
    const hexCounts = await prisma.hexTerritory.groupBy({
      by: ["ownerId"],
      where: { ownerId: { in: allUserIds } },
      _count: true,
    });

    // Get user details for all
    const users = await prisma.user.findMany({
      where: { id: { in: allUserIds } },
      select: { id: true, name: true, username: true, image: true },
    });

    const userMap = new Map(users.map((u) => [u.id, u]));
    const countMap = new Map(hexCounts.map((h) => [h.ownerId, h._count]));

    // Build leaderboard sorted by hex count descending
    const leaderboard = allUserIds
      .map((uid) => ({
        userId: uid,
        username: userMap.get(uid)?.username ?? null,
        name: userMap.get(uid)?.name ?? null,
        image: userMap.get(uid)?.image ?? null,
        hexCount: countMap.get(uid) ?? 0,
        isCurrentUser: uid === userId,
      }))
      .sort((a, b) => b.hexCount - a.hexCount)
      .map((entry, i) => ({ ...entry, rank: i + 1 }));

    return NextResponse.json({ leaderboard });
  } catch (error) {
    console.error("Error fetching territory leaderboard:", error);
    return NextResponse.json(
      { error: "Falha ao buscar ranking de território" },
      { status: 500 }
    );
  }
}
