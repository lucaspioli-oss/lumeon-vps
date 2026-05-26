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
 * DELETE /api/admin/users/[userId]/special-titles/[titleId]
 * Revoga título ativo do usuário (soft: seta revokedAt).
 *
 * Query: communityId (se título é per-comunidade)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string; titleId: string }> },
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { userId, titleId } = await params;
    const { searchParams } = new URL(request.url);
    const communityId = searchParams.get("communityId");

    const result = await prisma.userSpecialTitle.updateMany({
      where: {
        userId,
        titleId,
        ...(communityId ? { communityId } : {}),
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
        revokedById: admin.id,
      },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { error: "Atribuição ativa não encontrada" },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true, revoked: true });
  } catch (error) {
    console.error("[/api/admin/users/[userId]/special-titles/[titleId] DELETE]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
