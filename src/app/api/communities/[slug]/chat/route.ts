import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { checkCommunityAccess, resolveRankName } from "@/lib/community";
import { broadcast } from "@/lib/supabase/broadcast";
import { communityChannel, CHAT_EVENTS } from "@/lib/supabase/realtime";
import { extractMentions } from "@/lib/mentions";
import { notifyMention } from "@/lib/community-notifications";
import { requireActivePlan } from "@/lib/require-plan";

const MAX_CHAT_LENGTH = 2000;

interface ChatRow {
  id: string;
  content: string;
  createdAt: Date;
  author: {
    id: string;
    name: string | null;
    username: string | null;
    image: string | null;
  };
}

async function serializeChat(
  rows: ChatRow[],
  ctx: { communityId: string; rankConfig: unknown },
) {
  if (rows.length === 0) return [];
  const authorIds = Array.from(new Set(rows.map((m) => m.author.id)));
  const memberships = await prisma.communityMember.findMany({
    where: { communityId: ctx.communityId, userId: { in: authorIds } },
    select: { userId: true, currentRank: true },
  });
  const rankByUser = new Map(memberships.map((m) => [m.userId, m.currentRank]));
  return rows.map((m) => {
    const rank = rankByUser.get(m.author.id) ?? 1;
    return {
      id: m.id,
      content: m.content,
      createdAt: m.createdAt,
      author: m.author,
      authorRank: rank,
      authorRankName: resolveRankName(ctx.rankConfig, rank),
    };
  });
}

async function loadCommunityAndMembership(slug: string, userId: string) {
  const community = await prisma.community.findUnique({
    where: { slug },
    select: { id: true, slug: true, status: true, rankConfig: true },
  });
  if (!community || community.status !== "APPROVED") return { error: "not_found" as const };

  const access = await checkCommunityAccess(userId, community.id);
  if (access.banned) return { error: "banned" as const };

  const member = await prisma.communityMember.findUnique({
    where: { communityId_userId: { communityId: community.id, userId } },
    select: { id: true, currentRank: true },
  });
  if (!member) return { error: "not_member" as const };

  return { community, member };
}

/**
 * GET /api/communities/[slug]/chat
 * Histórico do chat (mais recentes; `?cursor` carrega mensagens mais antigas).
 * Retorna em ordem cronológica crescente (antiga → nova).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { slug } = await params;
    const ctx = await loadCommunityAndMembership(slug, session.user.id);
    if ("error" in ctx) {
      const status = ctx.error === "not_found" ? 404 : 403;
      return NextResponse.json({ error: ctx.error }, { status });
    }

    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = Math.min(
      80,
      Math.max(1, parseInt(searchParams.get("limit") ?? "40", 10) || 40),
    );

    // Busca decrescente (mais novas primeiro) e reverte para exibir.
    const rows = await prisma.communityChatMessage.findMany({
      where: { communityId: ctx.community.id, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        content: true,
        createdAt: true,
        author: { select: { id: true, name: true, username: true, image: true } },
      },
    });

    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;
    const serialized = await serializeChat(slice, {
      communityId: ctx.community.id,
      rankConfig: ctx.community.rankConfig,
    });

    return NextResponse.json({
      messages: serialized.reverse(), // crescente
      // cursor aponta para a mensagem mais antiga desta página
      nextCursor: hasMore ? slice[slice.length - 1].id : null,
    });
  } catch (error) {
    console.error("[/api/communities/[slug]/chat GET]", error);
    return NextResponse.json({ error: "Failed to load chat" }, { status: 500 });
  }
}

/**
 * POST /api/communities/[slug]/chat
 * Envia mensagem: persiste e faz broadcast realtime no canal da comunidade.
 * Body: { content: string }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { slug } = await params;
    const ctx = await loadCommunityAndMembership(slug, userId);
    if ("error" in ctx) {
      const status = ctx.error === "not_found" ? 404 : 403;
      const msg =
        ctx.error === "not_member"
          ? "Entre na comunidade antes de conversar"
          : ctx.error === "banned"
            ? "Você não pode enviar mensagens nesta comunidade"
            : "Comunidade não encontrada";
      return NextResponse.json({ error: msg }, { status });
    }

    const body = await request.json();
    const content = String(body.content ?? "").trim();
    if (!content || content.length > MAX_CHAT_LENGTH) {
      return NextResponse.json(
        { error: `Mensagem deve ter entre 1 e ${MAX_CHAT_LENGTH} caracteres` },
        { status: 400 },
      );
    }

    const created = await prisma.communityChatMessage.create({
      data: { communityId: ctx.community.id, authorId: userId, content },
      select: {
        id: true,
        content: true,
        createdAt: true,
        author: { select: { id: true, name: true, username: true, image: true } },
      },
    });

    const rank = ctx.member.currentRank ?? 1;
    const message = {
      id: created.id,
      content: created.content,
      createdAt: created.createdAt,
      author: created.author,
      authorRank: rank,
      authorRankName: resolveRankName(ctx.community.rankConfig, rank),
    };

    // Realtime (fail-safe — já persistido).
    await broadcast(
      communityChannel(ctx.community.id),
      CHAT_EVENTS.newMessage,
      message,
    );

    // Notifica menções @username (in-app, dedupe self).
    try {
      const usernames = extractMentions(content);
      if (usernames.length > 0) {
        const mentioned = await prisma.user.findMany({
          where: { username: { in: usernames }, id: { not: userId } },
          select: { id: true },
        });
        const fromName =
          created.author.name ?? created.author.username ?? "Alguém";
        for (const u of mentioned) {
          await notifyMention({
            userId: u.id,
            fromUserId: userId,
            fromName,
            communitySlug: ctx.community.slug,
            preview: content,
            actionUrl: `/comunidade/${ctx.community.slug}/chat`,
          });
        }
      }
    } catch (e) {
      console.warn("[chat] mention notify failed:", e);
    }

    return NextResponse.json({ ok: true, message });
  } catch (error) {
    console.error("[/api/communities/[slug]/chat POST]", error);
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
  }
}
