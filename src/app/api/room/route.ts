import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userRoom = await prisma.userRoom.findUnique({
      where: { userId: session.user.id },
      include: {
        template: {
          select: {
            id: true,
            name: true,
            description: true,
            rarity: true,
            priceCoins: true,
            previewUrl: true,
            thumbnailUrl: true,
          },
        },
        character: {
          select: {
            id: true,
            name: true,
            slug: true,
            previewUrl: true,
            rarity: true,
          },
        },
      },
    });

    if (!userRoom) {
      return NextResponse.json({ room: null, hasRoom: false, hasCharacter: false });
    }

    // Check render cache for current character+room combo
    let renderUrl: string | null = null;
    let renderStatus: string | null = null;
    let renderCache: { status: string; outputUrl: string | null; updatedAt: Date; stage: string | null; currentFrame: number | null; totalFrames: number | null; estimatedDurationSec: number | null } | null = null;

    if (userRoom.characterId) {
      renderCache = await prisma.roomCharacterRender.findUnique({
        where: {
          templateId_characterId: {
            templateId: userRoom.templateId,
            characterId: userRoom.characterId,
          },
        },
        select: { status: true, outputUrl: true, updatedAt: true, stage: true, currentFrame: true, totalFrames: true, estimatedDurationSec: true },
      });

      if (renderCache) {
        renderStatus = renderCache.status;
        renderUrl = renderCache.outputUrl
          ? `${renderCache.outputUrl}?v=${renderCache.updatedAt.getTime()}`
          : renderCache.outputUrl;
      }
      // If no render cache exists, renderStatus stays null → UI shows "Atualizar cena" button
    }

    return NextResponse.json({
      room: {
        templateId: userRoom.template.id,
        templateName: userRoom.template.name,
        description: userRoom.template.description,
        rarity: userRoom.template.rarity,
        priceCoins: userRoom.template.priceCoins,
        previewUrl: userRoom.template.previewUrl,
        thumbnailUrl: userRoom.template.thumbnailUrl,
        selectedAt: userRoom.selectedAt,
        characterId: userRoom.character?.id ?? null,
        characterName: userRoom.character?.name ?? null,
        characterSlug: userRoom.character?.slug ?? null,
        characterPreviewUrl: userRoom.character?.previewUrl ?? null,
        renderUrl,
        renderStatus,
        renderStage: renderCache?.stage ?? null,
        renderCurrentFrame: renderCache?.currentFrame ?? null,
        renderTotalFrames: renderCache?.totalFrames ?? null,
        renderEstimatedSec: renderCache?.estimatedDurationSec ?? null,
      },
      hasRoom: true,
      hasCharacter: !!userRoom.characterId,
    });
  } catch (error) {
    console.error("Error fetching user room:", error);
    return NextResponse.json({ error: "Failed to fetch room" }, { status: 500 });
  }
}
