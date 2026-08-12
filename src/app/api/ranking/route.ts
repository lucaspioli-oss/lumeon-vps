import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { RankingEntry, RankingSpecialTitle } from "@/types";

// Contas internas (demo/captura de Stories) que não devem aparecer no ranking público
const EXCLUDED_USER_IDS = ["demo-stories-user"];

// Busca os títulos especiais GLOBAIS ativos (communityId=null na atribuição e no título)
// dos usuários informados. Um título por usuário (o mais recente).
async function fetchGlobalTitles(
  userIds: string[]
): Promise<Map<string, RankingSpecialTitle>> {
  const map = new Map<string, RankingSpecialTitle>();
  if (userIds.length === 0) return map;

  const rows = await prisma.userSpecialTitle.findMany({
    where: {
      userId: { in: userIds },
      revokedAt: null,
      communityId: null,
      title: { communityId: null },
    },
    orderBy: { assignedAt: "desc" },
    include: {
      title: {
        select: {
          name: true,
          iconEmoji: true,
          color: true,
          glowColor: true,
          animationType: true,
          rarity: true,
        },
      },
    },
  });

  for (const r of rows) {
    if (!map.has(r.userId)) map.set(r.userId, r.title as RankingSpecialTitle);
  }
  return map;
}

const userSelect = {
  userId: true,
  totalXp: true,
  level: true,
  title: true,
  globalStreak: true,
  user: {
    select: {
      username: true,
      name: true,
      image: true,
    },
  },
} as const;

function toEntry(
  s: { userId: string; totalXp: number; level: number; title: string; globalStreak: number; user: { username: string | null; name: string | null; image: string | null } },
  rank: number,
  currentUserId: string
): RankingEntry {
  return {
    rank,
    userId: s.userId,
    username: s.user.username,
    name: s.user.name,
    image: s.user.image,
    level: s.level,
    title: s.title,
    totalXp: s.totalXp,
    globalStreak: s.globalStreak,
    isCurrentUser: s.userId === currentUserId,
    specialTitle: null,
  };
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const { searchParams } = new URL(req.url);
  const tab = searchParams.get("tab") || "global";
  const limit = Math.min(parseInt(searchParams.get("limit") || "50") || 50, 100);
  const offset = parseInt(searchParams.get("offset") || "0") || 0;

  // Always need current user's stats
  let currentUserStats = await prisma.userStats.findUnique({
    where: { userId },
    select: userSelect,
  });

  if (!currentUserStats) {
    // Auto-create if missing
    await prisma.userStats.create({ data: { userId } });
    currentUserStats = await prisma.userStats.findUnique({
      where: { userId },
      select: userSelect,
    });
    if (!currentUserStats) {
      return NextResponse.json({ error: "Failed to create stats" }, { status: 500 });
    }
  }

  if (tab === "friends") {
    // Get friend IDs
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
    const allIds = [userId, ...friendIds];

    const stats = await prisma.userStats.findMany({
      where: { userId: { in: allIds } },
      orderBy: [{ totalXp: "desc" }, { userId: "asc" }],
      select: userSelect,
    });

    const rankings = stats.map((s, i) => toEntry(s, i + 1, userId));
    const currentUser = rankings.find((r) => r.isCurrentUser) || toEntry(currentUserStats, 1, userId);

    const titleMap = await fetchGlobalTitles([
      ...rankings.map((r) => r.userId),
      currentUser.userId,
    ]);
    for (const r of rankings) r.specialTitle = titleMap.get(r.userId) ?? null;
    currentUser.specialTitle = titleMap.get(currentUser.userId) ?? null;

    return NextResponse.json({
      tab: "friends",
      rankings,
      currentUser,
      currentUserInList: true,
    });
  }

  // Global ranking — exclui contas internas (demo/captura)
  const [rankings, totalUsers, usersAbove] = await Promise.all([
    prisma.userStats.findMany({
      where: { userId: { notIn: EXCLUDED_USER_IDS } },
      orderBy: [{ totalXp: "desc" }, { userId: "asc" }],
      take: limit,
      skip: offset,
      select: userSelect,
    }),
    prisma.userStats.count({
      where: { userId: { notIn: EXCLUDED_USER_IDS } },
    }),
    prisma.userStats.count({
      where: {
        totalXp: { gt: currentUserStats.totalXp },
        userId: { notIn: EXCLUDED_USER_IDS },
      },
    }),
  ]);

  const currentUserRank = usersAbove + 1;
  const rankingEntries = rankings.map((s, i) => toEntry(s, offset + i + 1, userId));
  const currentUserInList = rankingEntries.some((r) => r.isCurrentUser);

  const currentUser = toEntry(currentUserStats, currentUserRank, userId);

  const titleMap = await fetchGlobalTitles([
    ...rankingEntries.map((r) => r.userId),
    currentUser.userId,
  ]);
  for (const r of rankingEntries) r.specialTitle = titleMap.get(r.userId) ?? null;
  currentUser.specialTitle = titleMap.get(currentUser.userId) ?? null;

  return NextResponse.json({
    tab: "global",
    rankings: rankingEntries,
    totalUsers,
    currentUser,
    currentUserInList,
  });
}
