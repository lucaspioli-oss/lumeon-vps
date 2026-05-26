import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import type {
  SpecialTitleAnimation,
  SpecialTitleRarity,
} from "@prisma/client";

export const dynamic = "force-dynamic";

const ALLOWED_ANIMATIONS: SpecialTitleAnimation[] = [
  "NONE",
  "PULSE",
  "SHIMMER",
  "HOLOGRAPHIC",
  "FIRE",
  "ICE",
  "ELECTRIC",
];
const ALLOWED_RARITIES: SpecialTitleRarity[] = [
  "SPECIAL",
  "RARE",
  "EPIC",
  "LEGENDARY",
];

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
 * GET /api/admin/special-titles
 * Lista todos os títulos especiais. Query: communityId pra filtrar.
 */
export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const communityId = searchParams.get("communityId");

    const titles = await prisma.specialTitle.findMany({
      where: communityId === "global"
        ? { communityId: null }
        : communityId
          ? { communityId }
          : {},
      orderBy: { createdAt: "desc" },
      include: {
        community: { select: { id: true, slug: true, name: true, iconEmoji: true } },
        _count: { select: { userTitles: true } },
      },
    });

    return NextResponse.json({ titles });
  } catch (error) {
    console.error("[/api/admin/special-titles GET]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/**
 * POST /api/admin/special-titles
 * Cria novo título especial.
 *
 * Body: { name, description?, iconEmoji?, communityId? (null=global),
 *         color, glowColor, animationType, rarity }
 */
export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const name = String(body.name ?? "").trim();
    if (!name || name.length > 60) {
      return NextResponse.json(
        { error: "Nome obrigatório (1-60 chars)" },
        { status: 400 },
      );
    }

    const animationType = (body.animationType as SpecialTitleAnimation) ?? "NONE";
    if (!ALLOWED_ANIMATIONS.includes(animationType)) {
      return NextResponse.json({ error: "Animation inválida" }, { status: 400 });
    }
    const rarity = (body.rarity as SpecialTitleRarity) ?? "SPECIAL";
    if (!ALLOWED_RARITIES.includes(rarity)) {
      return NextResponse.json({ error: "Rarity inválida" }, { status: 400 });
    }

    let communityId: string | null = null;
    if (body.communityId && body.communityId !== "global") {
      const community = await prisma.community.findUnique({
        where: { id: String(body.communityId) },
        select: { id: true },
      });
      if (!community) {
        return NextResponse.json(
          { error: "Comunidade não encontrada" },
          { status: 404 },
        );
      }
      communityId = community.id;
    }

    const title = await prisma.specialTitle.create({
      data: {
        name,
        description: body.description ? String(body.description).trim().slice(0, 500) : null,
        iconEmoji: body.iconEmoji ? String(body.iconEmoji).trim().slice(0, 4) : null,
        communityId,
        color: String(body.color ?? "#FFD700"),
        glowColor: String(body.glowColor ?? body.color ?? "#FFD700"),
        animationType,
        rarity,
        createdById: admin.id,
      },
    });

    return NextResponse.json({ ok: true, title });
  } catch (error) {
    console.error("[/api/admin/special-titles POST]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
