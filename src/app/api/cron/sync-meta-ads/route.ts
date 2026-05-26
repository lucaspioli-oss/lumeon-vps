import { NextRequest, NextResponse } from "next/server";
import { syncMetaAdsSpend } from "@/lib/meta-ads";

export const dynamic = "force-dynamic";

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
  const daysBack = Math.min(Math.max(Number(url.searchParams.get("days") || 7), 1), 90);

  const startedAt = new Date().toISOString();
  try {
    const result = await syncMetaAdsSpend(daysBack);
    return NextResponse.json({
      ok: true,
      startedAt,
      finishedAt: new Date().toISOString(),
      ...result,
    });
  } catch (error) {
    console.error("[cron/sync-meta-ads] failed", error);
    return NextResponse.json(
      {
        ok: false,
        startedAt,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
