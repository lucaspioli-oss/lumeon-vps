import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserHexCount } from "@/lib/territory";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // Get TerritoryStats for user
    const stats = await prisma.territoryStats.findUnique({
      where: { userId },
    });

    // Get actual hex count (in case stats are stale)
    const actualHexCount = await getUserHexCount(userId);

    // Get friend count for context
    const friendCount = await prisma.friendship.count({
      where: {
        status: "accepted",
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
    });

    // Calculate rank among friends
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

    // Get hex counts for all users in the friend group
    const hexCounts = await prisma.hexTerritory.groupBy({
      by: ["ownerId"],
      where: { ownerId: { in: allUserIds } },
      _count: true,
    });

    // Sort to find rank
    const sorted = hexCounts.sort((a, b) => b._count - a._count);
    const rank = sorted.findIndex((s) => s.ownerId === userId) + 1;

    return NextResponse.json({
      totalHexes: actualHexCount,
      totalDistanceM: stats?.totalDistanceM ?? 0,
      totalRunCount: stats?.totalRunCount ?? 0,
      hexesStolen: stats?.hexesStolen ?? 0,
      hexesLost: stats?.hexesLost ?? 0,
      rank: rank || sorted.length + 1,
      friendCount,
    });
  } catch (error) {
    console.error("Error fetching territory stats:", error);
    return NextResponse.json(
      { error: "Falha ao buscar estatísticas de território" },
      { status: 500 }
    );
  }
}
