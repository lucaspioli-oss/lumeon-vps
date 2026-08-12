import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { estimateFromPhoto } from "@/server/meals/estimateFromPhoto";
import type { PlateSize } from "@/types/meal-estimate";
import { requireActivePlan } from "@/lib/require-plan";

const VALID_PLATE_SIZES: PlateSize[] = ["small", "medium", "large"];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB in base64 chars (rough)

export async function POST(request: NextRequest) {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { ok: false, error: "estimate_failed", details: "Serviço de IA não configurado" },
        { status: 500 }
      );
    }

    const body = await request.json();
    const { imageBase64, description, plateSize } = body;

    // Validate input
    if (!imageBase64 || typeof imageBase64 !== "string") {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Imagem é obrigatória" },
        { status: 400 }
      );
    }

    if (imageBase64.length > MAX_IMAGE_SIZE) {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Imagem muito grande (máx 10MB)" },
        { status: 400 }
      );
    }

    const validPlateSize: PlateSize = VALID_PLATE_SIZES.includes(plateSize as PlateSize)
      ? (plateSize as PlateSize)
      : "medium";

    const safeDescription =
      description && typeof description === "string"
        ? description.slice(0, 500)
        : undefined;

    const { result, usage } = await estimateFromPhoto({
      imageBase64,
      description: safeDescription,
      plateSize: validPlateSize,
    });

    // Log AI usage (non-blocking)
    import("@/lib/ai-usage").then(({ logAiUsage }) =>
      logAiUsage({
        userId: session.user.id,
        type: "meal_estimate_photo",
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
      }).catch(() => {})
    );

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error(
      "[EstimatePhoto] Error:",
      error instanceof Error ? error.message : "unknown"
    );
    return NextResponse.json(
      { ok: false, error: "estimate_failed" },
      { status: 500 }
    );
  }
}
