import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isUserGloballyBanned, resolveRankName } from "@/lib/community";

const PAGE_SIZE = 15;
const TRENDING_WINDOW_HOURS = 48;

/**
 * GET /api/communities/feed
 *
 * Feed unificado: posts das comunidades que o user é membro de.
 * Quando não é membro de nenhuma, retorna posts em alta de comunidades oficiais.
 *
 * Query:
 *   - cursor: id do último post
 *   - sort: "hot" (default) | "recent" | "trending"
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    if (await isUserGloballyBanned(userId)) {
      return NextResponse.json({ error: "Banned" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const sort = searchParams.get("sort") ?? "hot";

    // Membership
    const memberships = await prisma.communityMember.findMany({
      where: { userId },
      select: { communityId: true },
    });
    let communityIds = memberships.map((m) => m.communityId);

    // Fallback: se não é membro de nada, mostra comunidades oficiais
    if (communityIds.length === 0) {
      const fallback = await prisma.community.findMany({
        where: { status: "APPROVED", type: "OFFICIAL" },
        select: { id: true },
      });
      communityIds = fallback.map((c) => c.id);
    }

    if (communityIds.length === 0) {
      return NextResponse.json({ posts: [], nextCursor: null, isFallback: true });
    }

    const isFallback = memberships.length === 0;

    // ORDENAÇÃO
    let posts;
    if (sort === "trending") {
      const since = new Date(Date.now() - TRENDING_WINDOW_HOURS * 3600 * 1000);
      posts = await prisma.communityPost.findMany({
        where: {
          communityId: { in: communityIds },
          deletedAt: null,
          createdAt: { gte: since },
        },
        orderBy: [{ likeCount: "desc" }, { commentCount: "desc" }, { createdAt: "desc" }],
        take: PAGE_SIZE + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: postSelect,
      });
    } else if (sort === "recent") {
      posts = await prisma.communityPost.findMany({
        where: { communityId: { in: communityIds }, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: PAGE_SIZE + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: postSelect,
      });
    } else {
      // HOT (default): pinned first, then mix of engagement + recency
      posts = await prisma.communityPost.findMany({
        where: { communityId: { in: communityIds }, deletedAt: null },
        orderBy: [
          { pinned: "desc" },
          { likeCount: "desc" },
          { createdAt: "desc" },
        ],
        take: PAGE_SIZE + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: postSelect,
      });
    }

    const hasMore = posts.length > PAGE_SIZE;
    const slice = hasMore ? posts.slice(0, PAGE_SIZE) : posts;

    // Enrichments
    const postIds = slice.map((p) => p.id);
    const authorIds = Array.from(new Set(slice.map((p) => p.author.id)));

    const [myLikes, ranks, specialTitles, communityConfigs] = await Promise.all([
      postIds.length
        ? prisma.communityLike.findMany({
            where: { userId, postId: { in: postIds } },
            select: { postId: true },
          })
        : Promise.resolve([]),
      authorIds.length
        ? prisma.communityMember.findMany({
            where: { userId: { in: authorIds }, communityId: { in: communityIds } },
            select: { userId: true, communityId: true, currentRank: true },
          })
        : Promise.resolve([]),
      authorIds.length
        ? prisma.userSpecialTitle.findMany({
            where: {
              userId: { in: authorIds },
              revokedAt: null,
            },
            orderBy: { assignedAt: "desc" },
            include: {
              title: {
                select: {
                  id: true,
                  name: true,
                  iconEmoji: true,
                  color: true,
                  glowColor: true,
                  animationType: true,
                  rarity: true,
                },
              },
            },
          })
        : Promise.resolve([]),
      communityIds.length
        ? prisma.community.findMany({
            where: { id: { in: communityIds } },
            select: { id: true, rankConfig: true },
          })
        : Promise.resolve([]),
    ]);

    // Preview: até 2 comentários top-level mais recentes por post
    const previewRows = postIds.length
      ? await prisma.communityComment.findMany({
          where: { postId: { in: postIds }, parentId: null, deletedAt: null },
          orderBy: { createdAt: "desc" },
          take: postIds.length * 4 + 20,
          select: {
            id: true,
            postId: true,
            content: true,
            createdAt: true,
            author: {
              select: { id: true, name: true, username: true, image: true },
            },
          },
        })
      : [];
    const commentsByPost = new Map<string, typeof previewRows>();
    for (const c of previewRows) {
      const arr = commentsByPost.get(c.postId) ?? [];
      if (arr.length < 2) {
        arr.push(c);
        commentsByPost.set(c.postId, arr);
      }
    }

    const likedSet = new Set(myLikes.map((l) => l.postId).filter(Boolean) as string[]);
    const rankByKey = new Map<string, number>();
    for (const r of ranks) rankByKey.set(`${r.communityId}:${r.userId}`, r.currentRank);
    const titleByUser = new Map<string, typeof specialTitles[number]["title"]>();
    for (const ut of specialTitles) {
      if (!titleByUser.has(ut.userId)) titleByUser.set(ut.userId, ut.title);
    }
    const rankConfigByCommId = new Map(
      communityConfigs.map((c) => [c.id, c.rankConfig]),
    );

    return NextResponse.json({
      posts: slice.map((p) => {
        const rank = rankByKey.get(`${p.community.id}:${p.author.id}`) ?? 1;
        // ordem cronológica crescente (mais antigo → mais novo) para exibição
        const topComments = (commentsByPost.get(p.id) ?? []).slice().reverse();
        return {
          ...p,
          likedByMe: likedSet.has(p.id),
          authorRank: rank,
          authorRankName: resolveRankName(rankConfigByCommId.get(p.community.id), rank),
          authorSpecialTitle: titleByUser.get(p.author.id) ?? null,
          topComments,
        };
      }),
      nextCursor: hasMore ? slice[slice.length - 1].id : null,
      isFallback,
      sort,
    });
  } catch (error) {
    console.error("[/api/communities/feed GET]", error);
    return NextResponse.json({ error: "Failed to fetch feed" }, { status: 500 });
  }
}

const postSelect = {
  id: true,
  content: true,
  imageUrl: true,
  likeCount: true,
  commentCount: true,
  pinned: true,
  createdAt: true,
  author: {
    select: {
      id: true,
      name: true,
      username: true,
      image: true,
    },
  },
  community: {
    select: {
      id: true,
      slug: true,
      name: true,
      iconEmoji: true,
      themeColor: true,
      glowColor: true,
    },
  },
} as const;
