import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { estimateFromLabel } from "@/server/meals/estimateFromLabel";
import { requireActivePlan } from "@/lib/require-plan";

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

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
    const { imageBase64 } = body;

    if (!imageBase64 || typeof imageBase64 !== "string") {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Imagem é obrigatória" },
        { status: 400 }
      );
    }

    if (imageBase64.length > MAX_IMAGE_SIZE) {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Imagem muito grande (max 10MB)" },
        { status: 400 }
      );
    }

    const { result, usage } = await estimateFromLabel(imageBase64);

    // Log AI usage (non-blocking)
    import("@/lib/ai-usage").then(({ logAiUsage }) =>
      logAiUsage({
        userId: session.user!.id!,
        type: "meal_estimate_label",
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
      }).catch(() => {})
    );

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao ler tabela nutricional";
    console.error("[EstimateLabel] Error:", message);
    return NextResponse.json(
      { ok: false, error: "estimate_failed", details: message },
      { status: 500 }
    );
  }
}
