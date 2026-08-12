import { NextRequest, NextResponse } from "next/server";
import { refreshFxRates } from "@/lib/fx";

export const dynamic = "force-dynamic";

// Popula as taxas de câmbio do dia (USD/EUR -> BRL). Idempotente; rode 1x/dia.
async function handle(request: NextRequest) {
  const auth = request.headers.get("authorization") || "";
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  }
  if (auth !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const basesParam = url.searchParams.get("bases");
  const bases = basesParam
    ? basesParam.split(",").map((b) => b.trim().toUpperCase()).filter(Boolean)
    : ["USD", "EUR"];

  const startedAt = new Date().toISOString();
  try {
    const rates = await refreshFxRates(bases);
    return NextResponse.json({ ok: true, startedAt, finishedAt: new Date().toISOString(), rates });
  } catch (error) {
    console.error("[cron/sync-fx] failed", error);
    return NextResponse.json(
      { ok: false, startedAt, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
