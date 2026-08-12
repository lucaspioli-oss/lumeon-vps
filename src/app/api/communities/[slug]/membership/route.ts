import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { checkCommunityAccess } from "@/lib/community";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * POST /api/communities/[slug]/membership
 * Entrar na comunidade. Idempotente.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { slug } = await params;

    const community = await prisma.community.findUnique({
      where: { slug },
      select: { id: true, status: true },
    });
    if (!community || community.status !== "APPROVED") {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }

    const access = await checkCommunityAccess(userId, community.id);
    if (access.banned) {
      return NextResponse.json(
        {
          error:
            access.scope === "global"
              ? "Você foi banido das comunidades"
              : "Você foi banido desta comunidade",
        },
        { status: 403 },
      );
    }

    // Upsert membership + incrementa contador atomicamente
    await prisma.$transaction(async (tx) => {
      const existing = await tx.communityMember.findUnique({
        where: { communityId_userId: { communityId: community.id, userId } },
        select: { id: true },
      });
      if (existing) return;

      await tx.communityMember.create({
        data: {
          communityId: community.id,
          userId,
          role: "MEMBER",
        },
      });
      await tx.community.update({
        where: { id: community.id },
        data: { memberCount: { increment: 1 } },
      });
    });

    return NextResponse.json({ ok: true, joined: true });
  } catch (error) {
    console.error("[/api/communities/[slug]/membership POST]", error);
    return NextResponse.json({ error: "Failed to join" }, { status: 500 });
  }
}

/**
 * DELETE /api/communities/[slug]/membership
 * Sair da comunidade. Idempotente.
 *
 * NOTA: por enquanto, sair zera o reputationPoints/currentRank quando
 * voltar (memberhip recriada). Manter histórico de rep ao re-entrar
 * pode ser considerado em fase futura.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { slug } = await params;

    const community = await prisma.community.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!community) {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      const member = await tx.communityMember.findUnique({
        where: { communityId_userId: { communityId: community.id, userId } },
        select: { id: true, role: true },
      });
      if (!member) return;

      // Owner não pode sair sem transferir ownership (regra de negócio)
      if (member.role === "OWNER") {
        throw new Error("OWNER_CANNOT_LEAVE");
      }

      await tx.communityMember.delete({ where: { id: member.id } });
      await tx.community.update({
        where: { id: community.id },
        data: { memberCount: { decrement: 1 } },
      });
    });

    return NextResponse.json({ ok: true, left: true });
  } catch (error) {
    if (error instanceof Error && error.message === "OWNER_CANNOT_LEAVE") {
      return NextResponse.json(
        {
          error:
            "Você é owner desta comunidade. Transfira o ownership antes de sair.",
        },
        { status: 400 },
      );
    }
    console.error("[/api/communities/[slug]/membership DELETE]", error);
    return NextResponse.json({ error: "Failed to leave" }, { status: 500 });
  }
}
