import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Whitelist espelhando `AnalyticsBackendMirror.mirroredEvents` no Flutter
// (`lib/core/analytics/analytics_backend_mirror.dart`). Mudanças aqui
// exigem update do whitelist no app — caso contrário 400 silencia o
// evento sem fallback. Lista pequena e estável por design: paywall + IAP
// + dois quota signals (account_delete_confirmed, ai_meal_quota_exceeded)
// + plan_gate_blocked + onboarding_completed.
const ALLOWED_EVENTS = new Set([
  "paywall_viewed",
  "iap_buy_clicked",
  "iap_purchase_completed",
  "iap_purchase_failed",
  "iap_verification_failed",
  "onboarding_completed",
  "account_delete_confirmed",
  "ai_meal_quota_exceeded",
  "plan_gate_blocked",
]);

const bodySchema = z.object({
  event: z.string().min(1).max(64),
  properties: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id ?? null;

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ ok: false, error: "INVALID_BODY" }, { status: 400 });
  }

  if (!ALLOWED_EVENTS.has(parsed.event)) {
    // Evento fora do whitelist — devolve OK silencioso pra não vazar
    // a lista, mas não persiste. Mirror no app é fire-and-forget;
    // 200/204 simplifica retry budget.
    return NextResponse.json({ ok: true, skipped: true });
  }

  const props = parsed.properties ?? {};
  const sessionId = typeof props.session_id === "string" && props.session_id.length > 0
    ? String(props.session_id).slice(0, 64)
    : "unknown";
  const appVersion = typeof props.app_version === "string"
    ? String(props.app_version).slice(0, 64)
    : null;
  const platform = typeof props.platform === "string"
    ? String(props.platform).slice(0, 32)
    : "ios";
  const locale = typeof props.locale === "string"
    ? String(props.locale).slice(0, 16)
    : null;

  try {
    await prisma.mobileEvent.create({
      data: {
        userId,
        sessionId,
        event: parsed.event,
        appVersion,
        platform,
        locale,
        properties: props as any,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[mobile-analytics] persist failed:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
