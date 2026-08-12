import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * POST /api/communities/[slug]/chat/read
 * Marca o chat da comunidade como lido (atualiza chatLastReadAt do membro).
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const { slug } = await params;
    const community = await prisma.community.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!community) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await prisma.communityMember.updateMany({
      where: { communityId: community.id, userId: session.user.id },
      data: { chatLastReadAt: new Date() },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[/api/communities/[slug]/chat/read POST]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
