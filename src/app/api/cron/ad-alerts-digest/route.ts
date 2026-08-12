import { NextRequest, NextResponse } from "next/server";
import { buildDigestText } from "@/lib/ad-alerts-engine";
import { sendAdminAlert } from "@/lib/alerts";

export const dynamic = "force-dynamic";

// Resumo diário de ads no WhatsApp do dono (rode 1x pela manhã, ex.: 08:30 BRT).
async function handle(request: NextRequest) {
  const auth = request.headers.get("authorization") || "";
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  }
  if (auth !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const text = await buildDigestText();
    if (!text) {
      return NextResponse.json({ ok: true, sent: false, reason: "nada a reportar" });
    }
    // type único por dia evita reenvio dentro do cooldown.
    const day = new Date().toISOString().slice(0, 10);
    const sent = await sendAdminAlert(`ads_digest:${day}`, "info", text);
    return NextResponse.json({ ok: true, sent });
  } catch (error) {
    console.error("[cron/ad-alerts-digest] failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
