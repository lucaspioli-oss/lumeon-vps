import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getCacheEntry, setCacheEntry } from "@/lib/admin-revenue-cache";
import { getMetaDashboard } from "@/lib/meta-intelligence-service";

export const dynamic = "force-dynamic";

const FRESH_TTL = 60 * 1000; // 1 min
const STALE_TTL = 10 * 60 * 1000; // 10 min
const inflight = new Map<string, Promise<unknown>>();

function defaultRange(): { since: string; until: string } {
  const until = new Date();
  const since = new Date(until);
  since.setUTCDate(since.getUTCDate() - 6);
  return { since: since.toISOString().slice(0, 10), until: until.toISOString().slice(0, 10) };
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const def = defaultRange();
  const since = searchParams.get("since") || def.since;
  const until = searchParams.get("until") || def.until;
  const country = searchParams.get("country");
  const locale = searchParams.get("locale");
  const bypass = searchParams.get("nocache") === "1";

  const cacheKey = `meta-intel:${since}:${until}:${country || "-"}:${locale || "-"}`;

  try {
    const now = Date.now();
    const hit = bypass ? null : await getCacheEntry(cacheKey);
    if (hit && now - hit.storedAt < FRESH_TTL) {
      return NextResponse.json(hit.data, { headers: { "x-cache": "HIT" } });
    }
    if (hit && now - hit.storedAt < STALE_TTL) {
      if (!inflight.has(cacheKey)) {
        const p = getMetaDashboard({ since, until, country, locale })
          .then(async (d) => { await setCacheEntry(cacheKey, d); return d; })
          .catch((e) => console.error("[meta-intel] refresh falhou:", e))
          .finally(() => inflight.delete(cacheKey));
        inflight.set(cacheKey, p);
      }
      return NextResponse.json(hit.data, { headers: { "x-cache": "STALE" } });
    }

    let p = inflight.get(cacheKey) as Promise<unknown> | undefined;
    if (!p) {
      p = getMetaDashboard({ since, until, country, locale })
        .then(async (d) => { await setCacheEntry(cacheKey, d); return d; })
        .finally(() => inflight.delete(cacheKey));
      inflight.set(cacheKey, p);
    }
    const data = await p;
    return NextResponse.json(data, { headers: { "x-cache": "MISS" } });
  } catch (error) {
    console.error("[admin/meta-intelligence] failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
