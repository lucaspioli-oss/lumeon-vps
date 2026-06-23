import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isUserGloballyBanned, isUserBannedFromCommunity } from "@/lib/community";
import { pickLocale, localizeRow } from "@/lib/locale";

/**
 * GET /api/communities/[slug]
 * Detalhe da comunidade + flags do usuário (isMember, role, rank, etc).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const loc = pickLocale(request.headers.get("accept-language"));
    const { slug } = await params;

    const community = await prisma.community.findUnique({
      where: { slug },
      include: {
        parent: { select: { slug: true, name: true, iconEmoji: true, translations: true } },
        children: {
          where: { status: "APPROVED" },
          select: {
            id: true,
            slug: true,
            name: true,
            iconEmoji: true,
            memberCount: true,
            translations: true,
          },
          orderBy: { memberCount: "desc" },
        },
      },
    });

    if (!community) {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }

    // Comunidades PENDING/REJECTED só visíveis pro criador e admins (ainda
    // sem checagem de admin nesta rota — quando admin panel for criado).
    if (community.status !== "APPROVED" && community.createdById !== userId) {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }

    // Bans
    const [globalBan, localBan, membership] = await Promise.all([
      isUserGloballyBanned(userId),
      isUserBannedFromCommunity(userId, community.id),
      prisma.communityMember.findUnique({
        where: { communityId_userId: { communityId: community.id, userId } },
        select: {
          role: true,
          reputationPoints: true,
          currentRank: true,
          joinedAt: true,
        },
      }),
    ]);

    const localized = localizeRow(community, loc);

    return NextResponse.json({
      community: {
        id: community.id,
        slug: community.slug,
        name: localized.name,
        description: localized.description,
        coverImage: community.coverImage,
        iconEmoji: community.iconEmoji,
        themeColor: community.themeColor,
        glowColor: community.glowColor,
        moduleType: community.moduleType,
        type: community.type,
        status: community.status,
        rankConfig: community.rankConfig,
        memberCount: community.memberCount,
        postCount: community.postCount,
        parent: community.parent ? localizeRow(community.parent, loc) : null,
        children: community.children.map((ch) => localizeRow(ch, loc)),
        createdAt: community.createdAt,
      },
      viewer: {
        isMember: !!membership,
        role: membership?.role ?? null,
        reputationPoints: membership?.reputationPoints ?? 0,
        currentRank: membership?.currentRank ?? null,
        joinedAt: membership?.joinedAt ?? null,
        isBanned: globalBan || localBan,
        banScope: globalBan ? "global" : localBan ? "community" : null,
      },
    });
  } catch (error) {
    console.error("[/api/communities/[slug] GET]", error);
    return NextResponse.json(
      { error: "Failed to fetch community" },
      { status: 500 },
    );
  }
}
