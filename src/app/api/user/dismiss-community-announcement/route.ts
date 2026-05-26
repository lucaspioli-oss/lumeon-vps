import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

/**
 * POST /api/user/dismiss-community-announcement
 * Marca o aviso de lançamento da Comunidade como lido pra esse usuário.
 */
export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await prisma.user.update({
      where: { id: session.user.id },
      data: { dismissedCommunityAnnouncement: true },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[dismiss-community-announcement]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
