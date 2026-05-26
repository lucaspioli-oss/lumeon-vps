/* eslint-disable no-console */
/**
 * Test harness for estimateFromText with tool calling.
 * Run: npx tsx scripts/test-meal-estimate.ts
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Load .env BEFORE importing anything that constructs the OpenAI client.
try {
  const envPath = resolve(process.cwd(), ".env");
  const raw = readFileSync(envPath, "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    const [, k, vRaw] = m;
    if (process.env[k]) continue;
    process.env[k] = vRaw.replace(/^['"]|['"]$/g, "");
  }
} catch (e) {
  console.warn("Could not load .env:", e instanceof Error ? e.message : e);
}

async function main() {
  const { estimateFromText } = await import("@/server/meals/estimateFromText");
  const { lookupNutrition } = await import("@/server/meals/lookupNutrition");

  console.log("=== DIRECT lookup_nutrition() smoke ===");
  for (const q of ["Bis", "Coca-Cola Zero", "Trento", "Negresco"]) {
    const r = await lookupNutrition(q);
    console.log(
      `lookup("${q}") →`,
      r.found
        ? `${r.matchedName} | ${r.brand ?? "?"} | per100g: ${JSON.stringify(r.per100g)}`
        : `NOT FOUND (${r.reason})`
    );
  }

  console.log("\n=== estimateFromText() E2E ===");
  const CASES = [
    "comi 100g de bis",
    "tomei uma lata de coca-cola zero 350ml",
    "comi 2 fatias de pão integral com 1 ovo mexido",
    "100g de arroz branco e 100g de feijão preto",
    "1 pacote de trento (32g)",
  ];

  for (const desc of CASES) {
    console.log(`\n--- INPUT: "${desc}"`);
    try {
      const { result, usage } = await estimateFromText(desc);
      for (const item of result.items) {
        console.log(
          `  • ${item.name} (${item.estimatedPortion ?? "?"}) → ${item.caloriesKcal} kcal | P:${item.macros?.proteinG ?? 0}g C:${item.macros?.carbsG ?? 0}g F:${item.macros?.fatG ?? 0}g`
        );
      }
      console.log(
        `  TOTAL: ${result.totals.caloriesKcal} kcal | P:${result.totals.macros.proteinG}g C:${result.totals.macros.carbsG}g F:${result.totals.macros.fatG}g`
      );
      console.log(`  quality: ${result.suggestedQuality}`);
      console.log(`  tokens in/out: ${usage.inputTokens}/${usage.outputTokens}`);
    } catch (e) {
      console.error("  ERROR:", e instanceof Error ? e.message : e);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
