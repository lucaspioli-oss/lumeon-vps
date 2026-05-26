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
 * DELETE /api/admin/special-titles/[id]
 * Apaga um título especial. Cascata: revoga de todos usuários que tinham.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { id } = await params;
    await prisma.specialTitle.delete({ where: { id } });
    return NextResponse.json({ ok: true, deleted: true });
  } catch (error) {
    console.error("[/api/admin/special-titles/[id] DELETE]", error);
    return NextResponse.json({ error: "Failed to delete" }, { status: 500 });
  }
}
