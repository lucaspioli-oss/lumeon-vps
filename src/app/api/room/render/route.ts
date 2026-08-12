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
    if (!templateId || !characterId) {
      return NextResponse.json({ error: "templateId e characterId obrigatórios" }, { status: 400 });
    }

    // Verify both exist
    const [template, character] = await Promise.all([
      prisma.roomTemplate.findUnique({ where: { id: templateId } }),
      prisma.characterTemplate.findUnique({ where: { id: characterId } }),
    ]);

    if (!template || !character) {
      return NextResponse.json({ error: "Template ou personagem não encontrado" }, { status: 404 });
    }

    // Check if render cache already exists
    const existing = await prisma.roomCharacterRender.findUnique({
      where: {
        templateId_characterId: { templateId, characterId },
      },
    });

    if (existing?.status === "completed" && existing.outputUrl) {
      return NextResponse.json({
        renderId: existing.id,
        status: "completed",
        outputUrl: existing.outputUrl,
      });
    }

    if (existing?.status === "rendering") {
      return NextResponse.json({
        renderId: existing.id,
        status: "rendering",
      });
    }

    // Calculate render estimates
    const TARGET_FPS = 12;
    const SECS_PER_FRAME = 6;
    const remapFrames = TARGET_FPS < character.fps
      ? Math.ceil(character.frames * TARGET_FPS / character.fps)
      : character.frames;
    const estimatedDurationSec = remapFrames * SECS_PER_FRAME;

    // Create or update render cache entry
    const renderCache = await prisma.roomCharacterRender.upsert({
      where: {
        templateId_characterId: { templateId, characterId },
      },
      create: {
        templateId,
        characterId,
        status: "pending",
        totalFrames: remapFrames,
        estimatedDurationSec,
        currentFrame: 0,
      },
      update: {
        status: "pending",
        errorMessage: null,
        totalFrames: remapFrames,
        estimatedDurationSec,
        currentFrame: 0,
      },
    });

    // Create a RenderJob for cost tracking
    await prisma.renderJob.create({
      data: {
        userId: session.user.id,
        status: "pending",
        templateFile: template.blendFile || template.slug || template.name,
        assets: { character: character.slug, blendFile: character.blendFile },
        frames: character.frames,
      },
    });

    // Fire-and-forget: trigger render asynchronously
    triggerCharacterRender(templateId, characterId, renderCache.id).catch((err) => {
      console.error("[Render API] Background render error:", err);
    });

    return NextResponse.json({
      renderId: renderCache.id,
      status: "pending",
    });
  } catch (error) {
    console.error("Error triggering render:", error);
    return NextResponse.json({ error: "Failed to trigger render" }, { status: 500 });
  }
}
