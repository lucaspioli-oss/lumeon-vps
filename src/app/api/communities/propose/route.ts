import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import {
  isUserGloballyBanned,
  moduleIdToCommunityModule,
  slugify,
} from "@/lib/community";
import type { CommunityModule } from "@prisma/client";
import { requireActivePlan } from "@/lib/require-plan";

const MAX_PER_USER_PENDING = 3;

/**
 * POST /api/communities/propose
 * Cria uma subcomunidade proposta pelo usuário. Status=PENDING (admin aprova).
 *
 * Body:
 *   - name: string (obrigatório, 3-60 chars)
 *   - description: string (obrigatório, 20-500 chars)
 *   - moduleId: ModuleId do app (habitos, financeiro, etc.) — usado pra
 *               associar a uma comunidade oficial pai
 *   - iconEmoji: string (opcional, 1 emoji)
 */
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    if (await isUserGloballyBanned(userId)) {
      return NextResponse.json(
        { error: "Você foi banido das comunidades" },
        { status: 403 },
      );
    }

    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();
    const moduleId = String(body.moduleId ?? "").trim();
    const iconEmoji = body.iconEmoji ? String(body.iconEmoji).trim() : null;

    if (name.length < 3 || name.length > 60) {
      return NextResponse.json(
        { error: "Nome deve ter entre 3 e 60 caracteres" },
        { status: 400 },
      );
    }
    if (description.length < 20 || description.length > 500) {
      return NextResponse.json(
        { error: "Descrição deve ter entre 20 e 500 caracteres" },
        { status: 400 },
      );
    }

    // Limita propostas pendentes por usuário (anti-spam)
    const pendingCount = await prisma.community.count({
      where: { createdById: userId, status: "PENDING" },
    });
    if (pendingCount >= MAX_PER_USER_PENDING) {
      return NextResponse.json(
        {
          error: `Você já tem ${pendingCount} propostas pendentes. Aguarde aprovação.`,
        },
        { status: 429 },
      );
    }

    const moduleType: CommunityModule = moduleIdToCommunityModule(moduleId);

    // Encontra parent comunidade oficial (mesmo moduleType, type=OFFICIAL)
    let parentId: string | null = null;
    if (moduleType !== "CUSTOM") {
      const parent = await prisma.community.findFirst({
        where: { type: "OFFICIAL", moduleType },
        select: { id: true },
        orderBy: { createdAt: "asc" },
      });
      parentId = parent?.id ?? null;
    }

    // Gera slug único
    let slug = slugify(name);
    if (!slug) slug = `comunidade-${Date.now()}`;
    let suffix = 0;
    while (
      await prisma.community.findUnique({ where: { slug }, select: { id: true } })
    ) {
      suffix++;
      slug = `${slugify(name) || "comunidade"}-${suffix}`;
      if (suffix > 50) {
        return NextResponse.json(
          { error: "Não foi possível gerar slug único" },
          { status: 409 },
        );
      }
    }

    // rankConfig padrão pra subcomunidades (admin pode customizar depois)
    const rankConfig = [
      { level: 1, name: "Iniciante", color: "#94a3b8", glow: "subtle" },
      { level: 2, name: "Praticante", color: "#cbd5e1", glow: "soft" },
      { level: 3, name: "Engajado", color: "#8B5CF6", glow: "medium" },
      { level: 4, name: "Veterano", color: "#8B5CF6", glow: "strong" },
      { level: 5, name: "Lendário", color: "#FBBF24", glow: "intense", animated: true },
    ];

    const community = await prisma.community.create({
      data: {
        slug,
        name,
        description,
        iconEmoji,
        moduleType,
        type: "USER_CREATED",
        status: "PENDING",
        parentId,
        createdById: userId,
        rankConfig: rankConfig as unknown as object,
      },
      select: { id: true, slug: true, status: true },
    });

    return NextResponse.json({
      ok: true,
      community,
      message:
        "Sua proposta foi enviada! Você será notificado quando o admin aprovar.",
    });
  } catch (error) {
    console.error("[/api/communities/propose POST]", error);
    return NextResponse.json(
      { error: "Failed to create proposal" },
      { status: 500 },
    );
  }
}
