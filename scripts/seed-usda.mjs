#!/usr/bin/env node
// ===========================================================================
// seed-usda.mjs — importar o catálogo USDA FoodData Central (EN nativo).
//
// Fase 3 do plano i18n (docs/i18n-data-plan.md, Bloco A). Amplia a Biblioteca
// de Alimentos (model Prisma `Food`) com ~8 mil itens GENÉRICOS em inglês
// NATIVO (domínio público / CC0), com `nameEn` real e macros por 100 g.
//
// Fontes (CSV oficiais, baixados para scripts/data/usda/ — ver USDA-SOURCE.md):
//   sr          — SR Legacy (FoodData_Central_sr_legacy_food_csv_2018-04).
//                 ~7.793 alimentos de referência (data_type sr_legacy_food).
//   foundation  — Foundation Foods (..._foundation_food_csv_2025-04-24).
//                 ~411 alimentos analíticos (data_type foundation_food); o
//                 restante do food.csv são amostras/aquisições (descartadas).
//
// Mapeamento → Food:
//   id            = `usda:<fdcId>`  (determinístico → upsert idempotente)
//   name          = description (EN, legado/compat)
//   nameEn        = description (EN NATIVO — fonte da verdade desta fonte)
//   namePt        = description (EN PROVISÓRIO — será traduzido na etapa 4)
//   nameEs        = null          (preenchido por translate-foods --source=usda)
//   source        = "usda"        | verified = true | unit = "g" | portionQty = 100
//   macros        = por 100 g (USDA expressa nutrientes por 100 g)
//
// Dedup com TACO (preferir TACO p/ pt-BR): descarta o item USDA quando o nome
// (comparado contra `nameEn` da TACO, já traduzido) tem alta sobreposição de
// tokens E as macros batem dentro da tolerância — evita "Rice, brown, cooked"
// (TACO) duplicar "Rice, brown, long-grain, cooked" (USDA). Tudo o que é
// descartado é LOGADO (contagem + arquivo scripts/data/usda/dedup-dropped.json),
// sem cap silencioso.
//
// Segurança:
//   - --dry-run é o DEFAULT: NÃO escreve nada; imprime contagem + amostra.
//   - --commit grava no banco. Idempotente por id (`usda:<fdcId>`) → rerodar
//     não duplica. No UPDATE NÃO mexe em namePt/nameEs (preserva a tradução
//     da etapa 4) nem em userId/verified curados.
//
// Uso:
//   node scripts/seed-usda.mjs [--commit]
//     [--dir=scripts/data/usda] [--datasets=sr,foundation]
//     [--no-dedup] [--name-jaccard=0.6] [--kcal-tol=0.12] [--macro-tol=3]
//     [--limit=N]
// ===========================================================================

import { PrismaClient } from "@prisma/client";
import { readFileSync, existsSync, createReadStream, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";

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
  const opts = { commit: false, dryRun: true };
  for (const a of argv) {
    if (a === "--commit") {
      opts.commit = true;
      opts.dryRun = false;
    } else if (a === "--dry-run") {
      opts.dryRun = true;
      opts.commit = false;
    } else if (a === "--no-dedup") {
      opts["no-dedup"] = true;
    } else {
      const m = a.match(/^--([a-z-]+)=(.*)$/);
      if (m) opts[m[1]] = m[2];
    }
  }
  return opts;
}

// ---- régua de qualidade (idêntica a seed-foods.mjs / openFoodFacts) --------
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
function isBadName(name) {
  if (!name || name.length < 2) return true;
  if (/^produtos?$/i.test(name)) return true;
  return false;
}

// ===========================================================================
// CSV: parser de linha RFC-4180 (campos entre aspas, vírgulas internas, "").
// Os CSVs do USDA são aspeados; descrições têm vírgulas → split ingênuo quebra.
// ===========================================================================
function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQ = false;
      } else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

// Lê food.csv inteiro (pequeno) e devolve Map fdcId → description, filtrando
// por data_type (sr_legacy_food | foundation_food). Colunas:
// fdc_id(0), data_type(1), description(2), food_category_id(3), publication_date(4).
function readFoodDescriptions(path, wantDataType) {
  const txt = readFileSync(path, "utf8");
  const lines = txt.split("\n");
  const map = new Map();
  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw) continue;
    const f = parseCsvLine(raw);
    if (f.length < 3) continue;
    if (f[1] !== wantDataType) continue;
    const fdcId = f[0].trim();
    const desc = f[2].trim();
    if (fdcId && desc) map.set(fdcId, desc);
  }
  return map;
}

// IDs de nutriente (USDA FDC). Energia tem prioridade 1008 → 2048 → 2047.
const NUT = {
  ENERGY: [1008, 2048, 2047], // Energy(kcal) → Atwater Specific → Atwater General
  PROTEIN: 1003,
  FAT: 1004,
  CARBS: 1005,
  FIBER: 1079,
  SUGAR: [2000, 1063], // Sugars, Total → Sugars, Total NLEA
  SODIUM: 1093,
  CALCIUM: 1087,
  IRON: 1089,
};
const WANTED_NUT_IDS = new Set([
  1008, 2048, 2047, 1003, 1004, 1005, 1079, 2000, 1063, 1093, 1087, 1089,
]);

// Stream do food_nutrient.csv (até 36 MB / 644k linhas) → Map fdcId →
// { nutId: amount }, mantendo só fdcIds desejados e nutrientes de interesse.
// Colunas: id(0), fdc_id(1), nutrient_id(2), amount(3), ...
async function readNutrients(path, fdcSet) {
  const byFdc = new Map();
  const rl = createInterface({ input: createReadStream(path, "utf8"), crlfDelay: Infinity });
  let first = true;
  for await (const line of rl) {
    if (first) {
      first = false;
      continue;
    }
    if (!line) continue;
    const f = parseCsvLine(line);
    if (f.length < 4) continue;
    const fdcId = f[1].trim();
    if (!fdcSet.has(fdcId)) continue;
    const nutId = parseInt(f[2], 10);
    if (!WANTED_NUT_IDS.has(nutId)) continue;
    const amount = f[3];
    let rec = byFdc.get(fdcId);
    if (!rec) {
      rec = {};
      byFdc.set(fdcId, rec);
    }
    // só a 1ª ocorrência (CSV traz uma linha por nutriente/alimento)
    if (rec[nutId] === undefined) rec[nutId] = amount;
  }
  return byFdc;
}

function pickEnergy(rec) {
  for (const id of NUT.ENERGY) {
    const v = kcalInt(rec[id]);
    if (v > 0) return v;
  }
  return 0;
}
function pickSugar(rec) {
  for (const id of NUT.SUGAR) {
    const v = optMicro(rec[id]);
    if (v !== null) return v;
  }
  return null;
}

// Monta o registro Food a partir da descrição + nutrientes crus (por 100 g).
function buildFood(fdcId, description, rec) {
  const name = str(description);
  if (isBadName(name)) return null;

  const proteinG = macro1(rec[NUT.PROTEIN]);
  const carbsG = macro1(rec[NUT.CARBS]);
  const fatG = macro1(rec[NUT.FAT]);
  let caloriesKcal = pickEnergy(rec);
  if (caloriesKcal <= 0) caloriesKcal = Math.round(proteinG * 4 + carbsG * 4 + fatG * 9);

  // Descarta sem nutrientes (kcal e macros todas 0).
  if (caloriesKcal <= 0 && proteinG <= 0 && carbsG <= 0 && fatG <= 0) return null;

  return {
    id: `usda:${fdcId}`,
    name,
    caloriesKcal,
    proteinG,
    carbsG,
    fatG,
    fiberG: optMicro(rec[NUT.FIBER]),
    sugarG: pickSugar(rec),
    sodiumMg: optMicro(rec[NUT.SODIUM]),
    calciumMg: optMicro(rec[NUT.CALCIUM]),
    ironMg: optMicro(rec[NUT.IRON]),
  };
}

// ===========================================================================
// Dedup com TACO (preferir TACO). Compara o nome USDA (EN) contra o `nameEn`
// já traduzido da TACO. Heurística conservadora p/ NÃO descartar demais:
// só é duplicado quando Jaccard de tokens >= limiar E macros dentro da tolerância.
// ===========================================================================
const STOP = new Set([
  "and", "with", "without", "the", "of", "a", "an", "in", "or", "to",
  "nfs", "ns", "includes", "prepared", "from", "type", "all",
]);
function normName(s) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function tokenSet(s) {
  const out = new Set();
  for (const t of normName(s).split(/[\s,]+/)) {
    if (t.length > 1 && !STOP.has(t)) out.add(t);
  }
  return out;
}
function jaccard(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}
// Tokens que mudam a FORMA do alimento (não são meros qualificadores): se um
// nome tem e o outro não, NÃO são o mesmo item (suco ≠ fruta, folha ≠ talo).
// Bloqueia o dedup nesse caso → evita falso positivo. Só recupera, nunca descarta mais.
const FORM_TOKENS = ["juice", "juices", "jugo", "suco", "leaf", "leaves", "stalk", "stalks", "stem", "stems", "sprout", "sprouts"];
function formMismatch(a, b) {
  for (const f of FORM_TOKENS) if (a.has(f) !== b.has(f)) return true;
  return false;
}
function macrosClose(u, t, kcalTol, macroTol) {
  const kcalOk = Math.abs(u.caloriesKcal - t.caloriesKcal) <= Math.max(15, t.caloriesKcal * kcalTol);
  return (
    kcalOk &&
    Math.abs(u.proteinG - t.proteinG) <= macroTol &&
    Math.abs(u.carbsG - t.carbsG) <= macroTol &&
    Math.abs(u.fatG - t.fatG) <= macroTol
  );
}

// Indexa a TACO por token → entradas, p/ comparar cada USDA só contra os
// candidatos que compartilham ≥1 token (em vez de 8k × 594 cego).
function buildTacoIndex(tacoRows) {
  const entries = tacoRows.map((r) => ({
    id: r.id,
    nameEn: r.nameEn || r.name,
    tokens: tokenSet(r.nameEn || r.name),
    caloriesKcal: r.caloriesKcal,
    proteinG: r.proteinG,
    carbsG: r.carbsG,
    fatG: r.fatG,
  }));
  const byToken = new Map();
  for (const e of entries) {
    for (const t of e.tokens) {
      let arr = byToken.get(t);
      if (!arr) byToken.set(t, (arr = []));
      arr.push(e);
    }
  }
  return { entries, byToken };
}

// Retorna { tacoId, jaccard, kcal } se o item USDA duplica uma TACO; senão null.
function findTacoDup(food, index, { nameJaccard, kcalTol, macroTol }) {
  const uTokens = tokenSet(food.nameEn);
  if (uTokens.size === 0) return null;
  const seen = new Set();
  let best = null;
  for (const t of uTokens) {
    const arr = index.byToken.get(t);
    if (!arr) continue;
    for (const e of arr) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      const j = jaccard(uTokens, e.tokens);
      if (j < nameJaccard) continue;
      if (formMismatch(uTokens, e.tokens)) continue;
      if (!macrosClose(food, e, kcalTol, macroTol)) continue;
      if (!best || j > best.jaccard) best = { tacoId: e.id, tacoName: e.nameEn, jaccard: round1(j * 100) / 100 };
    }
  }
  return best;
}

function printSample(tag, sample) {
  if (sample.length === 0) return;
  console.log(`${tag} amostra:`);
  for (const s of sample) console.log(`${tag}   ${JSON.stringify(s)}`);
}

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

// ===========================================================================
// main
// ===========================================================================
const DATASETS = {
  sr: { dir: "FoodData_Central_sr_legacy_food_csv_2018-04", dataType: "sr_legacy_food" },
  foundation: { dir: "FoodData_Central_foundation_food_csv_2025-04-24", dataType: "foundation_food" },
};

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const baseDir = resolve(repoRoot, opts.dir ?? "scripts/data/usda");
  const which = (opts.datasets ?? "sr,foundation").split(",").map((s) => s.trim()).filter(Boolean);
  const dedup = !opts["no-dedup"];
  const nameJaccard = num(opts["name-jaccard"]) ?? 0.6;
  const kcalTol = num(opts["kcal-tol"]) ?? 0.12;
  const macroTol = num(opts["macro-tol"]) ?? 3;
  const limit = opts.limit ? Math.max(parseInt(opts.limit, 10) || 0, 0) : 0;

  loadEnv();
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL ausente (nem no ambiente nem no .env). Abortando.");
    process.exit(1);
  }

  console.log(
    `=== seed-usda :: datasets=${which.join("+")} :: ${opts.dryRun ? "DRY-RUN" : "COMMIT"} ` +
      `:: dedup=${dedup ? `on (jaccard>=${nameJaccard}, kcalTol=${kcalTol}, macroTol=${macroTol})` : "off"}` +
      `${limit ? ` :: limit=${limit}` : ""} ===`
  );

  // ---- 1. parse dos datasets USDA → candidatos ----
  const candidates = [];
  let droppedBad = 0;
  for (const key of which) {
    const ds = DATASETS[key];
    if (!ds) {
      console.error(`[usda] dataset desconhecido: ${key}. Use sr|foundation.`);
      process.exit(1);
    }
    const foodCsv = join(baseDir, ds.dir, "food.csv");
    const nutCsv = join(baseDir, ds.dir, "food_nutrient.csv");
    if (!existsSync(foodCsv) || !existsSync(nutCsv)) {
      console.error(`[usda] CSV faltando p/ ${key}: ${foodCsv} / ${nutCsv}`);
      console.error(`[usda] Baixe os dumps (ver scripts/data/usda/USDA-SOURCE.md) antes de rodar.`);
      process.exit(1);
    }
    const desc = readFoodDescriptions(foodCsv, ds.dataType);
    console.log(`[usda:${key}] alimentos (${ds.dataType}): ${desc.size}`);
    const nutrients = await readNutrients(nutCsv, new Set(desc.keys()));
    let kept = 0;
    for (const [fdcId, description] of desc) {
      const rec = nutrients.get(fdcId);
      if (!rec) {
        droppedBad++;
        continue;
      }
      const food = buildFood(fdcId, description, rec);
      if (!food) {
        droppedBad++;
        continue;
      }
      food._dataset = key;
      candidates.push(food);
      kept++;
    }
    console.log(`[usda:${key}] com nutrientes válidos: ${kept}`);
  }
  console.log(`[usda] candidatos totais: ${candidates.length} | descartados (nome/nutriente): ${droppedBad}`);

  // ---- 2. dedup com TACO ----
  const prisma = new PrismaClient();
  let toSeed = candidates;
  let dropped = [];
  try {
    if (dedup) {
      const tacoRows = await prisma.food.findMany({
        where: { id: { startsWith: "taco:" } },
        select: { id: true, name: true, nameEn: true, caloriesKcal: true, proteinG: true, carbsG: true, fatG: true },
      });
      const index = buildTacoIndex(tacoRows);
      console.log(`[usda] TACO p/ dedup: ${tacoRows.length} (indexados por ${index.byToken.size} tokens)`);
      const fresh = [];
      for (const food of candidates) {
        const dup = findTacoDup({ ...food, nameEn: food.name }, index, { nameJaccard, kcalTol, macroTol });
        if (dup) {
          dropped.push({
            usdaId: food.id,
            usdaName: food.name,
            macros: { kcal: food.caloriesKcal, P: food.proteinG, C: food.carbsG, G: food.fatG },
            matchedTaco: dup.tacoId,
            tacoName: dup.tacoName,
            jaccard: dup.jaccard,
          });
          continue;
        }
        fresh.push(food);
      }
      toSeed = fresh;
      // sem cap silencioso: persistir TODOS os descartes em disco + contagem
      const reportPath = join(baseDir, "dedup-dropped.json");
      writeFileSync(reportPath, JSON.stringify({ count: dropped.length, dropped }, null, 2));
      console.log(`[usda] dedup: descartados ${dropped.length} (duplicam TACO) → ${reportPath}`);
      printSample(
        "[usda:dropped]",
        dropped.slice(0, 8).map((d) => ({ usda: d.usdaName, taco: d.tacoName, j: d.jaccard }))
      );
    }

    if (limit && toSeed.length > limit) {
      console.log(`[usda] --limit=${limit} → truncando de ${toSeed.length} para ${limit} (os demais ficam de fora desta execução).`);
      toSeed = toSeed.slice(0, limit);
    }

    // ---- 3. relatório INSERT/UPDATE ----
    const existing = await existingIds(prisma, toSeed.map((v) => v.id));
    const toInsert = toSeed.filter((v) => !existing.has(v.id));
    const toUpdate = toSeed.filter((v) => existing.has(v.id));
    console.log(`[usda] a gravar: ${toSeed.length} | INSERT: ${toInsert.length} | UPDATE: ${toUpdate.length}`);
    printSample(
      "[usda]",
      toSeed.slice(0, 6).map((v) => ({
        id: v.id,
        name: v.name,
        kcal: v.caloriesKcal,
        P: v.proteinG,
        C: v.carbsG,
        G: v.fatG,
      }))
    );

    if (opts.dryRun) {
      console.log(`[usda] DRY-RUN — nada escrito. Rode com --commit para gravar.`);
      return;
    }

    // ---- 4. commit (upsert idempotente) ----
    console.log(`[usda] COMMIT — gravando ${toSeed.length} alimentos (source=usda, verified=true)...`);
    let done = 0;
    for (const v of toSeed) {
      const nutrition = {
        name: v.name,
        nameEn: v.name, // EN nativo (fonte da verdade desta fonte)
        unit: "g",
        portionQty: 100,
        caloriesKcal: v.caloriesKcal,
        proteinG: v.proteinG,
        carbsG: v.carbsG,
        fatG: v.fatG,
        fiberG: v.fiberG,
        sugarG: v.sugarG,
        sodiumMg: v.sodiumMg,
        calciumMg: v.calciumMg,
        ironMg: v.ironMg,
        source: "usda",
        verified: true,
      };
      await prisma.food.upsert({
        where: { id: v.id },
        // UPDATE: refresh de nutrição/nome/nameEn; NÃO toca namePt/nameEs
        // (preserva a tradução da etapa 4) nem userId.
        update: nutrition,
        // CREATE: namePt = nameEn provisório; nameEs = null (traduz na etapa 4).
        create: { id: v.id, userId: null, brand: null, barcode: null, namePt: v.name, nameEs: null, ...nutrition },
      });
      if (++done % 500 === 0) console.log(`[usda]   ${done}/${toSeed.length}`);
    }
    console.log(`[usda] OK — ${toSeed.length} alimentos USDA gravados.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Erro fatal:", e);
  process.exit(1);
});
