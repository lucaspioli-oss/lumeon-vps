import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getCacheEntry, setCacheEntry } from "@/lib/admin-revenue-cache";
import { computeGlobal, computePeriod, mergeRevenue, type GlobalRevenue, type PeriodRevenue } from "@/lib/admin-revenue";

export const dynamic = "force-dynamic";

// Cache em duas camadas — chaves separadas com TTLs distintos.
// "global" agrega tudo all-time (mrr, cac history, churn, trial funnel) e quase
// não muda → TTL maior.
// "period:..." é específico do intervalo selecionado → TTL menor para refletir
// novos custos/ad spends rapidamente.
const GLOBAL_KEY = "global";
const FRESH_TTL_GLOBAL = 10 * 60 * 1000;     // 10 min
const STALE_TTL_GLOBAL = 24 * 60 * 60 * 1000; // 24 h
const FRESH_TTL_PERIOD = 60 * 1000;          // 1 min — período revalida rápido após mutações
const STALE_TTL_PERIOD = 24 * 60 * 60 * 1000;

const inflightRefreshes = new Map<string, Promise<unknown>>();

interface CachedGet<T> {
  data: T;
  cacheStatus: "HIT" | "STALE" | "MISS";
}

async function getCachedOrCompute<T>(
  cacheKey: string,
  freshTtl: number,
  staleTtl: number,
  compute: () => Promise<T>,
  bypassCache: boolean,
): Promise<CachedGet<T>> {
  const now = Date.now();
  const hit = bypassCache ? null : await getCacheEntry(cacheKey);

  if (hit) {
    const age = now - hit.storedAt;
    if (age < freshTtl) {
      return { data: hit.data as T, cacheStatus: "HIT" };
    }
    if (age < staleTtl) {
      // Stale-while-revalidate: serve cached + refresh em background
      if (!inflightRefreshes.has(cacheKey)) {
        const refreshPromise = compute()
          .then(async data => { await setCacheEntry(cacheKey, data); return data; })
          .catch(e => { console.error(`[revenue] Background refresh failed for ${cacheKey}:`, e); })
          .finally(() => { inflightRefreshes.delete(cacheKey); });
        inflightRefreshes.set(cacheKey, refreshPromise);
      }
      return { data: hit.data as T, cacheStatus: "STALE" };
    }
  }

  // Miss: coalesce em inflight para evitar duplo cálculo simultâneo
  let inflight = inflightRefreshes.get(cacheKey) as Promise<T> | undefined;
  if (!inflight) {
    inflight = compute()
      .then(async data => { await setCacheEntry(cacheKey, data); return data; })
      .finally(() => { inflightRefreshes.delete(cacheKey); }) as Promise<T>;
    inflightRefreshes.set(cacheKey, inflight);
  }
  const data = await inflight;
  return { data, cacheStatus: "MISS" };
}

function buildPeriodCacheKey(searchParams: URLSearchParams): string {
  const ignored = new Set(["nocache", "scope"]);
  const parts = [...searchParams.entries()]
    .filter(([k]) => !ignored.has(k))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return `period:${parts || "default"}`;
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const bypassCache = searchParams.get("nocache") === "1";
  const scope = searchParams.get("scope"); // "global" | "period" | null (full)

  // Endpoint suporta busca parcial via ?scope=global ou ?scope=period.
  // O frontend tira proveito disso para revalidar otimisticamente apenas a parte
  // que mudou (ex.: ao adicionar custo, só period precisa refrescar).
  if (scope === "global") {
    const globalRes = await getCachedOrCompute<GlobalRevenue>(
      GLOBAL_KEY, FRESH_TTL_GLOBAL, STALE_TTL_GLOBAL,
      () => computeGlobal(), bypassCache,
    );
    // Strip _raw — apenas para o cliente
    const { _raw: _stripped, ...publicGlobal } = globalRes.data;
    void _stripped;
    return NextResponse.json(publicGlobal, { headers: { "x-cache": globalRes.cacheStatus } });
  }

  if (scope === "period") {
    // Para period, precisamos de _raw do global → busca global com cache
    const globalRes = await getCachedOrCompute<GlobalRevenue>(
      GLOBAL_KEY, FRESH_TTL_GLOBAL, STALE_TTL_GLOBAL,
      () => computeGlobal(), bypassCache,
    );
    const periodKey = buildPeriodCacheKey(searchParams);
    const periodRes = await getCachedOrCompute<PeriodRevenue>(
      periodKey, FRESH_TTL_PERIOD, STALE_TTL_PERIOD,
      () => computePeriod(searchParams, globalRes.data._raw, {
        arpu: globalRes.data.arpu,
        otherCostsMonthly: globalRes.data.otherCostsMonthly,
        taxRate: globalRes.data.taxRate,
      }),
      bypassCache,
    );
    return NextResponse.json(periodRes.data, {
      headers: { "x-cache": `g=${globalRes.cacheStatus};p=${periodRes.cacheStatus}` },
    });
  }

  // Full response (default): merge global + period
  const periodKey = buildPeriodCacheKey(searchParams);
  const globalRes = await getCachedOrCompute<GlobalRevenue>(
    GLOBAL_KEY, FRESH_TTL_GLOBAL, STALE_TTL_GLOBAL,
    () => computeGlobal(), bypassCache,
  );
  const periodRes = await getCachedOrCompute<PeriodRevenue>(
    periodKey, FRESH_TTL_PERIOD, STALE_TTL_PERIOD,
    () => computePeriod(searchParams, globalRes.data._raw, {
      arpu: globalRes.data.arpu,
      otherCostsMonthly: globalRes.data.otherCostsMonthly,
      taxRate: globalRes.data.taxRate,
    }),
    bypassCache,
  );
  const merged = mergeRevenue(globalRes.data, periodRes.data);
  return NextResponse.json(merged, {
    headers: { "x-cache": `g=${globalRes.cacheStatus};p=${periodRes.cacheStatus}` },
  });
}
