import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import {
  checkCommunityAccess,
  grantReputation,
  REP_POINTS,
} from "@/lib/community";
import { notifyEndorsementReceived } from "@/lib/community-notifications";
import { requireActivePlan } from "@/lib/require-plan";

const MAX_MESSAGE_LENGTH = 280;

/**
 * POST /api/communities/[slug]/endorse/[userId]
 * Endossa publicamente outro usuário dentro da comunidade. +10pt ao recebedor.
 * Idempotente: tentar endossar de novo retorna 409.
 *
 * Body: { message?: string }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; userId: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const fromUserId = session.user.id;
    const { slug, userId: toUserId } = await params;

    if (fromUserId === toUserId) {
      return NextResponse.json(
        { error: "Você não pode endossar a si mesmo" },
        { status: 400 },
      );
    }

    const community = await prisma.community.findUnique({
      where: { slug },
      select: { id: true, status: true, name: true, slug: true },
    });
    if (!community || community.status !== "APPROVED") {
      return NextResponse.json({ error: "Comunidade não encontrada" }, { status: 404 });
    }

    const access = await checkCommunityAccess(fromUserId, community.id);
    if (access.banned) {
      return NextResponse.json(
        { error: "Você não pode endossar nesta comunidade" },
        { status: 403 },
      );
    }

    // Ambos precisam ser membros
    const [fromMember, toMember] = await Promise.all([
      prisma.communityMember.findUnique({
        where: { communityId_userId: { communityId: community.id, userId: fromUserId } },
        select: { id: true },
      }),
      prisma.communityMember.findUnique({
        where: { communityId_userId: { communityId: community.id, userId: toUserId } },
        select: { id: true },
      }),
    ]);
    if (!fromMember) {
      return NextResponse.json(
        { error: "Entre na comunidade antes de endossar" },
        { status: 403 },
      );
    }
    if (!toMember) {
      return NextResponse.json(
        { error: "Usuário não é membro desta comunidade" },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => ({}));
    let message: string | null = null;
    if (body.message != null) {
      message = String(body.message).trim().slice(0, MAX_MESSAGE_LENGTH);
      if (!message) message = null;
    }

    // Tenta criar — se já existe, retorna 409
    try {
      await prisma.communityEndorsement.create({
        data: {
          communityId: community.id,
          fromUserId,
          toUserId,
          message,
        },
      });
    } catch (err: unknown) {
      // P2002 = unique constraint violation
      if (err && typeof err === "object" && "code" in err && err.code === "P2002") {
        return NextResponse.json(
          { error: "Você já endossou esse membro nesta comunidade" },
          { status: 409 },
        );
      }
      throw err;
    }

    const rep = await grantReputation({
      userId: toUserId,
      communityId: community.id,
      points: REP_POINTS.ENDORSEMENT_RECEIVED,
    });

    // Notificar destinatário (fail-safe)
    try {
      const fromUser = await prisma.user.findUnique({
        where: { id: fromUserId },
        select: { name: true, username: true },
      });
      await notifyEndorsementReceived({
        userId: toUserId,
        fromUserId,
        fromName: fromUser?.name ?? fromUser?.username ?? "Alguém",
        communityName: community.name,
        communitySlug: community.slug,
        message,
      });
    } catch (e) {
      console.warn("[endorse] notify failed:", e);
    }

    return NextResponse.json({
      ok: true,
      pointsGranted: REP_POINTS.ENDORSEMENT_RECEIVED,
      leveledUp: rep.leveledUp,
    });
  } catch (error) {
    console.error("[/api/communities/[slug]/endorse POST]", error);
    return NextResponse.json(
      { error: "Failed to endorse" },
      { status: 500 },
    );
  }
}
