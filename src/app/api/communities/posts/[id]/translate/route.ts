import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { openai } from "@/lib/openai";
import { checkCommunityAccess } from "@/lib/community";
import { pickLocale, LOCALE_NAME } from "@/lib/locale";
import { requireActivePlan } from "@/lib/require-plan";

export const dynamic = "force-dynamic";

/**
 * POST /api/communities/posts/[id]/translate
 *
 * Traduz o conteúdo de um post para o locale do header Accept-Language (en|es),
 * com cache em PostTranslation. pt retorna o original (sem tradução).
 *
 * Fluxo:
 *   1. Guard de visibilidade (mesmo do GET de posts: comunidade APPROVED +
 *      usuário não banido).
 *   2. pt → early-return do conteúdo original.
 *   3. Cache hit → devolve { content, cached: true }.
 *   4. Senão traduz via LLM (preserva @menções, #hashtags, emojis, URLs e
 *      quebras de linha), cacheia e devolve { content, cached: false }.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id: postId } = await params;
    const loc = pickLocale(request.headers.get("accept-language"));

    // Guard de visibilidade — mesmo critério da leitura de posts
    const post = await prisma.communityPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        content: true,
        deletedAt: true,
        community: { select: { id: true, status: true } },
      },
    });
    if (!post || post.deletedAt || post.community.status !== "APPROVED") {
      return NextResponse.json({ error: "Post não encontrado" }, { status: 404 });
    }

    const access = await checkCommunityAccess(userId, post.community.id);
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

    // pt é o idioma canônico do post — nada a traduzir
    if (loc === "pt") {
      return NextResponse.json({ content: post.content, cached: true, locale: "pt" });
    }

    // Cache hit?
    const existing = await prisma.postTranslation.findUnique({
      where: { postId_locale: { postId, locale: loc } },
      select: { content: true },
    });
    if (existing) {
      return NextResponse.json({ content: existing.content, cached: true, locale: loc });
    }

    // Traduz via LLM
    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-nano",
      messages: [
        {
          role: "system",
          content: `You are a translation engine for a casual social-media app. Translate the user's post into ${LOCALE_NAME[loc]}. Preserve EXACTLY (do not translate or alter): @mentions, #hashtags, emojis, URLs, and all line breaks. Keep the original tone (casual, informal). Output ONLY the translated text — no quotes, no explanations, no extra notes.`,
        },
        { role: "user", content: post.content },
      ],
      temperature: 0.3,
      max_tokens: 2000,
    });

    const translated = completion.choices[0]?.message?.content?.trim();
    if (!translated) {
      return NextResponse.json({ error: "Falha ao traduzir" }, { status: 502 });
    }

    // Cacheia (upsert evita corrida em chamadas simultâneas)
    await prisma.postTranslation
      .upsert({
        where: { postId_locale: { postId, locale: loc } },
        create: { postId, locale: loc, content: translated },
        update: { content: translated },
      })
      .catch(() => {});

    return NextResponse.json({ content: translated, cached: false, locale: loc });
  } catch (error) {
    console.error("[/api/communities/posts/[id]/translate POST]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
