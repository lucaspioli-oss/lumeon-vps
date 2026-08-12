import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { requireActivePlan } from "@/lib/require-plan";

export const dynamic = "force-dynamic";

async function canModerate(userId: string, communityId: string): Promise<boolean> {
  const [user, member] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    }),
    prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
      select: { role: true },
    }),
  ]);
  if (isAdmin(user?.email)) return true;
  if (member?.role === "OWNER" || member?.role === "MODERATOR") return true;
  return false;
}

/**
 * PATCH /api/communities/posts/[id]
 * Mod/Owner: pin/unpin post.
 *
 * Body: { pinned: boolean }
 */
export async function PATCH(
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
      select: { id: true, communityId: true, authorId: true, deletedAt: true },
    });
    if (!post || post.deletedAt) {
      return NextResponse.json({ error: "Post não encontrado" }, { status: 404 });
    }

    if (!(await canModerate(userId, post.communityId))) {
      return NextResponse.json(
        { error: "Apenas owner/moderador da comunidade pode fixar posts" },
        { status: 403 },
      );
    }

    const body = await request.json();
    const pinned = Boolean(body.pinned);

    const updated = await prisma.communityPost.update({
      where: { id: postId },
      data: { pinned },
      select: { id: true, pinned: true },
    });

    return NextResponse.json({ ok: true, post: updated });
  } catch (error) {
    console.error("[/api/communities/posts/[id] PATCH]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/**
 * DELETE /api/communities/posts/[id]
 * Soft delete (autor próprio OU mod/owner).
 */
export async function DELETE(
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

    const isAuthor = post.authorId === userId;
    const isMod = await canModerate(userId, post.communityId);
    if (!isAuthor && !isMod) {
      return NextResponse.json(
        { error: "Você não pode remover este post" },
        { status: 403 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.communityPost.update({
        where: { id: postId },
        data: { deletedAt: new Date(), deletedById: userId },
      });
      await tx.community.update({
        where: { id: post.communityId },
        data: { postCount: { decrement: 1 } },
      });
    });

    return NextResponse.json({ ok: true, deleted: true });
  } catch (error) {
    console.error("[/api/communities/posts/[id] DELETE]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
