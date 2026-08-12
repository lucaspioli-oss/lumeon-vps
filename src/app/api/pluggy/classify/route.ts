import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { classifyTransactions } from "@/lib/ai-classify";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST() {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { classified, usage } = await classifyTransactions(session.user.id);

    // Log AI usage if tokens were used
    if (usage.inputTokens > 0) {
      const { logAiUsage } = await import("@/lib/ai-usage");
      await logAiUsage({
        userId: session.user.id,
        type: "transaction_classify",
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        metadata: { classifiedCount: classified },
      });
    }

    return NextResponse.json({ classified });
  } catch (error) {
    console.error("[classify] Error:", error);
    return NextResponse.json({ error: "Classification failed" }, { status: 500 });
  }
}
