import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { notifySubTribeApproved } from "@/lib/community-notifications";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/communities/[id]/approve
 * Aprova subcomunidade proposta. Cria membership do criador como OWNER.
 */
export async function POST(
  _request: NextRequest,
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
    const community = await prisma.community.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true, status: true, createdById: true },
    });
    if (!community) {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }
    if (community.status !== "PENDING") {
      return NextResponse.json(
        { error: `Comunidade está ${community.status}, não pode aprovar` },
        { status: 400 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.community.update({
        where: { id },
        data: {
          status: "APPROVED",
          approvedById: user.id,
          approvedAt: new Date(),
          rejectedReason: null,
        },
      });
      // Criador vira OWNER automaticamente
      if (community.createdById) {
        const exists = await tx.communityMember.findUnique({
          where: {
            communityId_userId: {
              communityId: id,
              userId: community.createdById,
            },
          },
          select: { id: true },
        });
        if (!exists) {
          await tx.communityMember.create({
            data: {
              communityId: id,
              userId: community.createdById,
              role: "OWNER",
            },
          });
          await tx.community.update({
            where: { id },
            data: { memberCount: { increment: 1 } },
          });
        } else {
          // Já é membro — promove a OWNER
          await tx.communityMember.update({
            where: { id: exists.id },
            data: { role: "OWNER" },
          });
        }
      }
    });

    // Notificar criador (fail-safe)
    if (community.createdById) {
      try {
        await notifySubTribeApproved({
          userId: community.createdById,
          communityName: community.name,
          communitySlug: community.slug,
        });
      } catch (e) {
        console.warn("[approve] notify failed:", e);
      }
    }

    return NextResponse.json({ ok: true, approved: true });
  } catch (error) {
    console.error("[/api/admin/communities/[id]/approve POST]", error);
    return NextResponse.json({ error: "Failed to approve" }, { status: 500 });
  }
}
