import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { pickLocale, localizeRow } from "@/lib/locale";

const TRENDING_WINDOW_HOURS = 24 * 7; // últimos 7 dias

/**
 * GET /api/communities/trending
 *
 * Retorna trending widgets pro painel direito:
 *   - topCommunities: as 5 com mais atividade (posts+likes na janela)
 *   - topContributors: as 5 pessoas com mais engajamento recebido
 *   - growingCommunities: as 3 com mais novos membros nos últimos 7d
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loc = pickLocale(request.headers.get("accept-language"));

    const since = new Date(Date.now() - TRENDING_WINDOW_HOURS * 3600 * 1000);

    // Top communities por engajamento na janela
    const recentPosts = await prisma.communityPost.groupBy({
      by: ["communityId"],
      where: { createdAt: { gte: since }, deletedAt: null },
      _count: { _all: true },
      _sum: { likeCount: true, commentCount: true },
      orderBy: { _count: { id: "desc" } },
      take: 8,
    });
    const trendingCommIds = recentPosts.map((r) => r.communityId);
    const trendingComms = trendingCommIds.length
      ? await prisma.community.findMany({
          where: { id: { in: trendingCommIds }, status: "APPROVED" },
          select: {
            id: true,
            slug: true,
            name: true,
            iconEmoji: true,
            themeColor: true,
            glowColor: true,
            memberCount: true,
            translations: true,
          },
        })
      : [];
    const trendingMap = new Map(trendingComms.map((c) => [c.id, c]));
    const topCommunities = recentPosts
      .map((rp) => {
        const c = trendingMap.get(rp.communityId);
        if (!c) return null;
        return {
          ...localizeRow(c, loc),
          activityScore:
            (rp._count._all ?? 0) * 3 +
            (rp._sum.likeCount ?? 0) +
            (rp._sum.commentCount ?? 0),
        };
      })
      .filter(Boolean)
      .sort((a, b) => (b!.activityScore - a!.activityScore))
      .slice(0, 5);

    // Top contributors (mais reputação ganha) - simplificado: top reputation
    const topContributors = await prisma.communityMember.findMany({
      where: { reputationPoints: { gt: 0 } },
      orderBy: { reputationPoints: "desc" },
      take: 5,
      select: {
        reputationPoints: true,
        currentRank: true,
        community: {
          select: { name: true, themeColor: true, slug: true, translations: true },
        },
        user: {
          select: { id: true, name: true, username: true, image: true },
        },
      },
    });

    // Comunidades crescendo (mais membros novos últimos 7d)
    const newMembers = await prisma.communityMember.groupBy({
      by: ["communityId"],
      where: { joinedAt: { gte: since } },
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 5,
    });
    const growingCommIds = newMembers.map((nm) => nm.communityId);
    const growingComms = growingCommIds.length
      ? await prisma.community.findMany({
          where: { id: { in: growingCommIds }, status: "APPROVED" },
          select: {
            id: true,
            slug: true,
            name: true,
            iconEmoji: true,
            themeColor: true,
            memberCount: true,
            translations: true,
          },
        })
      : [];
    const growingMap = new Map(growingComms.map((c) => [c.id, c]));
    const growingCommunities = newMembers
      .map((nm) => {
        const c = growingMap.get(nm.communityId);
        if (!c) return null;
        return { ...localizeRow(c, loc), newMembers: nm._count._all };
      })
      .filter(Boolean)
      .slice(0, 3);

    return NextResponse.json({
      topCommunities,
      topContributors: topContributors.map((tc) => ({
        ...tc,
        community: localizeRow(tc.community, loc),
      })),
      growingCommunities,
    });
  } catch (error) {
    console.error("[/api/communities/trending GET]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
