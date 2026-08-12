import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";
import {
  checkCommunityAccess,
  countTodayPosts,
  grantReputation,
  REP_POINTS,
  POST_DAILY_REP_CAP,
  resolveRankName,
} from "@/lib/community";

const PAGE_SIZE = 20;
const MAX_CONTENT_LENGTH = 4000;

/**
 * GET /api/communities/[slug]/posts
 * Lista posts paginados (cursor-based).
 *
 * Query:
 *   - cursor: id do último post da página anterior
 *   - limit: 1-50 (default 20)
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
    const { slug } = await params;

    const community = await prisma.community.findUnique({
      where: { slug },
      select: { id: true, rankConfig: true, status: true },
    });
    if (!community || community.status !== "APPROVED") {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10) || 20),
    );

    const posts = await prisma.communityPost.findMany({
      where: {
        communityId: community.id,
        deletedAt: null,
      },
      orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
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
      },
    });

    const hasMore = posts.length > limit;
    const slice = hasMore ? posts.slice(0, limit) : posts;

    // Liked-by-me flags
    const likedSet = new Set<string>();
    if (slice.length > 0) {
      const myLikes = await prisma.communityLike.findMany({
        where: {
          userId,
          postId: { in: slice.map((p) => p.id) },
        },
        select: { postId: true },
      });
      for (const l of myLikes) if (l.postId) likedSet.add(l.postId);
    }

    // Author's rank within this community
    const authorIds = Array.from(new Set(slice.map((p) => p.author.id)));
    const [memberships, activeTitles] = await Promise.all([
      authorIds.length
        ? prisma.communityMember.findMany({
            where: {
              communityId: community.id,
              userId: { in: authorIds },
            },
            select: { userId: true, currentRank: true },
          })
        : Promise.resolve([]),
      authorIds.length
        ? prisma.userSpecialTitle.findMany({
            where: {
              userId: { in: authorIds },
              revokedAt: null,
              OR: [
                { communityId: community.id },
                { communityId: null }, // títulos globais
              ],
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
    ]);
    // Preview: até 2 comentários top-level mais recentes por post
    const postIds = slice.map((p) => p.id);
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

    const rankByUserId = new Map(
      memberships.map((m) => [m.userId, m.currentRank]),
    );
    // Mais recente por usuário (já ordenado desc)
    const titleByUserId = new Map<string, typeof activeTitles[number]["title"]>();
    for (const ut of activeTitles) {
      if (!titleByUserId.has(ut.userId)) {
        titleByUserId.set(ut.userId, ut.title);
      }
    }

    return NextResponse.json({
      posts: slice.map((p) => {
        const rank = rankByUserId.get(p.author.id) ?? 1;
        // ordem cronológica crescente (mais antigo → mais novo) para exibição
        const topComments = (commentsByPost.get(p.id) ?? [])
          .slice()
          .reverse();
        return {
          ...p,
          likedByMe: likedSet.has(p.id),
          authorRank: rank,
          authorRankName: resolveRankName(community.rankConfig, rank),
          authorSpecialTitle: titleByUserId.get(p.author.id) ?? null,
          topComments,
        };
      }),
      nextCursor: hasMore ? slice[slice.length - 1].id : null,
    });
  } catch (error) {
    console.error("[/api/communities/[slug]/posts GET]", error);
    return NextResponse.json(
      { error: "Failed to fetch posts" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/communities/[slug]/posts
 * Cria novo post. Requer membership.
 *
 * Body:
 *   - content: string (1-4000 chars)
 *   - imageUrl: string (opcional)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;
    const userId = session.user.id;
    const { slug } = await params;

    const community = await prisma.community.findUnique({
      where: { slug },
      select: { id: true, status: true },
    });
    if (!community || community.status !== "APPROVED") {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }

    const access = await checkCommunityAccess(userId, community.id);
    if (access.banned) {
      return NextResponse.json(
        {
          error:
            access.scope === "global"
              ? "Você foi banido das comunidades"
              : "Você foi banido desta comunidade",
        },
        { status: 403 },
      );
    }

    // Membership obrigatória pra postar
    const member = await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId: community.id, userId } },
      select: { id: true },
    });
    if (!member) {
      return NextResponse.json(
        { error: "Entre na comunidade antes de postar" },
        { status: 403 },
      );
    }

    const body = await request.json();
    const content = String(body.content ?? "").trim();
    const imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;

    if (!content || content.length > MAX_CONTENT_LENGTH) {
      return NextResponse.json(
        { error: `Conteúdo deve ter entre 1 e ${MAX_CONTENT_LENGTH} caracteres` },
        { status: 400 },
      );
    }

    const post = await prisma.$transaction(async (tx) => {
      const created = await tx.communityPost.create({
        data: {
          communityId: community.id,
          authorId: userId,
          content,
          imageUrl,
        },
        select: { id: true, createdAt: true },
      });
      await tx.community.update({
        where: { id: community.id },
        data: { postCount: { increment: 1 } },
      });
      return created;
    });

    // Concede +1pt se ainda dentro do cap diário (3 primeiros posts/dia)
    const todayCount = await countTodayPosts({ userId, communityId: community.id });
    let leveledUp = false;
    let pointsGranted = 0;
    if (todayCount <= POST_DAILY_REP_CAP) {
      const result = await grantReputation({
        userId,
        communityId: community.id,
        points: REP_POINTS.POST_CREATED,
      });
      leveledUp = result.leveledUp;
      pointsGranted = REP_POINTS.POST_CREATED;
    }

    return NextResponse.json({
      ok: true,
      post,
      reputation: {
        pointsGranted,
        leveledUp,
        dailyCapReached: todayCount >= POST_DAILY_REP_CAP,
      },
    });
  } catch (error) {
    console.error("[/api/communities/[slug]/posts POST]", error);
    return NextResponse.json({ error: "Failed to create post" }, { status: 500 });
  }
}
