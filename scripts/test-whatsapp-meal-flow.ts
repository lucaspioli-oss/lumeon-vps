/* eslint-disable no-console */
/**
 * Simulates the WhatsApp meal flow end-to-end (without DB writes).
 * Mimics what classifier (nano) would extract, then verifies execMeal
 * re-estimates via estimateFromText (mini + TACO).
 *
 * Run: npx tsx scripts/test-whatsapp-meal-flow.ts
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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

const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

// Realistic actions as nano would emit (caloriesKcal etc are nano's wild guesses).
interface SimulatedAction {
  userMessage: string;
  classifierAction: {
    type: "meal";
    mealType: string;
    description: string;
    quality?: string;
    caloriesKcal?: number;
    proteinG?: number;
    carbsG?: number;
    fatG?: number;
    items?: { name: string }[];
  };
  expectedKcalRange: [number, number];
}

const CASES: SimulatedAction[] = [
  {
    userMessage: "comi 1 banana prata média",
    classifierAction: {
      type: "meal",
      mealType: "snack",
      description: "1 banana prata média",
      caloriesKcal: 117, // nano's wild guess (real ~71)
      proteinG: 1.6,
      carbsG: 30.4,
      fatG: 0,
      items: [{ name: "banana prata" }],
    },
    expectedKcalRange: [60, 100],
  },
  {
    userMessage: "tomei 200ml de leite integral",
    classifierAction: {
      type: "meal",
      mealType: "breakfast",
      description: "200ml de leite integral",
      caloriesKcal: 140,
      proteinG: 7,
      carbsG: 10,
      fatG: 8,
      items: [{ name: "leite integral" }],
    },
    expectedKcalRange: [100, 140],
  },
  {
    userMessage: "no almoço comi 150g de arroz, 80g de feijão e 120g de frango grelhado",
    classifierAction: {
      type: "meal",
      mealType: "lunch",
      description: "150g de arroz, 80g de feijão preto cozido e 120g de frango grelhado",
      caloriesKcal: 700, // nano wildly over-estimates
      proteinG: 50,
      carbsG: 80,
      fatG: 12,
      items: [
        { name: "arroz" },
        { name: "feijão preto" },
        { name: "frango grelhado" },
      ],
    },
    expectedKcalRange: [400, 550],
  },
  {
    userMessage: "registra meu almoço",
    classifierAction: {
      // No description / no items — should NOT re-estimate (no food info)
      type: "meal",
      mealType: "lunch",
      description: "",
    },
    expectedKcalRange: [0, 0], // No re-estimation expected
  },
];

// Replicates the execMeal re-estimation logic (without DB write).
async function simulateExecMeal(action: SimulatedAction["classifierAction"]) {
  const { estimateFromText } = await import("@/server/meals/estimateFromText");

  let caloriesKcal = action.caloriesKcal ?? null;
  let proteinG = action.proteinG ?? null;
  let carbsG = action.carbsG ?? null;
  let fatG = action.fatG ?? null;
  let items = action.items ?? [];
  let estimateSource: string | null = caloriesKcal !== null ? "ai-text" : null;
  let reestimated = false;

  const description = action.description.trim();
  const shouldReestimate = items.length > 0 || (description.length > 8 && caloriesKcal !== null);

  if (shouldReestimate && description.length > 0) {
    const { result } = await estimateFromText(description);
    caloriesKcal = result.totals.caloriesKcal;
    proteinG = result.totals.macros.proteinG;
    carbsG = result.totals.macros.carbsG;
    fatG = result.totals.macros.fatG;
    items = result.items.map((it) => ({ name: it.name }));
    estimateSource = "ai-text";
    reestimated = true;
  }

  return { caloriesKcal, proteinG, carbsG, fatG, items, estimateSource, reestimated };
}

async function main() {
  console.log(`${BOLD}=== WhatsApp Meal Flow Simulation ===${RESET}\n`);
  let passed = 0;
  let failed = 0;

  for (const tc of CASES) {
    console.log(`${BOLD}USER:${RESET} ${tc.userMessage}`);
    console.log(
      `${DIM}  nano guess: ${tc.classifierAction.caloriesKcal ?? "—"} kcal P:${tc.classifierAction.proteinG ?? "—"} C:${tc.classifierAction.carbsG ?? "—"} F:${tc.classifierAction.fatG ?? "—"}${RESET}`,
    );

    const finalResult = await simulateExecMeal(tc.classifierAction);

    const fmt = `${finalResult.caloriesKcal ?? "—"} kcal P:${finalResult.proteinG ?? "—"} C:${finalResult.carbsG ?? "—"} F:${finalResult.fatG ?? "—"}`;
    const tag = finalResult.reestimated ? "AFTER re-estimate" : "kept as-is";
    console.log(`  ${DIM}${tag}:${RESET} ${fmt}`);

    const [lo, hi] = tc.expectedKcalRange;
    const finalKcal = finalResult.caloriesKcal ?? 0;
    let ok: boolean;
    if (lo === 0 && hi === 0) {
      // Expecting NO re-estimation
      ok = !finalResult.reestimated && finalKcal === 0;
    } else {
      ok = finalKcal >= lo && finalKcal <= hi;
    }

    if (ok) {
      console.log(`  ${GREEN}✓ PASS${RESET} (expected ${lo}–${hi})\n`);
      passed++;
    } else {
      console.log(`  ${RED}✗ FAIL${RESET} (expected ${lo}–${hi})\n`);
      failed++;
    }
  }

  console.log(`${BOLD}=== SUMMARY ===${RESET}`);
  console.log(`  ${passed}/${CASES.length} passed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
