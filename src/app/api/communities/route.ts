import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isUserGloballyBanned } from "@/lib/community";
import { pickLocale, localizeRow } from "@/lib/locale";
import type { CommunityModule, CommunityType } from "@prisma/client";

/**
 * GET /api/communities
 * Lista todas comunidades visíveis (status=APPROVED) + flag isMember.
 *
 * Query params:
 *   - module: HABITOS | AGENDA | ... (filter by module)
 *   - type: OFFICIAL | USER_CREATED
 *   - q: search term (matches name, description)
 *   - parent: slug da comunidade pai (lista subcomunidades de uma comunidade oficial)
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const loc = pickLocale(request.headers.get("accept-language"));
    const { searchParams } = new URL(request.url);
    const moduleFilter = searchParams.get("module") as CommunityModule | null;
    const typeFilter = searchParams.get("type") as CommunityType | null;
    const q = searchParams.get("q")?.trim();
    const parent = searchParams.get("parent")?.trim();

    const banned = await isUserGloballyBanned(userId);
    if (banned) {
      return NextResponse.json(
        { error: "Você foi banido das comunidades" },
        { status: 403 },
      );
    }

    let parentId: string | undefined;
    if (parent) {
      const parentRow = await prisma.community.findUnique({
        where: { slug: parent },
        select: { id: true },
      });
      parentId = parentRow?.id;
    }

    const communities = await prisma.community.findMany({
      where: {
        status: "APPROVED",
        ...(moduleFilter ? { moduleType: moduleFilter } : {}),
        ...(typeFilter ? { type: typeFilter } : {}),
        ...(parentId !== undefined ? { parentId } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [
        { type: "asc" }, // OFFICIAL antes de USER_CREATED
        { memberCount: "desc" },
      ],
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        coverImage: true,
        iconEmoji: true,
        themeColor: true,
        glowColor: true,
        moduleType: true,
        type: true,
        memberCount: true,
        postCount: true,
        parentId: true,
        translations: true,
      },
    });

    // Quais o user é membro
    const memberships = await prisma.communityMember.findMany({
      where: {
        userId,
        communityId: { in: communities.map((c) => c.id) },
      },
      select: { communityId: true },
    });
    const memberSet = new Set(memberships.map((m) => m.communityId));

    return NextResponse.json({
      communities: communities.map((c) => ({
        ...localizeRow(c, loc),
        isMember: memberSet.has(c.id),
      })),
    });
  } catch (error) {
    console.error("[/api/communities GET]", error);
    return NextResponse.json(
      { error: "Failed to list communities" },
      { status: 500 },
    );
  }
}
