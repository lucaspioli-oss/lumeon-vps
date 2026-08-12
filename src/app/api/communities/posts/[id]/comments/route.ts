import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { checkCommunityAccess, resolveRankName } from "@/lib/community";
import {
  notifyCommentOnPost,
  notifyCommentReply,
  notifyMention,
} from "@/lib/community-notifications";
import { extractMentions } from "@/lib/mentions";
import { requireActivePlan } from "@/lib/require-plan";

const MAX_COMMENT_LENGTH = 1000;

interface RawComment {
  id: string;
  content: string;
  likeCount: number;
  replyCount: number;
  parentId: string | null;
  createdAt: Date;
  author: {
    id: string;
    name: string | null;
    username: string | null;
    image: string | null;
  };
}

/**
 * Enriquece comentários crus com likedByMe + rank do autor.
 */
async function serializeComments(
  rows: RawComment[],
  ctx: { userId: string; communityId: string; rankConfig: unknown },
) {
  if (rows.length === 0) return [];

  const likedSet = new Set<string>();
  const myLikes = await prisma.communityLike.findMany({
    where: { userId: ctx.userId, commentId: { in: rows.map((c) => c.id) } },
    select: { commentId: true },
  });
  for (const l of myLikes) if (l.commentId) likedSet.add(l.commentId);

  const authorIds = Array.from(new Set(rows.map((c) => c.author.id)));
  const memberships = await prisma.communityMember.findMany({
    where: { communityId: ctx.communityId, userId: { in: authorIds } },
    select: { userId: true, currentRank: true },
  });
  const rankByUserId = new Map(memberships.map((m) => [m.userId, m.currentRank]));

  return rows.map((c) => {
    const rank = rankByUserId.get(c.author.id) ?? 1;
    return {
      id: c.id,
      content: c.content,
      likeCount: c.likeCount,
      replyCount: c.replyCount,
      parentId: c.parentId,
      createdAt: c.createdAt,
      author: c.author,
      likedByMe: likedSet.has(c.id),
      authorRank: rank,
      authorRankName: resolveRankName(ctx.rankConfig, rank),
    };
  });
}

/**
 * GET /api/communities/posts/[id]/comments
 * - Sem `parentId`: lista comentários top-level (oldest-first, cursor-based),
 *   cada um com `replyCount`.
 * - Com `?parentId=X`: lista as respostas de um comentário (oldest-first).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id: postId } = await params;

    const post = await prisma.communityPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        communityId: true,
        deletedAt: true,
        community: { select: { rankConfig: true } },
      },
    });
    if (!post || post.deletedAt) {
      return NextResponse.json({ error: "Post não encontrado" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const parentId = searchParams.get("parentId");
    const limit = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get("limit") ?? "30", 10) || 30),
    );

    const rows = await prisma.communityComment.findMany({
      where: {
        postId,
        deletedAt: null,
        // top-level (parentId null) ou respostas de um comentário específico
        parentId: parentId ?? null,
      },
      orderBy: { createdAt: "asc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        content: true,
        likeCount: true,
        replyCount: true,
        parentId: true,
        createdAt: true,
        author: {
          select: { id: true, name: true, username: true, image: true },
        },
      },
    });

    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;

    const comments = await serializeComments(slice, {
      userId,
      communityId: post.communityId,
      rankConfig: post.community.rankConfig,
    });

    return NextResponse.json({
      comments,
      nextCursor: hasMore ? slice[slice.length - 1].id : null,
    });
  } catch (error) {
    console.error("[/api/communities/posts/[id]/comments GET]", error);
    return NextResponse.json(
      { error: "Failed to fetch comments" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/communities/posts/[id]/comments
 * Cria comentário ou resposta. Não dá pontos ao autor (likes é que dão).
 *
 * Body: { content: string, parentId?: string }
 * Threading de 1 nível: se `parentId` for uma resposta, é achatado para o
 * comentário top-level (root) — quem foi respondido é avisado e normalmente
 * mencionado com @ no texto.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id: postId } = await params;

    const post = await prisma.communityPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        communityId: true,
        authorId: true,
        deletedAt: true,
        community: { select: { slug: true, rankConfig: true } },
      },
    });
    if (!post || post.deletedAt) {
      return NextResponse.json({ error: "Post não encontrado" }, { status: 404 });
    }

    const access = await checkCommunityAccess(userId, post.communityId);
    if (access.banned) {
      return NextResponse.json(
        { error: "Você não pode comentar nesta comunidade" },
        { status: 403 },
      );
    }

    const member = await prisma.communityMember.findUnique({
      where: {
        communityId_userId: { communityId: post.communityId, userId },
      },
      select: { id: true, currentRank: true },
    });
    if (!member) {
      return NextResponse.json(
        { error: "Entre na comunidade antes de comentar" },
        { status: 403 },
      );
    }

    const body = await request.json();
    const content = String(body.content ?? "").trim();
    if (!content || content.length > MAX_COMMENT_LENGTH) {
      return NextResponse.json(
        { error: `Comentário deve ter entre 1 e ${MAX_COMMENT_LENGTH} caracteres` },
        { status: 400 },
      );
    }

    // Resolve threading: respostas a respostas são achatadas no root.
    let rootParentId: string | null = null;
    let replyToUserId: string | null = null;
    const rawParentId = body.parentId ? String(body.parentId) : null;
    if (rawParentId) {
      const target = await prisma.communityComment.findFirst({
        where: { id: rawParentId, postId, deletedAt: null },
        select: { id: true, parentId: true, authorId: true },
      });
      if (!target) {
        return NextResponse.json(
          { error: "Comentário que você está respondendo não existe mais" },
          { status: 404 },
        );
      }
      rootParentId = target.parentId ?? target.id;
      replyToUserId = target.authorId;
    }

    const comment = await prisma.$transaction(async (tx) => {
      const created = await tx.communityComment.create({
        data: { postId, authorId: userId, content, parentId: rootParentId },
        select: { id: true, createdAt: true, content: true, likeCount: true },
      });
      await tx.communityPost.update({
        where: { id: postId },
        data: { commentCount: { increment: 1 } },
      });
      if (rootParentId) {
        await tx.communityComment.update({
          where: { id: rootParentId },
          data: { replyCount: { increment: 1 } },
        });
      }
      return created;
    });

    // Notificações (fail-safe). Dedupe: nunca notifica o mesmo user 2x e nunca self.
    try {
      const fromUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, username: true },
      });
      const fromName = fromUser?.name ?? fromUser?.username ?? "Alguém";
      const notified = new Set<string>([userId]);

      if (rootParentId && replyToUserId) {
        // É uma resposta → avisa quem foi respondido
        if (!notified.has(replyToUserId)) {
          await notifyCommentReply({
            userId: replyToUserId,
            fromUserId: userId,
            fromName,
            communitySlug: post.community.slug,
            postId,
            replyPreview: content,
          });
          notified.add(replyToUserId);
        }
      } else {
        // É um comentário top-level → avisa o autor do post
        if (!notified.has(post.authorId)) {
          await notifyCommentOnPost({
            userId: post.authorId,
            fromUserId: userId,
            fromName,
            communitySlug: post.community.slug,
            postPreview: content,
          });
          notified.add(post.authorId);
        }
      }

      // Menções @username
      const usernames = extractMentions(content);
      if (usernames.length > 0) {
        const mentioned = await prisma.user.findMany({
          where: { username: { in: usernames } },
          select: { id: true },
        });
        for (const u of mentioned) {
          if (notified.has(u.id)) continue;
          await notifyMention({
            userId: u.id,
            fromUserId: userId,
            fromName,
            communitySlug: post.community.slug,
            postId,
            preview: content,
          });
          notified.add(u.id);
        }
      }
    } catch (e) {
      console.warn("[comments] notify failed:", e);
    }

    // Retorna o comentário já serializado pro client inserir localmente.
    const author = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, username: true, image: true },
    });
    const rank = member.currentRank ?? 1;

    return NextResponse.json({
      ok: true,
      comment: {
        id: comment.id,
        content: comment.content,
        likeCount: comment.likeCount,
        replyCount: 0,
        parentId: rootParentId,
        createdAt: comment.createdAt,
        author,
        likedByMe: false,
        authorRank: rank,
        authorRankName: resolveRankName(post.community.rankConfig, rank),
      },
    });
  } catch (error) {
    console.error("[/api/communities/posts/[id]/comments POST]", error);
    return NextResponse.json(
      { error: "Failed to create comment" },
      { status: 500 },
    );
  }
}
