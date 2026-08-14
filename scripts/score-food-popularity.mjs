#!/usr/bin/env node
// ===========================================================================
// score-food-popularity.mjs — pontuar 1-100 o quanto cada alimento do catálogo
// é consumido no dia a dia (Brasil), gravando em `Food.popularity`.
//
// POR QUÊ: a busca não tinha como saber que "batata inglesa" é a batata padrão
// e "batata baroa" não — os dois nomes começam com "batata", empatavam em
// relevância e o desempate caía no nome mais curto (arbitrário). O histórico de
// uso real (FoodUsage) é fraco demais para servir de sinal (dezenas de linhas no
// banco inteiro), então a popularidade vem de curadoria, feita uma vez por IA.
//
// Escala gravada: 1-100. **0 = ainda não avaliado** — é isso que dá idempotência
// (a seleção é `popularity = 0`), então a gravação força o mínimo em 1.
//
// Segurança: DRY-RUN é o DEFAULT (imprime amostra ordenada, não grava nada).
//   --commit grava. Reexecutar só pega o que ainda está em 0.
//
// Uso:
//   node scripts/score-food-popularity.mjs [--source=taco] [--commit]
//     [--limit=N] [--batch-size=40] [--model=gpt-4o-mini]
// ===========================================================================

import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");

// O Prisma client não auto-carrega .env em runtime (só a CLI).
function loadEnv() {
  if (process.env.DATABASE_URL && process.env.OPENAI_API_KEY) return;
  try {
    const txt = readFileSync(resolve(repoRoot, ".env"), "utf8");
    for (const line of txt.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* env precisa vir do ambiente */
  }
}

function parseArgs(argv) {
  const opts = { commit: false, dryRun: true, source: "taco" };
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

// Fontes pontuáveis, por prefixo de id (mesma convenção do seed/tradução).
const SOURCE_PREFIX = { taco: "taco:", mcdonalds: "mcdonalds:", usda: "usda:" };

const SYSTEM_PROMPT = `Você avalia a POPULARIDADE de alimentos no dia a dia do Brasil, para ordenar os resultados de busca de um app de registro alimentar.

Para cada alimento recebido, dê uma nota inteira de 1 a 100: a probabilidade de um brasileiro comum registrar EXATAMENTE aquele alimento, naquela forma de preparo, no diário alimentar.

FAIXAS:
- 90-100: base da alimentação diária. Ex.: "Arroz, tipo 1, cozido", "Feijão, carioca, cozido", "Pão, francês", "Ovo, de galinha, inteiro, cozido", "Café, infusão", "Leite, de vaca, integral", "Banana, prata", "Frango, peito, sem pele, grelhado".
- 70-89: muito comum, semanal. Ex.: "Batata, inglesa, cozida", "Carne, bovina, patinho, grelhado", "Queijo, mussarela", "Macarrão, cozido", "Tomate, cru", "Maçã".
- 40-69: comum, mas ocasional. Ex.: "Batata, doce, cozida", "Peixe, tilápia, grelhado", "Abacate", "Iogurte, natural".
- 15-39: pouco frequente ou regional. Ex.: "Batata, baroa, cozida", "Jiló, cru", "Farinha, de mandioca, torrada".
- 1-14: raro, exótico ou pouco consumido. Ex.: "Avestruz, filé", "Jaca, crua", "Coração, de galinha, cru", vísceras em geral.

REGRAS IMPORTANTES:
1. A FORMA DE PREPARO pesa. Alimento que quase ninguém consome cru deve valer BEM MENOS na forma crua do que na cozida/grelhada/assada (ex.: "Arroz, tipo 1, cru" é bem menos registrado que "Arroz, tipo 1, cozido"; o mesmo vale para feijão, macarrão, batata, carnes). Frutas e saladas são o contrário: cru é a forma normal.
2. Julgue o hábito BRASILEIRO, não o americano.
3. Quando o nome trouxer uma variedade específica, compare com as outras variedades do mesmo alimento: a variedade padrão do país leva nota bem maior (batata inglesa > batata doce > batata baroa; arroz branco/tipo 1 > arroz integral > arroz parboilizado).
4. Não invente alimentos nem mude os nomes. Use apenas o que foi recebido.
5. USE A ESCALA INTEIRA e DIFERENCIE: notas repetidas em itens diferentes são erro. NÃO arredonde para múltiplos de 10 (prefira 83, 67, 41 a 80, 70, 40). Dois alimentos só recebem a mesma nota se forem realmente intercambiáveis em frequência.
6. Antes de pontuar, compare os itens do lote ENTRE SI: se o lote traz várias formas do mesmo alimento (cru/cozido/frito) ou várias variedades (inglesa/doce/baroa), ordene-as mentalmente e reflita essa ordem nas notas, com distância clara entre elas.

SAÍDA: responda ESTRITAMENTE em JSON no formato:
{"scores":[{"id":"<id recebido>","score":<inteiro 1-100>}]}
Inclua TODOS os ids recebidos, na mesma quantidade. Sem comentários, sem texto fora do JSON.`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function scoreBatch(batch, { apiKey, model }) {
  const payload = batch.map((f) => ({ id: f.id, nome: f.namePt ?? f.name }));
  const body = {
    model,
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content:
          "Pontue os alimentos abaixo (campo nome). Retorne o JSON especificado, com os MESMOS ids:\n\n" +
          JSON.stringify(payload),
      },
    ],
  };

  const maxAttempts = 4;
  let lastErr = "request_failed";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(90000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content ?? "";
        let parsed;
        try {
          parsed = JSON.parse(content);
        } catch {
          throw new Error("json_parse_failed");
        }
        const list = Array.isArray(parsed?.scores) ? parsed.scores : [];
        const byId = new Map();
        for (const s of list) {
          const id = typeof s?.id === "string" ? s.id : null;
          const n = Number(s?.score);
          if (!id || !Number.isFinite(n)) continue;
          byId.set(id, Math.min(100, Math.max(1, Math.round(n)))); // 0 fica reservado p/ "não avaliado"
        }
        return byId;
      }
      lastErr = `http_${res.status}`;
      if (res.status !== 429 && res.status < 500) {
        const errBody = await res.text().catch(() => "");
        throw new Error(`${lastErr}: ${errBody.slice(0, 200)}`);
      }
    } catch (e) {
      lastErr = e instanceof Error ? e.message : "request_failed";
      if (lastErr.startsWith("http_4") || lastErr === "json_parse_failed") throw e;
    }
    if (attempt < maxAttempts) {
      const backoff = 5000 * attempt;
      console.warn(`[popularity] lote falhou (${lastErr}); backoff ${backoff / 1000}s...`);
      await sleep(backoff);
    }
  }
  throw new Error(`lote esgotou tentativas: ${lastErr}`);
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const prefix = SOURCE_PREFIX[opts.source];
  if (!prefix) {
    console.error(`[popularity] fonte desconhecida: ${opts.source}. Use ${Object.keys(SOURCE_PREFIX).join(" | ")}.`);
    process.exit(1);
  }
  const batchSize = Math.min(Math.max(parseInt(opts["batch-size"] ?? "40", 10) || 40, 1), 100);
  const model = opts.model ?? "gpt-4o-mini";
  const limit = opts.limit ? Math.max(parseInt(opts.limit, 10) || 0, 0) : 0;

  loadEnv();
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL ausente. Abortando.");
    process.exit(1);
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("OPENAI_API_KEY ausente. Abortando.");
    process.exit(1);
  }

  console.log(
    `=== score-food-popularity :: source=${opts.source} (${prefix}%) :: ${opts.dryRun ? "DRY-RUN" : "COMMIT"} ` +
      `:: model=${model} :: batch=${batchSize}${limit ? ` :: limit=${limit}` : ""} ===`
  );

  const prisma = new PrismaClient();
  try {
    // Idempotente: só o que ainda está sem nota (0 = não avaliado).
    const pending = await prisma.food.findMany({
      where: { id: { startsWith: prefix }, popularity: 0 },
      select: { id: true, name: true, namePt: true },
      orderBy: { id: "asc" },
      ...(limit ? { take: limit } : {}),
    });
    console.log(`[popularity] pendentes (popularity = 0): ${pending.length}`);
    if (pending.length === 0) {
      console.log("[popularity] nada a fazer.");
      return;
    }

    const batches = chunk(pending, batchSize);
    const scored = [];
    const missing = [];
    let written = 0;

    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      const byId = await scoreBatch(batch, { apiKey, model });
      let okInBatch = 0;
      for (const f of batch) {
        const score = byId.get(f.id);
        if (score === undefined) {
          missing.push(f.id);
          continue;
        }
        scored.push({ id: f.id, nome: f.namePt ?? f.name, score });
        okInBatch++;
        if (!opts.dryRun) {
          await prisma.food.update({ where: { id: f.id }, data: { popularity: score } });
          written++;
        }
      }
      console.log(`[popularity] lote ${i + 1}/${batches.length}: ${okInBatch}/${batch.length} pontuados`);
    }

    scored.sort((a, b) => b.score - a.score);
    // --grep=texto: revisar um recorte (ex.: todas as batatas) sem abrir o banco.
    if (opts.grep) {
      const needle = opts.grep.toLowerCase();
      const hits = scored.filter((s) => s.nome.toLowerCase().includes(needle));
      console.log(`\n--- contém "${opts.grep}" (${hits.length}):`);
      hits.forEach((s) => console.log(`   ${String(s.score).padStart(3)}  ${s.nome}`));
    }
    console.log("\n--- 15 mais populares:");
    scored.slice(0, 15).forEach((s) => console.log(`   ${String(s.score).padStart(3)}  ${s.nome}`));
    console.log("--- 10 menos populares:");
    scored.slice(-10).forEach((s) => console.log(`   ${String(s.score).padStart(3)}  ${s.nome}`));
    if (missing.length) console.log(`\n⚠️  sem nota (rerodar pega de novo): ${missing.length} — ${missing.slice(0, 10).join(", ")}`);
    console.log(opts.dryRun ? "\nDRY-RUN — nada gravado. Use --commit." : `\n${written} alimento(s) atualizado(s).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
