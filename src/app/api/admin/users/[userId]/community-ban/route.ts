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
 * POST /api/admin/users/[userId]/community-ban
 * Bane usuário globalmente das comunidades.
 *
 * Body: { reason?: string, expiresAt?: ISO date | null }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { userId } = await params;
    const body = await request.json().catch(() => ({}));
    const reason = body.reason ? String(body.reason).trim().slice(0, 500) : null;
    const expiresAt = body.expiresAt ? new Date(String(body.expiresAt)) : null;

    if (userId === admin.id) {
      return NextResponse.json({ error: "Você não pode banir a si mesmo" }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!target) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    await prisma.communityGlobalBan.upsert({
      where: { userId },
      create: {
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

    return NextResponse.json({ ok: true, banned: true });
  } catch (error) {
    console.error("[/api/admin/users/[userId]/community-ban POST]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/**
 * DELETE /api/admin/users/[userId]/community-ban
 * Remove ban global.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { userId } = await params;
    await prisma.communityGlobalBan.deleteMany({ where: { userId } });
    return NextResponse.json({ ok: true, unbanned: true });
  } catch (error) {
    console.error("[/api/admin/users/[userId]/community-ban DELETE]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
