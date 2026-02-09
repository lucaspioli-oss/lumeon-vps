import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { estimateFromText } from "@/server/meals/estimateFromText";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { ok: false, error: "estimate_failed", details: "Serviço de IA não configurado" },
        { status: 500 }
      );
    }

    const body = await request.json();
    const { description } = body;

    if (!description || typeof description !== "string" || description.trim().length === 0) {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Descrição é obrigatória" },
        { status: 400 }
      );
    }

    const safeDescription = description.trim().slice(0, 500);

    const { result, usage } = await estimateFromText(safeDescription);

    // Log AI usage (non-blocking)
    import("@/lib/ai-usage").then(({ logAiUsage }) =>
      logAiUsage({
        userId: session.user.id,
        type: "meal_estimate_text",
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
      }).catch(() => {})
    );

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error(
      "[EstimateText] Error:",
      error instanceof Error ? error.message : "unknown"
    );
    return NextResponse.json(
      { ok: false, error: "estimate_failed" },
      { status: 500 }
    );
  }
}
