import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { resolveRankName } from "@/lib/community";

/**
 * GET /api/communities/me
 *
 * Lista as comunidades em que o user é membro (com rank atual e contagem
 * de posts recentes pra badge de notificação). Usado pela Discord-style
 * sidebar.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const memberships = await prisma.communityMember.findMany({
      where: { userId },
      orderBy: { joinedAt: "asc" },
      include: {
        community: {
          select: {
            id: true,
            slug: true,
            name: true,
            iconEmoji: true,
            themeColor: true,
            glowColor: true,
            type: true,
            memberCount: true,
            postCount: true,
            rankConfig: true,
          },
        },
      },
    });

    return NextResponse.json({
      communities: memberships.map((m) => ({
        id: m.community.id,
        slug: m.community.slug,
        name: m.community.name,
        iconEmoji: m.community.iconEmoji,
        themeColor: m.community.themeColor,
        glowColor: m.community.glowColor,
        type: m.community.type,
        memberCount: m.community.memberCount,
        postCount: m.community.postCount,
        myRank: m.currentRank,
        myRankName: resolveRankName(m.community.rankConfig, m.currentRank),
        myReputation: m.reputationPoints,
      })),
    });
  } catch (error) {
    console.error("[/api/communities/me GET]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
