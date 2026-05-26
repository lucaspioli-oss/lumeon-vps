import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import type { CommunityStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/communities
 * Lista todas comunidades (inclui PENDING/REJECTED).
 *
 * Query: status (PENDING | APPROVED | REJECTED | ARCHIVED)
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    const user = session?.user?.id
      ? await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { email: true },
        })
      : null;
    if (!isAdmin(user?.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") as CommunityStatus | null;

    const communities = await prisma.community.findMany({
      where: status ? { status } : {},
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: {
        createdBy: { select: { id: true, name: true, email: true, username: true } },
        approvedBy: { select: { name: true } },
        parent: { select: { slug: true, name: true } },
      },
    });

    return NextResponse.json({ communities });
  } catch (error) {
    console.error("[/api/admin/communities GET]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
