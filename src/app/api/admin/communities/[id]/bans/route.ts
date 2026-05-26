import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const session = await auth();
  const user = session?.user?.id
    ? await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, email: true },
      })
    : null;
  if (!isAdmin(user?.email)) return null;
  return user;
}

/**
 * GET /api/admin/communities/[id]/bans
 * Lista usuários banidos desta comunidade + ban global vigente (separado).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { id: communityId } = await params;

    const bans = await prisma.communityMemberBan.findMany({
      where: { communityId },
      orderBy: { bannedAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true, username: true, image: true } },
        bannedBy: { select: { name: true, email: true } },
      },
    });

    return NextResponse.json({ bans });
  } catch (error) {
    console.error("[/api/admin/communities/[id]/bans GET]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/**
 * POST /api/admin/communities/[id]/bans
 * Bane usuário desta comunidade.
 *
 * Body: { userId, reason?, expiresAt? }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { id: communityId } = await params;
    const body = await request.json();
    const userId = String(body.userId ?? "");
    if (!userId) {
      return NextResponse.json({ error: "userId obrigatório" }, { status: 400 });
    }

    const reason = body.reason ? String(body.reason).trim().slice(0, 500) : null;
    const expiresAt = body.expiresAt ? new Date(String(body.expiresAt)) : null;

    await prisma.communityMemberBan.upsert({
      where: { communityId_userId: { communityId, userId } },
      create: {
        communityId,
        userId,
        bannedById: admin.id,
        reason,
        expiresAt,
      },
      update: {
        bannedById: admin.id,
        reason,
        expiresAt,
        bannedAt: new Date(),
      },
    });

    // Remove membership se existir (impede que continue postando)
    await prisma.$transaction(async (tx) => {
      const member = await tx.communityMember.findUnique({
        where: { communityId_userId: { communityId, userId } },
        select: { id: true },
      });
      if (member) {
        await tx.communityMember.delete({ where: { id: member.id } });
        await tx.community.update({
          where: { id: communityId },
          data: { memberCount: { decrement: 1 } },
        });
      }
    });

    return NextResponse.json({ ok: true, banned: true });
  } catch (error) {
    console.error("[/api/admin/communities/[id]/bans POST]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/**
 * DELETE /api/admin/communities/[id]/bans?userId=xxx
 * Remove ban deste usuário nesta comunidade.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { id: communityId } = await params;
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");
    if (!userId) {
      return NextResponse.json({ error: "userId obrigatório" }, { status: 400 });
    }

    await prisma.communityMemberBan.deleteMany({
      where: { communityId, userId },
    });

    return NextResponse.json({ ok: true, unbanned: true });
  } catch (error) {
    console.error("[/api/admin/communities/[id]/bans DELETE]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
