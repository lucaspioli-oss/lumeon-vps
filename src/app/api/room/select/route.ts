import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { triggerCharacterRender } from "@/lib/render-pipeline";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { templateId, characterId } = await request.json();
    if (!templateId && !characterId) {
      return NextResponse.json({ error: "templateId ou characterId obrigatório" }, { status: 400 });
    }

    const updateData: { templateId?: string; characterId?: string; selectedAt: Date } = {
      selectedAt: new Date(),
    };

    // Verify room ownership if changing room
    if (templateId) {
      const purchase = await prisma.userRoomPurchase.findUnique({
        where: {
          userId_templateId: { userId: session.user.id, templateId },
        },
      });
      if (!purchase) {
        return NextResponse.json({ error: "Você não possui este quarto" }, { status: 400 });
      }
      updateData.templateId = templateId;
    }

    // Verify character ownership if changing character
    if (characterId) {
      const charPurchase = await prisma.userCharacterPurchase.findUnique({
        where: {
          userId_characterId: { userId: session.user.id, characterId },
        },
      });
      if (!charPurchase) {
        return NextResponse.json({ error: "Você não possui este personagem" }, { status: 400 });
      }
      updateData.characterId = characterId;
    }

    // For create: if no templateId provided, use user's first owned room
    let createTemplateId = templateId;
    if (!createTemplateId) {
      const firstOwned = await prisma.userRoomPurchase.findFirst({
        where: { userId: session.user.id },
        select: { templateId: true },
        orderBy: { purchasedAt: "asc" },
      });
      createTemplateId = firstOwned?.templateId;
    }

    if (!createTemplateId && !templateId) {
      // No room owned and no templateId — can't create UserRoom without a room
      return NextResponse.json({ error: "Selecione um quarto primeiro" }, { status: 400 });
    }

    // Upsert active room
    const userRoom = await prisma.userRoom.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        templateId: createTemplateId!,
        characterId: characterId || undefined,
      },
      update: updateData,
      include: {
        template: {
          select: { id: true, name: true, rarity: true, previewUrl: true, thumbnailUrl: true },
        },
        character: {
          select: { id: true, name: true, slug: true, previewUrl: true },
        },
      },
    });

    // Check render cache for the current combo — auto-trigger if new
    let renderUrl: string | null = null;
    let renderStatus: string | null = null;

    if (userRoom.characterId && userRoom.templateId) {
      const renderCache = await prisma.roomCharacterRender.findUnique({
        where: {
          templateId_characterId: {
            templateId: userRoom.templateId,
            characterId: userRoom.characterId,
          },
        },
        select: { status: true, outputUrl: true },
      });

      if (renderCache) {
        renderStatus = renderCache.status;
        renderUrl = renderCache.outputUrl;
      } else {
        // No render exists for this combo — auto-trigger render
        const [template, character] = await Promise.all([
          prisma.roomTemplate.findUnique({ where: { id: userRoom.templateId } }),
          prisma.characterTemplate.findUnique({ where: { id: userRoom.characterId } }),
        ]);

        if (template?.blendFile && character?.blendFile) {
          const TARGET_FPS = 12;
          const SECS_PER_FRAME = 6;
          const remapFrames = TARGET_FPS < character.fps
            ? Math.ceil(character.frames * TARGET_FPS / character.fps)
            : character.frames;

          const newCache = await prisma.roomCharacterRender.create({
            data: {
              templateId: userRoom.templateId,
              characterId: userRoom.characterId,
              status: "pending",
              totalFrames: remapFrames,
              estimatedDurationSec: remapFrames * SECS_PER_FRAME,
              currentFrame: 0,
            },
          });

          await prisma.renderJob.create({
            data: {
              userId: session.user.id,
              status: "pending",
              templateFile: template.blendFile || template.slug || template.name,
              assets: { character: character.slug, blendFile: character.blendFile },
              frames: character.frames,
            },
          });

          triggerCharacterRender(userRoom.templateId, userRoom.characterId, newCache.id).catch((err) => {
            console.error("[Select API] Background render error:", err);
          });

          renderStatus = "pending";
          console.log(`[Select] Auto-triggered render for ${character.slug} + ${template.slug || template.name}`);
        }
      }
    }

    return NextResponse.json({
      room: {
        templateId: userRoom.template.id,
        templateName: userRoom.template.name,
        rarity: userRoom.template.rarity,
        previewUrl: userRoom.template.previewUrl,
        thumbnailUrl: userRoom.template.thumbnailUrl,
        characterId: userRoom.character?.id ?? null,
        characterName: userRoom.character?.name ?? null,
        renderUrl,
        renderStatus,
      },
    });
  } catch (error) {
    console.error("Error selecting room:", error);
    return NextResponse.json({ error: "Failed to select room" }, { status: 500 });
  }
}
