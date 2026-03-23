import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const templateId = searchParams.get("templateId");
    const characterId = searchParams.get("characterId");

    if (!templateId || !characterId) {
      return NextResponse.json({ error: "templateId e characterId obrigatórios" }, { status: 400 });
    }

    const renderCache = await prisma.roomCharacterRender.findUnique({
      where: {
        templateId_characterId: { templateId, characterId },
      },
      select: {
        status: true,
        outputUrl: true,
        errorMessage: true,
        stage: true,
        currentFrame: true,
        totalFrames: true,
        estimatedDurationSec: true,
        updatedAt: true,
      },
    });

    if (!renderCache) {
      return NextResponse.json({ status: null, outputUrl: null, errorMessage: null });
    }

    // Add cache-busting to outputUrl so browser doesn't serve old cached video
    const outputUrl = renderCache.outputUrl
      ? `${renderCache.outputUrl}?v=${renderCache.updatedAt.getTime()}`
      : renderCache.outputUrl;

    return NextResponse.json({
      status: renderCache.status,
      outputUrl,
      errorMessage: renderCache.errorMessage,
      stage: renderCache.stage,
      currentFrame: renderCache.currentFrame,
      totalFrames: renderCache.totalFrames,
      estimatedDurationSec: renderCache.estimatedDurationSec,
    });
  } catch (error) {
    console.error("Error checking render status:", error);
    return NextResponse.json({ error: "Failed to check render status" }, { status: 500 });
  }
}
