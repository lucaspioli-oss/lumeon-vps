#!/usr/bin/env node
// ===========================================================================
// seed-mcdonalds.mjs — popular a Biblioteca de Alimentos (model Prisma `Food`)
// com os itens do cardápio do McDonald's Brasil (valores POR PORÇÃO servida).
//
// Contexto: pedido do Lucas — a aba Comida não tinha alimentos do McDonald's.
// Fonte dos números: tabela nutricional oficial McDonald's Brasil (reproduzida
// em FatSecret Brasil, valores por porção). Os dados ficam em
// scripts/data/mcdonalds.json.
//
// Modelagem:
//   - GLOBAIS (userId=null), verified=true, source="seed" → aparecem na busca
//     IMEDIATAMENTE (a rota lê globais verified), sem precisar de deploy.
//   - unit="unidade", portionQty=1 → macros por UMA porção/unidade servida.
//     O cliente escala por quantidade/portionQty (1 = um item inteiro).
//   - id determinístico `mcdonalds:<slug>` → idempotente (rerodar = upsert,
//     não duplica).
//   - i18n: namePt = nome pt-BR. nameEn/nameEs recebem o mesmo nome (itens de
//     marca McDonald's são reconhecíveis globalmente; fallback já é pt-BR).
//
// Segurança:
//   - --dry-run é o DEFAULT: NÃO escreve; imprime contagem, amostra e avisos
//     de sanidade (kcal publicado vs. 4/4/9).
//   - --commit grava no banco.
//
// Uso:
//   node scripts/seed-mcdonalds.mjs [--commit] [--file=scripts/data/mcdonalds.json]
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
  const opts = { commit: false, dryRun: true };
  for (const a of argv) {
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
  return opts;
}

// ---- normalização (mesma régua de normalizeFoodInput / seed-foods) ----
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

// slug estável p/ id determinístico: minúsculas, sem acento, hifens.
function slugify(name) {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/['".]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Cada linha do JSON: { name, kcal, proteinG, carbsG, fatG, fiberG?, sugarG?,
// sodiumMg?, ... }. Valores por PORÇÃO servida.
function normalizeRow(row) {
  const name = str(row.name);
  if (!name) return null;

  const proteinG = macro1(row.proteinG ?? row.protein);
  const carbsG = macro1(row.carbsG ?? row.carbs);
  const fatG = macro1(row.fatG ?? row.fat);

  let caloriesKcal = kcalInt(row.kcal ?? row.caloriesKcal);
  if (caloriesKcal <= 0) caloriesKcal = Math.round(proteinG * 4 + carbsG * 4 + fatG * 9);
  if (caloriesKcal <= 0 && proteinG <= 0 && carbsG <= 0 && fatG <= 0) return null;

  const slug = slugify(name);
  if (!slug) return null;

  // sanidade: kcal publicado vs. Atwater 4/4/9.
  const computed = Math.round(proteinG * 4 + carbsG * 4 + fatG * 9);
  const deltaPct = caloriesKcal > 0 ? Math.abs(caloriesKcal - computed) / caloriesKcal : 0;

  return {
    id: `mcdonalds:${slug}`,
    deltaPct,
    computed,
    data: {
      userId: null,
      name,
      namePt: name,
      nameEn: name, // item de marca — mesmo nome nos 3 idiomas (fallback já é pt-BR)
      nameEs: name,
      brand: "McDonald's",
      unit: "unidade",
      portionQty: 1,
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

async function existingIds(prisma, ids) {
  const rows = await prisma.food.findMany({ where: { id: { in: ids } }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  loadEnv();
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL ausente (nem no ambiente nem no .env). Abortando.");
    process.exit(1);
  }

  const file = opts.file ? resolve(repoRoot, opts.file) : resolve(repoRoot, "scripts/data/mcdonalds.json");
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    console.error(`[mcd] não consegui ler/parsear ${file}: ${e.message}`);
    process.exit(1);
  }
  const rows = Array.isArray(raw) ? raw : Array.isArray(raw.items) ? raw.items : [];
  console.log(`=== seed-mcdonalds :: ${opts.dryRun ? "DRY-RUN" : "COMMIT"} :: fonte ${file} — ${rows.length} linhas ===`);

  const valid = [];
  const seen = new Set();
  let dropped = 0;
  for (const r of rows) {
    const n = normalizeRow(r);
    if (!n) {
      dropped++;
      continue;
    }
    if (seen.has(n.id)) continue;
    seen.add(n.id);
    valid.push(n);
  }
  console.log(`[mcd] válidos: ${valid.length} | descartados: ${dropped}`);

  // avisos de sanidade nutricional (kcal publicado x 4/4/9)
  const suspect = valid.filter((v) => v.deltaPct > 0.15);
  if (suspect.length) {
    console.log(`[mcd] ⚠️  ${suspect.length} item(ns) com kcal desviando >15% do 4/4/9 (revisar):`);
    for (const s of suspect) {
      console.log(`[mcd]    ${s.data.name}: publicado ${s.data.caloriesKcal} kcal vs. 4/4/9 ${s.computed} (${Math.round(s.deltaPct * 100)}%)`);
    }
  } else {
    console.log(`[mcd] ✓ todos os itens dentro de 15% do 4/4/9.`);
  }

  const prisma = new PrismaClient();
  try {
    const ex = await existingIds(prisma, valid.map((v) => v.id));
    console.log(`[mcd] INSERT: ${valid.filter((v) => !ex.has(v.id)).length} | UPDATE: ${valid.filter((v) => ex.has(v.id)).length}`);
    console.log(`[mcd] amostra:`);
    for (const v of valid.slice(0, 8)) {
      console.log(`[mcd]   ${v.id} :: ${v.data.name} — ${v.data.caloriesKcal}kcal P${v.data.proteinG}/C${v.data.carbsG}/G${v.data.fatG}`);
    }

    if (opts.dryRun) {
      console.log(`[mcd] DRY-RUN — nada escrito. Rode com --commit para gravar.`);
      return;
    }

    console.log(`[mcd] COMMIT — gravando ${valid.length} itens (global, verified=true)...`);
    let done = 0;
    for (const v of valid) {
      await prisma.food.upsert({
        where: { id: v.id },
        update: { ...v.data },
        create: { id: v.id, ...v.data },
      });
      done++;
    }
    console.log(`[mcd] OK — ${done} itens McDonald's gravados.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Erro fatal:", e);
  process.exit(1);
});
