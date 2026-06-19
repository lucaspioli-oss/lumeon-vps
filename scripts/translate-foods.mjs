#!/usr/bin/env node
// ===========================================================================
// translate-foods.mjs — traduzir nomes do catálogo Food para EN + ES.
//
// Fases 2 e 3 do plano i18n (docs/i18n-data-plan.md, Bloco A). O modelo Food
// tem 3 colunas de nome (namePt / nameEn / nameEs, nullable, criadas na Fase 1).
// Este script preenche as colunas que faltam via OpenAI, conforme a DIREÇÃO da
// fonte (algumas chegam em PT nativo, outras em EN nativo).
//
// Fontes (por prefixo de id) e direção:
//   taco  — TACO (id `taco:<code>`),  pt2enes: namePt → nameEn + nameEs.
//   usda  — USDA (id `usda:<fdcId>`), en2ptes: nameEn → namePt + nameEs.
//
// Seleção (idempotente): id LIKE '<prefixo>:%' AND <campo-pendente> IS NULL,
//   onde o campo-pendente é nameEn (taco) ou nameEs (usda) — o que ainda falta.
//   Reexecutar só pega o que resta → seguro retomar.
//
// Tradução: lotes de ~40 nomes por chamada (gpt-4o-mini, JSON in/out),
//   com glossário de consistência p/ termos culinários da TACO e
//   preservação do estilo "Substantivo, qualificador" ("Rice, white, cooked").
//
// Segurança:
//   - DRY-RUN é o DEFAULT: NÃO escreve nada; traduz e imprime amostra trilíngue.
//   - --commit grava nameEn/nameEs por id (prisma.food.update).
//
// Uso:
//   node scripts/translate-foods.mjs [--source=taco] [--commit] [--limit=N]
//     [--batch-size=40] [--model=gpt-4o-mini]
// ===========================================================================

import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");

// ---- env: o Prisma client NÃO auto-carrega .env em runtime (só a CLI). ----
function loadEnv() {
  const need = !process.env.DATABASE_URL || !process.env.OPENAI_API_KEY;
  if (!need) return;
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
    /* sem .env → DATABASE_URL / OPENAI_API_KEY precisam vir do ambiente */
  }
}

// ---- args ----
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

// Config por fonte: prefixo de id (idempotência) + DIREÇÃO da tradução.
//   pt2enes — fonte em português (TACO): namePt → nameEn + nameEs.
//   en2ptes — fonte em inglês nativo (USDA): nameEn → namePt + nameEs.
const SOURCE_CONFIG = {
  taco: { prefix: "taco:", direction: "pt2enes" },
  usda: { prefix: "usda:", direction: "en2ptes" },
};

// ---- glossário de consistência (qualificadores culinários) ----
// Travado p/ que "cozido"/"cooked" não vire ora uma coisa ora outra entre lotes.
const GLOSSARY = [
  ["cru", "raw", "crudo"],
  ["cozido", "cooked", "cocido"],
  ["grelhado", "grilled", "a la parrilla"],
  ["assado", "roasted", "asado"],
  ["frito", "fried", "frito"],
  ["refogado", "sautéed", "salteado"],
  ["à milanesa", "breaded", "empanado"],
];

// PT→EN/ES (TACO) e EN→PT/ES (USDA): mesmas triplas, chaveadas pela direção.
const GLOSSARY_BLOCK_PT = GLOSSARY.map(([pt, en, es]) => `- "${pt}" → EN: "${en}" | ES: "${es}"`).join("\n");
const GLOSSARY_BLOCK_EN = GLOSSARY.map(([pt, en, es]) => `- "${en}" → PT: "${pt}" | ES: "${es}"`).join("\n");

// ---- prompt EN→PT/ES (fonte USDA, inglês nativo) ----
const SYSTEM_PROMPT_EN2PTES = `Você é um tradutor especializado em NOMES DE ALIMENTOS do catálogo USDA FoodData Central (composição de alimentos dos EUA, estilo nutricional, em inglês). Traduza cada nome do inglês (en) para português do Brasil (pt) e espanhol (es).

REGRAS DE ESTILO (obrigatórias):
1. Mantenha EXATAMENTE o estilo "Substantivo, qualificador, qualificador" separado por vírgulas. Ex.: "Rice, white, long-grain, cooked" → pt: "Arroz, branco, grão longo, cozido"; es: "Arroz, blanco, grano largo, cocido".
2. Preserve a MESMA ordem e o MESMO número de segmentos separados por vírgula sempre que possível.
3. Use o termo culinário/nutricional CORRETO (não tradução literal): "chicken" → "frango"/"pollo"; "beans" → "feijão"/"frijoles"; "liver" → "fígado"/"hígado"; "beef" → "carne bovina"/"carne de res".
4. Não acrescente nem remova informação (nada de marcas extras, calorias ou observações). Apenas traduza o nome.
5. Capitalize apenas a primeira letra do primeiro segmento, salvo nomes próprios.
6. MARCAS e NOMES PRÓPRIOS: preserve VERBATIM (não traduza nem reescreva) marcas comerciais, redes e nomes próprios — ex.: "APPLEBEE'S", "BENECOL", "Pillsbury", "Kraft Foods", "DENNY'S". Traduza apenas os descritores genéricos ao redor (ex.: "APPLEBEE'S, fish, hand battered" → pt: "APPLEBEE'S, peixe, à milanesa"; es: "APPLEBEE'S, pescado, empanado").
7. ALIMENTOS REGIONAIS dos EUA sem equivalente consagrado em PT/ES: MANTENHA o nome original em inglês em vez de inventar (ex.: "grits", "collards", "hush puppies").
8. CONCORDÂNCIA: no português e no espanhol, flexione gênero e número dos qualificadores conforme o substantivo (ex.: en "cooked" → pt "cozido/cozida", es "cocido/cocida"; en "roasted" → pt "assado/assada", es "asado/asada"; en "raw" plural → pt "crus/cruas").

GLOSSÁRIO OBRIGATÓRIO (use estes equivalentes p/ consistência entre itens; flexione gênero/número conforme a regra 8):
${GLOSSARY_BLOCK_EN}

SAÍDA: responda ESTRITAMENTE em JSON no formato:
{"translations":[{"id":"<id recebido>","pt":"<tradução português>","es":"<tradução espanhol>"}]}
Inclua TODOS os ids recebidos, na mesma quantidade. Sem comentários, sem texto fora do JSON.`;

// ---- prompt PT→EN/ES (fonte TACO, português nativo) ----
const SYSTEM_PROMPT_PT2ENES = `Você é um tradutor especializado em NOMES DE ALIMENTOS da tabela TACO (composição de alimentos brasileira, estilo nutricional). Traduza cada nome do português (pt) para inglês (en) e espanhol (es).

REGRAS DE ESTILO (obrigatórias):
1. Mantenha EXATAMENTE o estilo TACO "Substantivo, qualificador, qualificador" separado por vírgulas. Ex.: "Arroz, integral, cozido" → en: "Rice, brown, cooked"; es: "Arroz, integral, cocido".
2. Preserve a MESMA ordem e o MESMO número de segmentos separados por vírgula do original sempre que possível.
3. Use o termo culinário/nutricional CORRETO (não tradução literal): "frango" → "chicken"/"pollo"; "feijão" → "beans"/"frijoles"; "fígado" → "liver"/"hígado"; "carne, bovina" → "beef"/"carne de res".
4. Não acrescente nem remova informação (nada de marcas, calorias ou observações). Apenas traduza o nome.
5. Capitalize apenas a primeira letra do primeiro segmento (estilo TACO), salvo nomes próprios.
6. ALIMENTOS/HORTALIÇAS REGIONAIS BRASILEIROS: se o substantivo for um alimento típico do Brasil sem equivalente consagrado em EN/ES, MANTENHA o nome em português — NUNCA o substitua por um topônimo/nome próprio homônimo. Ex.: "Catalonha" é uma hortaliça (tipo de almeirão), NÃO a região da Espanha → en: "Catalonha"; es: "Catalonha". O mesmo vale p/ "caruru", "jiló", "maxixe", "taioba" etc.
7. CONCORDÂNCIA: no espanhol, flexione gênero e número dos qualificadores conforme o substantivo (ex.: "refogada" → "salteada"; "assada" → "asada"; "cozidas" → "cocidas"). O glossário dá a forma-base; ajuste a concordância.

GLOSSÁRIO OBRIGATÓRIO (use estes equivalentes p/ consistência entre itens; flexione gênero/número conforme a regra 7):
${GLOSSARY_BLOCK_PT}

SAÍDA: responda ESTRITAMENTE em JSON no formato:
{"translations":[{"id":"<id recebido>","en":"<tradução inglês>","es":"<tradução espanhol>"}]}
Inclua TODOS os ids recebidos, na mesma quantidade. Sem comentários, sem texto fora do JSON.`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Traduz um lote via OpenAI Chat Completions (JSON in/out) com backoff em 429/5xx.
async function translateBatch(batch, { apiKey, model, direction }) {
  const isEn = direction === "en2ptes"; // fonte inglês (USDA) → pt+es
  const systemPrompt = isEn ? SYSTEM_PROMPT_EN2PTES : SYSTEM_PROMPT_PT2ENES;
  const payload = batch.map((b) =>
    isEn ? { id: b.id, en: b.nameEn ?? b.name } : { id: b.id, pt: b.namePt ?? b.name }
  );
  const userInstr = isEn
    ? "Traduza os seguintes alimentos (campo en) para português (pt) e espanhol (es). Retorne o JSON especificado, com os MESMOS ids:\n\n"
    : "Traduza os seguintes alimentos (campo pt). Retorne o JSON especificado, com os MESMOS ids:\n\n";
  const body = {
    model,
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userInstr + JSON.stringify(payload) },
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
        const list = Array.isArray(parsed?.translations) ? parsed.translations : [];
        const byId = new Map();
        for (const t of list) {
          const id = typeof t?.id === "string" ? t.id : null;
          if (!id) continue;
          const es = typeof t?.es === "string" ? t.es.trim() : "";
          if (isEn) {
            // EN→PT/ES: grava namePt + nameEs
            const pt = typeof t?.pt === "string" ? t.pt.trim() : "";
            if (pt && es) byId.set(id, { namePt: pt, nameEs: es });
          } else {
            // PT→EN/ES: grava nameEn + nameEs
            const en = typeof t?.en === "string" ? t.en.trim() : "";
            if (en && es) byId.set(id, { nameEn: en, nameEs: es });
          }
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
      // erro não-transitório (parse / 4xx) → não adianta repetir
      if (lastErr.startsWith("http_4") || lastErr === "json_parse_failed") throw e;
    }
    if (attempt < maxAttempts) {
      const backoff = 5000 * attempt; // 5s, 10s, 15s
      console.warn(`[translate] lote falhou (${lastErr}); backoff ${backoff / 1000}s...`);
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
  const source = opts.source ?? "taco";
  const cfg = SOURCE_CONFIG[source];
  if (!cfg) {
    console.error(`[translate] fonte desconhecida: ${source}. Use --source=taco ou --source=usda.`);
    process.exit(1);
  }
  const { prefix, direction } = cfg;
  const isEn = direction === "en2ptes"; // fonte inglês (USDA) → preenche namePt+nameEs
  const batchSize = Math.min(Math.max(parseInt(opts["batch-size"] ?? "40", 10) || 40, 1), 100);
  const model = opts.model ?? "gpt-4o-mini";
  const limit = opts.limit ? Math.max(parseInt(opts.limit, 10) || 0, 0) : 0;

  loadEnv();
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL ausente (nem no ambiente nem no .env). Abortando.");
    process.exit(1);
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("OPENAI_API_KEY ausente (nem no ambiente nem no .env). Abortando.");
    process.exit(1);
  }

  // Campo-alvo que marca "ainda não traduzido" (idempotência):
  //   pt2enes (TACO)  → nameEn IS NULL (o que falta é EN/ES)
  //   en2ptes (USDA)  → nameEs IS NULL (nameEn já é nativo; falta PT/ES)
  const pendingField = isEn ? "nameEs" : "nameEn";

  console.log(
    `=== translate-foods :: source=${source} (${prefix}%, ${direction}) :: ${opts.dryRun ? "DRY-RUN" : "COMMIT"} ` +
      `:: model=${model} :: batch=${batchSize}${limit ? ` :: limit=${limit}` : ""} ===`
  );

  const prisma = new PrismaClient();
  try {
    // Seleção idempotente: só o que ainda não foi traduzido (pendingField IS NULL).
    const pending = await prisma.food.findMany({
      where: { id: { startsWith: prefix }, [pendingField]: null },
      select: { id: true, name: true, namePt: true, nameEn: true },
      orderBy: { id: "asc" },
      ...(limit ? { take: limit } : {}),
    });
    console.log(`[translate] pendentes (${pendingField} IS NULL): ${pending.length}`);
    if (pending.length === 0) {
      console.log("[translate] nada a fazer — tudo já traduzido para esta fonte.");
      return;
    }

    const batches = chunk(pending, batchSize);
    const results = []; // { id, pt, en, es } — visão trilíngue p/ revisão
    const missing = []; // ids sem tradução válida
    let written = 0;

    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      const byId = await translateBatch(batch, { apiKey, model, direction });
      let okInBatch = 0;
      for (const f of batch) {
        const t = byId.get(f.id); // { namePt, nameEs } ou { nameEn, nameEs }
        if (!t) {
          missing.push(f.id);
          continue;
        }
        // Monta a visão trilíngue (fonte + alvos), seja qual for a direção.
        results.push(
          isEn
            ? { id: f.id, pt: t.namePt, en: f.nameEn ?? f.name, es: t.nameEs }
            : { id: f.id, pt: f.namePt ?? f.name, en: t.nameEn, es: t.nameEs }
        );
        okInBatch++;
        if (!opts.dryRun) {
          await prisma.food.update({ where: { id: f.id }, data: t });
          written++;
        }
      }
      console.log(
        `[translate] lote ${i + 1}/${batches.length}: ${okInBatch}/${batch.length} traduzidos` +
          (opts.dryRun ? "" : ` (gravados ${written})`)
      );
    }

    // Amostra trilíngue para revisão manual.
    const sample = results.slice(0, Math.min(20, results.length));
    console.log(`\n[translate] amostra trilíngue (${sample.length}):`);
    for (const s of sample) {
      console.log(`  ${s.id}`);
      console.log(`    pt: ${s.pt}`);
      console.log(`    en: ${s.en}`);
      console.log(`    es: ${s.es}`);
    }

    console.log(
      `\n[translate] resumo: selecionados=${pending.length} | traduzidos=${results.length} | ` +
        `sem_tradução=${missing.length}` +
        (opts.dryRun ? " | DRY-RUN (nada gravado)" : ` | gravados=${written}`)
    );
    if (missing.length) {
      console.warn(`[translate] ids sem tradução (re-rode p/ tentar de novo): ${missing.slice(0, 20).join(", ")}${missing.length > 20 ? " ..." : ""}`);
    }
    if (opts.dryRun) {
      console.log("[translate] DRY-RUN — rode com --commit para gravar nameEn/nameEs.");
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Erro fatal:", e);
  process.exit(1);
});
