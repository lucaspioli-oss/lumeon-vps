import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getCacheEntry, setCacheEntry } from "@/lib/admin-revenue-cache";
import { computeSegmentBreakdown, type SegmentBreakdown } from "@/lib/admin-revenue-segments";

export const dynamic = "force-dynamic";

// Segmentos por idioma (pt/en/es) + filtro por conta. Endpoint separado do
// /api/admin/revenue (Geral) — este é 100% aditivo e não afeta os números atuais.
const FRESH_TTL = 60 * 1000; // 1 min
const STALE_TTL = 24 * 60 * 60 * 1000; // 24 h

const inflight = new Map<string, Promise<SegmentBreakdown>>();

function cacheKey(searchParams: URLSearchParams): string {
  const parts = [...searchParams.entries()]
    .filter(([k]) => k !== "nocache")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return `segments:${parts || "default"}`;
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const bypass = searchParams.get("nocache") === "1";
  const key = cacheKey(searchParams);
  const now = Date.now();

  const hit = bypass ? null : await getCacheEntry(key);
  if (hit) {
    const age = now - hit.storedAt;
    if (age < FRESH_TTL) {
      return NextResponse.json(hit.data, { headers: { "x-cache": "HIT" } });
    }
    if (age < STALE_TTL) {
      // stale-while-revalidate
      if (!inflight.has(key)) {
        const p = computeSegmentBreakdown(searchParams)
          .then(async (data) => { await setCacheEntry(key, data); return data; })
          .catch((e) => { console.error(`[revenue/segments] refresh falhou ${key}:`, e); throw e; })
          .finally(() => { inflight.delete(key); });
        inflight.set(key, p);
      }
      return NextResponse.json(hit.data, { headers: { "x-cache": "STALE" } });
    }
  }

  let p = inflight.get(key);
  if (!p) {
    p = computeSegmentBreakdown(searchParams)
      .then(async (data) => { await setCacheEntry(key, data); return data; })
      .finally(() => { inflight.delete(key); });
    inflight.set(key, p);
  }
  const data = await p;
  return NextResponse.json(data, { headers: { "x-cache": "MISS" } });
}
