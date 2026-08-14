#!/usr/bin/env node
// ===========================================================================
// fix-taco-typos.mjs — corrigir grafias erradas herdadas da tabela TACO.
//
// A TACO 4ª ed. (fonte do seed `taco:<code>`) tem erros de digitação no nome
// de alguns alimentos. Como a busca filtra por `contains` no SQL (sem fuzzy),
// um typo torna o alimento INVISÍVEL: ninguém digita "mingnon".
//
// Cada entrada corrige `name` e `namePt` (nameEn/nameEs vieram da tradução e
// já estão certos — foram gerados a partir do sentido, não da grafia).
//
// Segurança: DRY-RUN é o DEFAULT. --commit grava. Idempotente (só toca no que
// ainda contém a grafia errada).
//
// Uso: node scripts/fix-taco-typos.mjs [--commit]
// ===========================================================================

import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");

function loadEnv() {
  if (process.env.DATABASE_URL) return;
  try {
    const txt = readFileSync(resolve(repoRoot, ".env"), "utf8");
    for (const line of txt.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* DATABASE_URL precisa vir do ambiente */
  }
}

// [grafia errada, grafia correta] — comparação case-insensitive, substituição
// preservando o resto do nome. Adicionar aqui quando aparecer outro typo.
const TYPOS = [["mingnon", "mignon"]];

async function main() {
  const commit = process.argv.includes("--commit");
  loadEnv();
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL ausente. Abortando.");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    console.log(`=== fix-taco-typos :: ${commit ? "COMMIT" : "DRY-RUN"} ===`);
    let total = 0;
    for (const [wrong, right] of TYPOS) {
      const rows = await prisma.food.findMany({
        where: {
          OR: [
            { name: { contains: wrong, mode: "insensitive" } },
            { namePt: { contains: wrong, mode: "insensitive" } },
          ],
        },
        select: { id: true, name: true, namePt: true },
      });
      console.log(`\n[${wrong} → ${right}] ${rows.length} alimento(s)`);
      for (const f of rows) {
        const re = new RegExp(wrong, "gi");
        const data = {};
        if (f.name && re.test(f.name)) data.name = f.name.replace(re, right);
        if (f.namePt && new RegExp(wrong, "gi").test(f.namePt)) data.namePt = f.namePt.replace(new RegExp(wrong, "gi"), right);
        if (Object.keys(data).length === 0) continue;
        console.log(`   ${f.id}: "${f.namePt ?? f.name}" → "${data.namePt ?? data.name}"`);
        if (commit) {
          await prisma.food.update({ where: { id: f.id }, data });
          total++;
        }
      }
    }
    console.log(commit ? `\n${total} alimento(s) atualizado(s).` : "\nDRY-RUN — nada gravado. Use --commit.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
