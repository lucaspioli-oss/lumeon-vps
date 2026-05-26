/**
 * Nutrition lookup via OpenFoodFacts API.
 * Used by AI tool calling so the model can resolve real per-100g macros
 * for commercial products (e.g. "Bis Lacta") instead of guessing.
 */

const OFF_SEARCH_BASE = "https://world.openfoodfacts.org/cgi/search.pl";

interface OFFNutriments {
  "energy-kcal_100g"?: number;
  proteins_100g?: number;
  carbohydrates_100g?: number;
  fat_100g?: number;
}

interface OFFProductHit {
  product_name?: string;
  product_name_pt?: string;
  product_name_pt_br?: string;
  brands?: string;
  countries_tags?: string[];
  nutriments?: OFFNutriments;
  code?: string;
}

interface OFFSearchResponse {
  products?: OFFProductHit[];
  count?: number;
}

export interface NutritionLookupResult {
  found: boolean;
  source?: "openfoodfacts";
  matchedName?: string;
  brand?: string;
  per100g?: {
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  barcode?: string;
  reason?: string;
}

function hasUsableMacros(n?: OFFNutriments): boolean {
  if (!n) return false;
  const kcal = n["energy-kcal_100g"];
  return typeof kcal === "number" && kcal > 0;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

function productDisplayName(p: OFFProductHit): string {
  return p.product_name_pt_br || p.product_name_pt || p.product_name || "";
}

function pickBestHit(
  hits: OFFProductHit[],
  query: string,
  brandHint?: string
): OFFProductHit | null {
  const usable = hits.filter((p) => hasUsableMacros(p.nutriments));
  if (usable.length === 0) return null;

  const qNorm = normalize(query);
  const qTokens = qNorm.split(/\s+/).filter((t) => t.length >= 2);
  const brandNorm = brandHint ? normalize(brandHint) : "";

  const score = (p: OFFProductHit): number => {
    let s = 0;
    const name = normalize(productDisplayName(p));
    const brand = normalize(p.brands ?? "");
    const countries = p.countries_tags ?? [];

    // Strong preference for Brazil-tagged products
    if (countries.includes("en:brazil")) s += 30;
    if (p.product_name_pt_br) s += 8;
    else if (p.product_name_pt) s += 4;

    // Brand match (when hint provided)
    if (brandNorm && brand.includes(brandNorm)) s += 25;

    // Name match — query string should appear in product name OR brand
    if (name.includes(qNorm)) s += 20;
    else if (brand.includes(qNorm)) s += 15;
    else {
      // Partial token coverage
      const hits = qTokens.filter((t) => name.includes(t) || brand.includes(t)).length;
      s += hits * 4;
    }

    // Penalise zero-macro shells (rare but happens with some entries)
    const kcal = p.nutriments?.["energy-kcal_100g"] ?? 0;
    if (kcal < 1) s -= 5;

    return s;
  };

  const ranked = [...usable]
    .map((p) => ({ p, score: score(p) }))
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  if (!best || best.score < 10) return null;
  return best.p;
}

export async function lookupNutrition(
  query: string,
  brand?: string
): Promise<NutritionLookupResult> {
  const trimmed = query.trim();
  if (!trimmed) return { found: false, reason: "empty_query" };

  const fields =
    "product_name,product_name_pt,product_name_pt_br,brands,countries_tags,nutriments,code";

  const buildUrl = (opts: { brazilOnly: boolean }) => {
    const url = new URL(OFF_SEARCH_BASE);
    url.searchParams.set("search_terms", brand ? `${trimmed} ${brand}` : trimmed);
    url.searchParams.set("search_simple", "1");
    url.searchParams.set("action", "process");
    url.searchParams.set("json", "1");
    url.searchParams.set("page_size", "20");
    url.searchParams.set("fields", fields);
    if (opts.brazilOnly) {
      url.searchParams.set("tagtype_0", "countries");
      url.searchParams.set("tag_contains_0", "contains");
      url.searchParams.set("tag_0", "brazil");
    }
    return url.toString();
  };

  const fetchHits = async (brazilOnly: boolean): Promise<OFFProductHit[] | { error: string }> => {
    // OpenFoodFacts frequently returns 503/429 under load — retry with backoff.
    const maxAttempts = 3;
    let lastErr = "fetch_failed";
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const res = await fetch(buildUrl({ brazilOnly }), {
          signal: AbortSignal.timeout(8000),
          headers: { "User-Agent": "Lumeon/1.0 (nutrition-lookup)" },
        });
        if (res.ok) {
          const data = (await res.json()) as OFFSearchResponse;
          return data.products ?? [];
        }
        lastErr = `http_${res.status}`;
        if (res.status !== 503 && res.status !== 429 && res.status !== 502) break;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : "fetch_failed";
      }
      if (i < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 300 * (i + 1)));
      }
    }
    return { error: lastErr };
  };

  try {
    // 1. Try Brazil-tagged products first
    let hitsOrErr = await fetchHits(true);
    let hits: OFFProductHit[] = Array.isArray(hitsOrErr) ? hitsOrErr : [];

    let best = pickBestHit(hits, trimmed, brand);

    // 2. Fallback to global search if nothing decent in BR
    if (!best) {
      hitsOrErr = await fetchHits(false);
      if (!Array.isArray(hitsOrErr)) {
        return { found: false, reason: hitsOrErr.error };
      }
      hits = hitsOrErr;
      best = pickBestHit(hits, trimmed, brand);
    }

    if (hits.length === 0) return { found: false, reason: "no_results" };
    if (!best || !best.nutriments) return { found: false, reason: "no_macros" };

    const n = best.nutriments;
    const name =
      best.product_name_pt_br ||
      best.product_name_pt ||
      best.product_name ||
      trimmed;
    const bestBrand = best.brands?.split(",")[0]?.trim();

    return {
      found: true,
      source: "openfoodfacts",
      matchedName: name,
      brand: bestBrand,
      barcode: best.code,
      per100g: {
        caloriesKcal: Math.round(n["energy-kcal_100g"] ?? 0),
        proteinG: Number((n.proteins_100g ?? 0).toFixed(1)),
        carbsG: Number((n.carbohydrates_100g ?? 0).toFixed(1)),
        fatG: Number((n.fat_100g ?? 0).toFixed(1)),
      },
    };
  } catch (error) {
    return {
      found: false,
      reason: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}
