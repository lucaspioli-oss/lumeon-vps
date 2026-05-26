import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

/**
 * GET /api/user/community-announcement
 * Retorna se o usuário ainda precisa ver o aviso de lançamento.
 *
 * Some quando: dismissedCommunityAnnouncement=true OR já é membro de
 * pelo menos uma comunidade (não precisa mais ser instruído).
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ show: false });
    }
    const userId = session.user.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { dismissedCommunityAnnouncement: true },
    });

    if (!user) return NextResponse.json({ show: false });
    if (user.dismissedCommunityAnnouncement) return NextResponse.json({ show: false });

    return NextResponse.json({ show: true });
  } catch (error) {
    console.error("[community-announcement GET]", error);
    return NextResponse.json({ show: false });
  }
}
