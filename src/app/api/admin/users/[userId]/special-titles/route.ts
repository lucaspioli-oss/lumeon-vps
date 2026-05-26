import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { notifySpecialTitle } from "@/lib/community-notifications";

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
 * GET /api/admin/users/[userId]/special-titles
 * Lista títulos atribuídos ao usuário (inclui revogados).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { userId } = await params;
    const userTitles = await prisma.userSpecialTitle.findMany({
      where: { userId },
      orderBy: { assignedAt: "desc" },
      include: {
        title: true,
        community: { select: { slug: true, name: true, iconEmoji: true } },
      },
    });
    return NextResponse.json({ userTitles });
  } catch (error) {
    console.error("[/api/admin/users/[userId]/special-titles GET]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/**
 * POST /api/admin/users/[userId]/special-titles
 * Atribui um título a um usuário.
 *
 * Body: { titleId, communityId? }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { userId } = await params;
    const body = await request.json();
    const titleId = String(body.titleId ?? "");
    const communityId = body.communityId ? String(body.communityId) : null;

    if (!titleId) {
      return NextResponse.json({ error: "titleId obrigatório" }, { status: 400 });
    }

    const [user, title] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
      prisma.specialTitle.findUnique({
        where: { id: titleId },
        select: {
          id: true,
          name: true,
          rarity: true,
          communityId: true,
          community: { select: { name: true, slug: true } },
        },
      }),
    ]);
    if (!user) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }
    if (!title) {
      return NextResponse.json({ error: "Título não encontrado" }, { status: 404 });
    }

    // Se título é por-comunidade, communityId DEVE bater (ou usar o do título)
    const effectiveCommunityId = title.communityId ?? communityId;

    // Se já tem ativo, retornar 409
    const existing = await prisma.userSpecialTitle.findFirst({
      where: {
        userId,
        titleId,
        communityId: effectiveCommunityId,
        revokedAt: null,
      },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Usuário já tem esse título ativo" },
        { status: 409 },
      );
    }

    const userTitle = await prisma.userSpecialTitle.create({
      data: {
        userId,
        titleId,
        communityId: effectiveCommunityId,
        assignedById: admin.id,
      },
    });

    // Notificar destinatário
    try {
      await notifySpecialTitle({
        userId,
        titleName: title.name,
        rarity: title.rarity,
        communityName: title.community?.name ?? null,
        communitySlug: title.community?.slug ?? null,
      });
    } catch (e) {
      console.warn("[special-title assign] notify failed:", e);
    }

    return NextResponse.json({ ok: true, userTitle });
  } catch (error) {
    console.error("[/api/admin/users/[userId]/special-titles POST]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
