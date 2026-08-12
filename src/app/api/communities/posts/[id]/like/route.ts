import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";
import {
  checkCommunityAccess,
  grantReputation,
  REP_POINTS,
} from "@/lib/community";

/**
 * POST /api/communities/posts/[id]/like
 * Toggle like em post. Concede +2pt ao autor (se não for self-like).
 *
 * Returns: { liked: boolean, likeCount: number, leveledUp: boolean }
 */
export async function POST(
  _request: NextRequest,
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
      select: { id: true, communityId: true, authorId: true, deletedAt: true },
    });
    if (!post || post.deletedAt) {
      return NextResponse.json({ error: "Post não encontrado" }, { status: 404 });
    }

    const access = await checkCommunityAccess(userId, post.communityId);
    if (access.banned) {
      return NextResponse.json(
        { error: "Você não pode curtir nesta comunidade" },
        { status: 403 },
      );
    }

    // Toggle: se já existe like, remove. Senão, cria.
    const existing = await prisma.communityLike.findUnique({
      where: { userId_postId: { userId, postId } },
      select: { id: true },
    });

    let liked: boolean;
    let likeCount: number;
    let leveledUp = false;
    const isSelfLike = post.authorId === userId;

    if (existing) {
      // Unlike
      const updatedPost = await prisma.$transaction(async (tx) => {
        await tx.communityLike.delete({ where: { id: existing.id } });
        return tx.communityPost.update({
          where: { id: postId },
          data: { likeCount: { decrement: 1 } },
          select: { likeCount: true },
        });
      });
      liked = false;
      likeCount = updatedPost.likeCount;

      // Decrementa rep do autor (se não foi self-like)
      if (!isSelfLike) {
        await grantReputation({
          userId: post.authorId,
          communityId: post.communityId,
          points: -REP_POINTS.POST_LIKE_RECEIVED,
        });
      }
    } else {
      // Like
      const updatedPost = await prisma.$transaction(async (tx) => {
        await tx.communityLike.create({
          data: { userId, postId },
        });
        return tx.communityPost.update({
          where: { id: postId },
          data: { likeCount: { increment: 1 } },
          select: { likeCount: true },
        });
      });
      liked = true;
      likeCount = updatedPost.likeCount;

      if (!isSelfLike) {
        const rep = await grantReputation({
          userId: post.authorId,
          communityId: post.communityId,
          points: REP_POINTS.POST_LIKE_RECEIVED,
        });
        leveledUp = rep.leveledUp;
      }
    }

    return NextResponse.json({ liked, likeCount, leveledUp });
  } catch (error) {
    console.error("[/api/communities/posts/[id]/like POST]", error);
    return NextResponse.json({ error: "Failed to toggle like" }, { status: 500 });
  }
}
