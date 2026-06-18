#!/usr/bin/env node
// ===========================================================================
// seed-foods.mjs — popular a Biblioteca de Alimentos (model Prisma `Food`).
//
// Resolve o problema "busca por nome volta vazia": o catálogo global de Food
// está vazio. Este script insere alimentos GLOBAIS (userId=null) pesquisáveis.
//
// Modos:
//   taco      — alimentos fundamentais (tabela TACO / UNICAMP-NEPA).
//               → verified=true, source="seed", id determinístico `taco:<code>`.
//               Aparecem na busca IMEDIATAMENTE (a rota já lê globais verified).
//   off-bulk  — produtos do OpenFoodFacts (foco Brasil, por popularidade).
//               → verified=false, source="openfoodfacts", id `off:<barcode>`.
//               Só aparecem na busca APÓS o deploy do WHERE ampliado (foods/route).
//
// Segurança:
//   - --dry-run é o DEFAULT: NÃO escreve nada; imprime contagem + amostra.
//   - --commit grava no banco. Idempotente por id determinístico → rerodar/retomar
//     não duplica (mesmo id = upsert).
//
// Uso:
//   node scripts/seed-foods.mjs taco [--commit] [--file=scripts/data/taco.json]
//   node scripts/seed-foods.mjs off-bulk [--commit] [--pages=N] [--page-size=100]
//        [--start-page=1] [--query="..."] [--country=brazil] [--delay=6000]
// ===========================================================================

import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");

// ---- env: o Prisma client NÃO auto-carrega .env em runtime (só a CLI). ----
function loadEnv() {
  if (process.env.DATABASE_URL) return;
  try {
    const txt = readFileSync(resolve(repoRoot, ".env"), "utf8");
    for (const line of txt.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (!m) continue;
      const key = m[1];
      const val = m[2].replace(/^["']|["']$/g, "");
      if (!(key in process.env)) process.env[key] = val;
    }
  } catch {
    /* sem .env → DATABASE_URL precisa vir do ambiente */
  }
}

// ---- args ----
function parseArgs(argv) {
  const mode = argv[0];
  const opts = { commit: false, dryRun: true };
  for (const a of argv.slice(1)) {
    if (a === "--commit") {
      opts.commit = true;
      opts.dryRun = false;
    } else if (a === "--dry-run") {
      opts.dryRun = true;
      opts.commit = false;
    } else {
      const m = a.match(/^--([a-z-]+)=(.*)$/);
      if (m) opts[m[1]] = m[2];
    }
  }
  return { mode, opts };
}

// ---- régua de qualidade (mesma de normalizeFoodInput / openFoodFacts) ----
function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function round1(n) {
  return Math.round(n * 10) / 10;
}
function macro1(v) {
  const n = num(v);
  if (n === null || n <= 0) return 0;
  return round1(n);
}
function kcalInt(v) {
  const n = num(v);
  if (n === null || n <= 0) return 0;
  return Math.round(n);
}
function optMicro(v) {
  const n = num(v);
  return n === null ? null : round1(Math.max(0, n));
}
function str(v) {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

// Nome genérico/inútil → descarta (idem pickName do openFoodFacts).
function isBadName(name) {
  if (!name || name.length < 2) return true;
  if (/^produtos?$/i.test(name)) return true;
  return false;
}

// ===========================================================================
// Modo TACO
// ===========================================================================
// Cada linha esperada (por 100 g, salvo unit/portionQty): { code, name,
// caloriesKcal, proteinG, carbsG, fatG, fiberG?, sugarG?, sodiumMg?,
// calciumMg?, ironMg?, brand?, unit?, portionQty? }.
function normalizeTacoRow(row) {
  const name = str(row.name);
  if (isBadName(name)) return null;

  let portionQty = num(row.portionQty);
  if (portionQty === null || portionQty <= 0) portionQty = 100;
  const unit = str(row.unit) ?? "g";

  const proteinG = macro1(row.proteinG);
  const carbsG = macro1(row.carbsG);
  const fatG = macro1(row.fatG);

  let caloriesKcal = kcalInt(row.caloriesKcal);
  if (caloriesKcal <= 0) caloriesKcal = Math.round(proteinG * 4 + carbsG * 4 + fatG * 9);

  // Descarta sem nutrientes (kcal e macros todas 0).
  if (caloriesKcal <= 0 && proteinG <= 0 && carbsG <= 0 && fatG <= 0) return null;

  const code = str(row.code) ?? null;
  if (!code) return null; // id determinístico precisa de code estável

  return {
    id: `taco:${code}`,
    data: {
      userId: null,
      name,
      brand: str(row.brand),
      unit,
      portionQty: round1(portionQty),
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      fiberG: optMicro(row.fiberG),
      sugarG: optMicro(row.sugarG),
      sodiumMg: optMicro(row.sodiumMg),
      calciumMg: optMicro(row.calciumMg),
      ironMg: optMicro(row.ironMg),
      source: "seed",
      barcode: null,
      verified: true,
    },
  };
}

async function runTaco(prisma, opts) {
  const file = opts.file ? resolve(repoRoot, opts.file) : resolve(repoRoot, "scripts/data/taco.json");
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    console.error(`[taco] não consegui ler/parsear ${file}: ${e.message}`);
    console.error(`[taco] Gere o arquivo de dados TACO antes de rodar (ver COMIDA_FOODS_POPULATE_DONE.md).`);
    process.exit(1);
  }
  const rows = Array.isArray(raw) ? raw : Array.isArray(raw.foods) ? raw.foods : [];
  console.log(`[taco] fonte: ${file} — ${rows.length} linhas cruas`);

  const valid = [];
  let dropped = 0;
  const seen = new Set();
  for (const r of rows) {
    const n = normalizeTacoRow(r);
    if (!n) {
      dropped++;
      continue;
    }
    if (seen.has(n.id)) continue; // dedup por code dentro do arquivo
    seen.add(n.id);
    valid.push(n);
  }
  console.log(`[taco] válidos: ${valid.length} | descartados: ${dropped}`);

  const existing = await existingIds(prisma, valid.map((v) => v.id));
  const toInsert = valid.filter((v) => !existing.has(v.id));
  const toUpdate = valid.filter((v) => existing.has(v.id));
  console.log(`[taco] INSERT: ${toInsert.length} | UPDATE: ${toUpdate.length}`);
  printSample("[taco]", valid.slice(0, 5).map((v) => ({ id: v.id, ...v.data })));

  if (opts.dryRun) {
    console.log(`[taco] DRY-RUN — nada escrito. Rode com --commit para gravar.`);
    return;
  }

  console.log(`[taco] COMMIT — gravando ${valid.length} alimentos (verified=true)...`);
  let done = 0;
  for (const v of valid) {
    await prisma.food.upsert({
      where: { id: v.id },
      // re-seed CORRIGE dados (nutrição/nome), mantém verified=true.
      update: { ...v.data },
      create: { id: v.id, ...v.data },
    });
    if (++done % 100 === 0) console.log(`[taco]   ${done}/${valid.length}`);
  }
  console.log(`[taco] OK — ${valid.length} alimentos seed gravados.`);
}

// ===========================================================================
// Modo OFF-BULK
// ===========================================================================
const OFF_SEARCH_URL = "https://world.openfoodfacts.org/cgi/search.pl";
const OFF_USER_AGENT = "Lumeon/1.0 (suporte@lumeonapp.com)";

function pickName(p) {
  const name = (p.product_name_pt_br || p.product_name_pt || p.product_name || "").trim();
  return isBadName(name) ? null : name;
}
function pickBrand(p) {
  return p.brands?.split(",")[0]?.trim() || null;
}

// Mesma régua de parseOffProductPer100g (openFoodFacts.ts), por 100 g.
function parseOffProduct(p) {
  const code = (p.code ?? "").toString().trim();
  if (!code) return null;
  const name = pickName(p);
  if (!name) return null;
  const n = p.nutriments;
  if (!n) return null;

  const caloriesKcal = kcalInt(n["energy-kcal_100g"]);
  const proteinG = macro1(n.proteins_100g);
  const carbsG = macro1(n.carbohydrates_100g);
  const fatG = macro1(n.fat_100g);
  if (caloriesKcal === 0 && proteinG === 0 && carbsG === 0 && fatG === 0) return null;

  return {
    id: `off:${code}`,
    data: {
      userId: null,
      name,
      brand: pickBrand(p),
      unit: "g",
      portionQty: 100,
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      fiberG: null,
      sugarG: null,
      sodiumMg: null,
      calciumMg: null,
      ironMg: null,
      source: "openfoodfacts",
      barcode: code,
      verified: false,
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Busca uma página do OFF com backoff exponencial em 429/5xx.
async function fetchOffPage({ page, pageSize, query, country }) {
  const url = new URL(OFF_SEARCH_URL);
  url.searchParams.set("action", "process");
  url.searchParams.set("json", "1");
  url.searchParams.set("search_simple", "1");
  url.searchParams.set("page_size", String(pageSize));
  url.searchParams.set("page", String(page));
  url.searchParams.set("sort_by", "unique_scans_n");
  url.searchParams.set(
    "fields",
    "code,product_name,product_name_pt,product_name_pt_br,brands,nutriments,countries_tags,unique_scans_n"
  );
  if (query) url.searchParams.set("search_terms", query);
  if (country) {
    url.searchParams.set("tagtype_0", "countries");
    url.searchParams.set("tag_contains_0", "contains");
    url.searchParams.set("tag_0", country);
  }

  const maxAttempts = 3;
  let lastErr = "fetch_failed";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(20000),
        headers: { "User-Agent": OFF_USER_AGENT },
      });
      if (res.ok) {
        const data = await res.json();
        return { products: Array.isArray(data?.products) ? data.products : [], count: data?.count ?? 0 };
      }
      lastErr = `http_${res.status}`;
      if (res.status !== 429 && res.status < 500) break; // erro não-transitório
    } catch (e) {
      lastErr = e instanceof Error ? e.message : "fetch_failed";
    }
    if (attempt < maxAttempts) {
      const backoff = 30000 * attempt; // 30s, 60s — OFF é fortemente limitado
      console.warn(`[off-bulk] página ${page} falhou (${lastErr}); backoff ${backoff / 1000}s...`);
      await sleep(backoff);
    }
  }
  return { error: lastErr };
}

async function runOffBulk(prisma, opts) {
  const pages = Math.max(1, parseInt(opts.pages ?? "3", 10) || 3);
  const startPage = Math.max(1, parseInt(opts["start-page"] ?? "1", 10) || 1);
  const pageSize = Math.min(Math.max(parseInt(opts["page-size"] ?? "100", 10) || 100, 1), 200);
  const delay = Math.max(parseInt(opts.delay ?? "6000", 10) || 6000, 6000); // mínimo 6 s (rate limit)
  const query = opts.query ?? "";
  const country = opts.country === undefined ? "brazil" : opts.country; // --country= para desativar

  console.log(
    `[off-bulk] páginas ${startPage}..${startPage + pages - 1} | page-size=${pageSize} | delay=${delay}ms` +
      ` | country=${country || "(todos)"} | query=${query || "(nenhuma)"}`
  );

  const collected = new Map(); // id → {id, data}
  let stoppedEarly = false;
  for (let i = 0; i < pages; i++) {
    const page = startPage + i;
    const r = await fetchOffPage({ page, pageSize, query, country });
    if (r.error) {
      console.error(`[off-bulk] PARANDO na página ${page}: ${r.error} (não vou martelar o OFF).`);
      stoppedEarly = true;
      break;
    }
    let valid = 0;
    for (const p of r.products) {
      const parsed = parseOffProduct(p);
      if (parsed) {
        collected.set(parsed.id, parsed);
        valid++;
      }
    }
    console.log(`[off-bulk] página ${page}: ${r.products.length} produtos, ${valid} válidos (acumulado ${collected.size})`);
    if (r.products.length === 0) {
      console.log(`[off-bulk] página vazia → fim do conjunto.`);
      break;
    }
    if (i < pages - 1) await sleep(delay); // respeita rate limit entre páginas
  }

  const all = [...collected.values()];
  const existing = await existingIds(prisma, all.map((v) => v.id));
  const toInsert = all.filter((v) => !existing.has(v.id));
  const toUpdate = all.filter((v) => existing.has(v.id));
  console.log(`[off-bulk] coletados únicos: ${all.length} | INSERT: ${toInsert.length} | UPDATE: ${toUpdate.length}` + (stoppedEarly ? " | (parou cedo por erro)" : ""));
  printSample("[off-bulk]", all.slice(0, 5).map((v) => ({ id: v.id, name: v.data.name, kcal: v.data.caloriesKcal, P: v.data.proteinG, C: v.data.carbsG, G: v.data.fatG })));

  if (opts.dryRun) {
    console.log(`[off-bulk] DRY-RUN — nada escrito. Rode com --commit para gravar.`);
    return;
  }

  console.log(`[off-bulk] COMMIT — gravando ${all.length} produtos (verified=false)...`);
  let done = 0;
  for (const v of all) {
    await prisma.food.upsert({
      where: { id: v.id },
      // refresh dos campos do OFF; NÃO mexe em verified/userId (preserva curadoria).
      update: {
        name: v.data.name,
        brand: v.data.brand,
        caloriesKcal: v.data.caloriesKcal,
        proteinG: v.data.proteinG,
        carbsG: v.data.carbsG,
        fatG: v.data.fatG,
        source: v.data.source,
        barcode: v.data.barcode,
      },
      create: { id: v.id, ...v.data },
    });
    if (++done % 100 === 0) console.log(`[off-bulk]   ${done}/${all.length}`);
  }
  console.log(`[off-bulk] OK — ${all.length} produtos gravados.`);
}

// ===========================================================================
// helpers comuns
// ===========================================================================
async function existingIds(prisma, ids) {
  const set = new Set();
  const CHUNK = 1000;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK);
    const rows = await prisma.food.findMany({ where: { id: { in: slice } }, select: { id: true } });
    for (const r of rows) set.add(r.id);
  }
  return set;
}

function printSample(tag, sample) {
  if (sample.length === 0) return;
  console.log(`${tag} amostra:`);
  for (const s of sample) console.log(`${tag}   ${JSON.stringify(s)}`);
}

// ===========================================================================
// main
// ===========================================================================
async function main() {
  const { mode, opts } = parseArgs(process.argv.slice(2));
  if (mode !== "taco" && mode !== "off-bulk") {
    console.error("Uso: node scripts/seed-foods.mjs <taco|off-bulk> [--commit] [opções]");
    console.error("  veja o cabeçalho do arquivo para a lista de flags.");
    process.exit(1);
  }
  loadEnv();
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL ausente (nem no ambiente nem no .env). Abortando.");
    process.exit(1);
  }

  console.log(`=== seed-foods :: modo=${mode} :: ${opts.dryRun ? "DRY-RUN" : "COMMIT"} ===`);
  const prisma = new PrismaClient();
  try {
    if (mode === "taco") await runTaco(prisma, opts);
    else await runOffBulk(prisma, opts);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Erro fatal:", e);
  process.exit(1);
});
