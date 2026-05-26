import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { resolveRankName } from "@/lib/community";

/**
 * GET /api/communities/[slug]/leaderboard
 * Top 20 membros por reputationPoints.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { slug } = await params;

    const community = await prisma.community.findUnique({
      where: { slug },
      select: { id: true, rankConfig: true },
    });
    if (!community) {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }

    const top = await prisma.communityMember.findMany({
      where: { communityId: community.id },
      orderBy: { reputationPoints: "desc" },
      take: 20,
      select: {
        reputationPoints: true,
        currentRank: true,
        joinedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          },
        },
      },
    });

    return NextResponse.json({
      leaderboard: top.map((m, idx) => ({
        position: idx + 1,
        user: m.user,
        reputationPoints: m.reputationPoints,
        currentRank: m.currentRank,
        rankName: resolveRankName(community.rankConfig, m.currentRank),
        joinedAt: m.joinedAt,
      })),
    });
  } catch (error) {
    console.error("[/api/communities/[slug]/leaderboard GET]", error);
    return NextResponse.json(
      { error: "Failed to fetch leaderboard" },
      { status: 500 },
    );
  }
}
