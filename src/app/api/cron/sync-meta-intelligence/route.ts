import { NextRequest, NextResponse } from "next/server";
import { syncMetaIntelligence } from "@/lib/meta-intelligence";
import { runAdAlerts } from "@/lib/ad-alerts-engine";
import { invalidateCacheEntries } from "@/lib/admin-revenue-cache";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Sync de inteligência de ads a cada 4h. Re-puxa 7d sempre (cobre o
// retrocálculo 24-72h de conversão da Meta). Encadeia os alertas em try/catch
// que nunca derruba o sync.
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
  // Default 7 (cron a cada 4h). Teto elevado a 200 para permitir backfill manual
  // (ex.: ?days=120 cobre desde o cutoff da conta 5 em 13/03). O orquestrador
  // aplica o cutoff de cada conta, então não puxa lixo pré-Lumeon.
  const daysBack = Math.min(Math.max(Number(url.searchParams.get("days") || 7), 1), 200);

  const startedAt = new Date().toISOString();
  try {
    const sync = await syncMetaIntelligence(daysBack);

    let alerts: { created: number; updated: number; resolved: number } | null = null;
    try {
      alerts = await runAdAlerts();
    } catch (e) {
      console.error("[cron/sync-meta-intelligence] alerts falhou (sync ok):", e);
    }

    await invalidateCacheEntries("meta-intel:*");

    return NextResponse.json({ ok: true, startedAt, finishedAt: new Date().toISOString(), sync, alerts });
  } catch (error) {
    console.error("[cron/sync-meta-intelligence] failed", error);
    return NextResponse.json(
      { ok: false, startedAt, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
