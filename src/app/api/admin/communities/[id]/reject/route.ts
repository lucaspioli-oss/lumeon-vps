import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { notifySubTribeRejected } from "@/lib/community-notifications";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/communities/[id]/reject
 * Rejeita subcomunidade proposta. Body: { reason: string }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    const user = session?.user?.id
      ? await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { id: true, email: true },
        })
      : null;
    if (!isAdmin(user?.email) || !user) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const reason = String(body.reason ?? "").trim() || null;

    const community = await prisma.community.findUnique({
      where: { id },
      select: { id: true, name: true, status: true, createdById: true },
    });
    if (!community) {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }
    if (community.status !== "PENDING") {
      return NextResponse.json(
        { error: `Comunidade está ${community.status}, não pode rejeitar` },
        { status: 400 },
      );
    }

    await prisma.community.update({
      where: { id },
      data: {
        status: "REJECTED",
        rejectedById: user.id,
        rejectedAt: new Date(),
        rejectedReason: reason,
      },
    });

    if (community.createdById) {
      try {
        await notifySubTribeRejected({
          userId: community.createdById,
          communityName: community.name,
          reason,
        });
      } catch (e) {
        console.warn("[reject] notify failed:", e);
      }
    }

    return NextResponse.json({ ok: true, rejected: true });
  } catch (error) {
    console.error("[/api/admin/communities/[id]/reject POST]", error);
    return NextResponse.json({ error: "Failed to reject" }, { status: 500 });
  }
}
