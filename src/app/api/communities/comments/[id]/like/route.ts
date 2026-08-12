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
 * POST /api/communities/comments/[id]/like
 * Toggle like em comentário. +1pt ao autor (se não self-like).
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
    const { id: commentId } = await params;

    const comment = await prisma.communityComment.findUnique({
      where: { id: commentId },
      select: {
        id: true,
        authorId: true,
        deletedAt: true,
        post: { select: { communityId: true } },
      },
    });
    if (!comment || comment.deletedAt) {
      return NextResponse.json({ error: "Comentário não encontrado" }, { status: 404 });
    }

    const communityId = comment.post.communityId;

    const access = await checkCommunityAccess(userId, communityId);
    if (access.banned) {
      return NextResponse.json(
        { error: "Você não pode curtir nesta comunidade" },
        { status: 403 },
      );
    }

    const existing = await prisma.communityLike.findUnique({
      where: { userId_commentId: { userId, commentId } },
      select: { id: true },
    });

    let liked: boolean;
    let likeCount: number;
    let leveledUp = false;
    const isSelfLike = comment.authorId === userId;

    if (existing) {
      const updated = await prisma.$transaction(async (tx) => {
        await tx.communityLike.delete({ where: { id: existing.id } });
        return tx.communityComment.update({
          where: { id: commentId },
          data: { likeCount: { decrement: 1 } },
          select: { likeCount: true },
        });
      });
      liked = false;
      likeCount = updated.likeCount;

      if (!isSelfLike) {
        await grantReputation({
          userId: comment.authorId,
          communityId,
          points: -REP_POINTS.COMMENT_LIKE_RECEIVED,
        });
      }
    } else {
      const updated = await prisma.$transaction(async (tx) => {
        await tx.communityLike.create({
          data: { userId, commentId },
        });
        return tx.communityComment.update({
          where: { id: commentId },
          data: { likeCount: { increment: 1 } },
          select: { likeCount: true },
        });
      });
      liked = true;
      likeCount = updated.likeCount;

      if (!isSelfLike) {
        const rep = await grantReputation({
          userId: comment.authorId,
          communityId,
          points: REP_POINTS.COMMENT_LIKE_RECEIVED,
        });
        leveledUp = rep.leveledUp;
      }
    }

    return NextResponse.json({ liked, likeCount, leveledUp });
  } catch (error) {
    console.error("[/api/communities/comments/[id]/like POST]", error);
    return NextResponse.json({ error: "Failed to toggle like" }, { status: 500 });
  }
}
