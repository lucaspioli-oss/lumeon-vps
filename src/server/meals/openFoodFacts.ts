// Cliente compartilhado do OpenFoodFacts (OFF). Duas saídas distintas:
//  - fetchOffProductByBarcode: núcleo POR PORÇÃO quando disponível, usado pelo
//    scanner (estimate-barcode) que EXIBE "por porção".
//  - parseOffProductPer100g / searchOffProducts: núcleo POR 100 g, usado pelo
//    catálogo (tabela Food).
// WHY 100 g no catálogo: o model Food escala por quantidade / portionQty;
// padronizar tudo em 100 g deixa o catálogo consistente e o cliente escala
// certo. São usos diferentes — não unificar à força.

export const OFF_API_BASE = "https://world.openfoodfacts.org/api/v2/product";
const OFF_SEARCH_URL = "https://world.openfoodfacts.org/cgi/search.pl";
// User-Agent identificável e fixo (recomendação do OFF para não tomar rate ban).
const OFF_USER_AGENT = "Lumeon/1.0 (suporte@lumeonapp.com)";

export interface OFFNutriments {
  "energy-kcal_100g"?: number;
  "energy-kcal_serving"?: number;
  proteins_100g?: number;
  proteins_serving?: number;
  carbohydrates_100g?: number;
  carbohydrates_serving?: number;
  fat_100g?: number;
  fat_serving?: number;
}

export interface OFFProduct {
  code?: string;
  product_name?: string;
  product_name_pt?: string;
  product_name_pt_br?: string;
  brands?: string;
  serving_size?: string;
  nutriments?: OFFNutriments;
  countries_tags?: string[];
  unique_scans_n?: number;
}

/** Núcleo nutricional para o display do scanner (por-porção quando houver). */
export type NutritionCore = {
  name: string;
  brand: string | null;
  servingSize: string | null;
  per100g: boolean;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

/** Núcleo para o catálogo (tabela Food): sempre por 100 g + barcode. */
export type FoodCore = {
  barcode: string;
  name: string;
  brand: string | null;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

/** Macro por 100 g: clampa negativo/NaN a 0 e arredonda a 1 casa. */
function macro1(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 10) / 10;
}

/** kcal: clampa negativo/NaN a 0 e arredonda a inteiro. */
function kcalInt(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n);
}

/** Nome PT preferido; descarta vazio ou genérico ("Produto"/"Produtos"). */
function pickName(product: OFFProduct): string | null {
  const name =
    product.product_name_pt_br?.trim() ||
    product.product_name_pt?.trim() ||
    product.product_name?.trim() ||
    "";
  if (!name || /^produtos?$/i.test(name)) return null;
  return name;
}

function pickBrand(product: OFFProduct): string | null {
  return product.brands?.split(",")[0]?.trim() || null;
}

/**
 * Consulta OpenFoodFacts por CÓDIGO. Retorna o núcleo nutricional (por-porção
 * quando o produto traz serving + energy-kcal_serving; senão por 100 g) ou null
 * (sem dados úteis). Lança em falha de rede (o chamador trata como 500).
 *
 * Comportamento idêntico ao antigo fetchOffProductCore de barcodeResolve.ts —
 * o estimate-barcode continua funcionando do mesmo jeito.
 */
export async function fetchOffProductByBarcode(barcode: string): Promise<NutritionCore | null> {
  const res = await fetch(`${OFF_API_BASE}/${barcode}.json`, {
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": OFF_USER_AGENT },
  });
  // OFF responde 404 para barcode desconhecido — é "não encontrado", não falha
  // de sistema (senão o scan devolve 500 em vez do 404 notFound p/ o cliente).
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Erro ao consultar base de dados de alimentos");

  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;

  const product: OFFProduct = data.product;
  const n = product.nutriments;
  if (!n) return null;

  const hasPerServing = !!product.serving_size && n["energy-kcal_serving"] != null;
  const caloriesKcal = hasPerServing ? n["energy-kcal_serving"]! : n["energy-kcal_100g"] ?? 0;
  const proteinG = hasPerServing ? n.proteins_serving ?? 0 : n.proteins_100g ?? 0;
  const carbsG = hasPerServing ? n.carbohydrates_serving ?? 0 : n.carbohydrates_100g ?? 0;
  const fatG = hasPerServing ? n.fat_serving ?? 0 : n.fat_100g ?? 0;

  if (caloriesKcal === 0 && proteinG === 0 && carbsG === 0 && fatG === 0) return null;

  const name =
    product.product_name_pt_br || product.product_name_pt || product.product_name || "Produto";
  const brand = pickBrand(product);

  return {
    name,
    brand,
    servingSize: hasPerServing ? product.serving_size! : null,
    per100g: !hasPerServing,
    caloriesKcal,
    proteinG,
    carbsG,
    fatG,
  };
}

/**
 * Extrai os nutrientes POR 100 g de um produto OFF para o catálogo.
 * Retorna null se: nome vazio/genérico, ou kcal e as 3 macros todas 0.
 */
export function parseOffProductPer100g(product: OFFProduct, barcode: string): FoodCore | null {
  const name = pickName(product);
  if (!name) return null;

  const n = product.nutriments;
  if (!n) return null;

  const caloriesKcal = kcalInt(n["energy-kcal_100g"]);
  const proteinG = macro1(n.proteins_100g);
  const carbsG = macro1(n.carbohydrates_100g);
  const fatG = macro1(n.fat_100g);

  if (caloriesKcal === 0 && proteinG === 0 && carbsG === 0 && fatG === 0) return null;

  return { barcode, name, brand: pickBrand(product), caloriesKcal, proteinG, carbsG, fatG };
}

/**
 * Busca textual no OFF (Search API legada) e mapeia para FoodCore[] por 100 g.
 * NUNCA lança: qualquer falha (rede/timeout/parse/HTTP) retorna []. A busca da
 * biblioteca nunca pode quebrar por causa do OFF.
 */
export async function searchOffProducts(
  query: string,
  opts: { limit?: number } = {}
): Promise<FoodCore[]> {
  const q = query.trim();
  if (!q) return [];
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);

  try {
    const url = new URL(OFF_SEARCH_URL);
    url.searchParams.set("search_terms", q);
    url.searchParams.set("search_simple", "1");
    url.searchParams.set("action", "process");
    url.searchParams.set("json", "1");
    url.searchParams.set("page_size", String(limit));
    url.searchParams.set("sort_by", "unique_scans_n");
    url.searchParams.set(
      "fields",
      "code,product_name,product_name_pt,product_name_pt_br,brands,nutriments,countries_tags,unique_scans_n"
    );

    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": OFF_USER_AGENT },
    });
    if (!res.ok) return [];

    const data = await res.json();
    const products: OFFProduct[] = Array.isArray(data?.products) ? data.products : [];

    const out: FoodCore[] = [];
    for (const p of products) {
      const code = (p.code ?? "").toString().trim();
      if (!code) continue;
      const core = parseOffProductPer100g(p, code);
      if (core) out.push(core);
    }
    return out;
  } catch {
    return [];
  }
}
