import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * Premiação de título especial GLOBAL do usuário atual.
 *
 * GET  → retorna o título global ativo ainda NÃO reconhecido (acknowledgedAt=null),
 *        para o app exibir o popup de premiação na entrada. { award: {...} | null }.
 * POST → marca como reconhecido (o usuário viu o popup), para não repetir.
 */

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ut = await prisma.userSpecialTitle.findFirst({
    where: {
      userId: session.user.id,
      revokedAt: null,
      acknowledgedAt: null,
      communityId: null,
      title: { communityId: null },
    },
    orderBy: { assignedAt: "desc" },
    include: {
      title: {
        select: {
          name: true,
          description: true,
          iconEmoji: true,
          color: true,
          glowColor: true,
          animationType: true,
          rarity: true,
        },
      },
    },
  });

  return NextResponse.json({ award: ut?.title ?? null });
}

export async function POST() {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;

  await prisma.userSpecialTitle.updateMany({
    where: {
      userId: session.user.id,
      revokedAt: null,
      acknowledgedAt: null,
      communityId: null,
    },
    data: { acknowledgedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
