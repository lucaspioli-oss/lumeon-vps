/* eslint-disable no-console */
/**
 * Accuracy harness for estimateFromText.
 * Compares AI estimates to reference values (TACO/USDA) per food.
 * Run: npx tsx scripts/test-meal-accuracy.ts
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

interface Reference {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

interface TestCase {
  input: string;
  expected: Reference;
  // Tolerance for kcal (±%). Macros use kcal tolerance × 1.3 (more variance).
  tolPct?: number;
}

const CASES: TestCase[] = [
  // The case the user complained about
  {
    input: "1 banana prata média",
    expected: { kcal: 80, proteinG: 1.1, carbsG: 20, fatG: 0.3 },
  },
  {
    input: "2 bananas prata médias",
    expected: { kcal: 160, proteinG: 2.2, carbsG: 40, fatG: 0.6 },
  },
  {
    input: "100g de arroz branco cozido",
    expected: { kcal: 128, proteinG: 2.5, carbsG: 28, fatG: 0.2 },
  },
  {
    input: "1 filé de frango grelhado de 120g",
    expected: { kcal: 198, proteinG: 38, carbsG: 0, fatG: 5 },
  },
  {
    input: "1 ovo cozido",
    expected: { kcal: 70, proteinG: 6, carbsG: 0.6, fatG: 5 },
  },
  {
    input: "1 maçã média",
    expected: { kcal: 70, proteinG: 0.4, carbsG: 18, fatG: 0.3 },
  },
  {
    input: "2 fatias de pão integral",
    expected: { kcal: 135, proteinG: 5, carbsG: 25, fatG: 2 },
  },
  {
    input: "100g de feijão preto cozido",
    expected: { kcal: 77, proteinG: 4.5, carbsG: 14, fatG: 0.5 },
  },
  {
    input: "200ml de leite integral",
    expected: { kcal: 120, proteinG: 6.4, carbsG: 9.4, fatG: 7 },
  },
  {
    input: "1 colher de sopa de azeite",
    expected: { kcal: 120, proteinG: 0, carbsG: 0, fatG: 14 },
  },
  {
    input: "1 fatia de queijo mussarela",
    // Fatia comercial BR ≈ 17g (sandwich slice), tabela TACO: 280 kcal P:22 C:3 F:20 por 100g
    expected: { kcal: 48, proteinG: 3.7, carbsG: 0.5, fatG: 3.4 },
  },
  {
    input: "150g de batata cozida",
    expected: { kcal: 130, proteinG: 3, carbsG: 30, fatG: 0.2 },
  },
  // Casos mais complexos
  {
    input: "1 prato de arroz com feijão e frango (150g arroz, 80g feijão, 120g frango)",
    // No Brasil arroz cozido geralmente tem óleo no preparo (~2g)
    expected: { kcal: 480, proteinG: 45, carbsG: 55, fatG: 6 },
    tolPct: 30,
  },
  {
    input: "1 xícara de café com leite sem açúcar",
    // ~200ml total: 80% leite integral (160ml) + 40ml café preto.
    expected: { kcal: 100, proteinG: 5, carbsG: 7.5, fatG: 5.6 },
    tolPct: 35,
  },
  {
    input: "1 banana nanica grande",
    // ~120g sem casca. Por 100g: 92 kcal, P:1.4 C:23.8 F:0.1 → 110kcal
    expected: { kcal: 110, proteinG: 1.7, carbsG: 28.6, fatG: 0.1 },
  },
  {
    input: "3 ovos mexidos",
    // 3 × 60g (com óleo) = 180g. Por 100g cozido: 196 kcal P:14 C:1 F:15
    expected: { kcal: 353, proteinG: 25, carbsG: 1.8, fatG: 27 },
    tolPct: 30,
  },
  {
    input: "1 sanduíche de pão integral com queijo e peito de peru",
    // 2 fatias pão (50g, ~127kcal) + 1 fatia queijo (~17g, ~48kcal) + 30g peito de peru (~30kcal) ≈ 205 kcal
    expected: { kcal: 230, proteinG: 16, carbsG: 24, fatG: 6 },
    tolPct: 35,
  },
  {
    input: "100g de macarrão cozido com 50g de molho de tomate",
    // Macarrão 100g cozido: 158 kcal. Molho 50g: ~20kcal. Total ~178.
    expected: { kcal: 180, proteinG: 6.5, carbsG: 33, fatG: 1.5 },
    tolPct: 30,
  },
];

const DEFAULT_TOL_PCT = 30;

function withinTolerance(actual: number, expected: number, tolPct: number): boolean {
  const delta = Math.abs(actual - expected);
  // Absolute floor: ≤0.5g delta on macros always passes (noise on near-zero values).
  if (delta <= 0.5) return true;
  if (expected === 0) return actual <= 2;
  const allowed = (expected * tolPct) / 100;
  return delta <= allowed;
}

function deltaStr(actual: number, expected: number): string {
  if (expected === 0) return actual === 0 ? "✓" : `+${actual.toFixed(1)}`;
  const diff = ((actual - expected) / expected) * 100;
  const sign = diff >= 0 ? "+" : "";
  return `${sign}${diff.toFixed(0)}%`;
}

function color(text: string, code: string): string {
  return `\x1b[${code}m${text}\x1b[0m`;
}

const GREEN = "32";
const RED = "31";
const YELLOW = "33";
const DIM = "2";

async function main() {
  const { estimateFromText } = await import("@/server/meals/estimateFromText");

  console.log(color(`\n=== Meal Estimate Accuracy Test (${CASES.length} cases) ===\n`, "1;36"));

  let passed = 0;
  let kcalFailed = 0;
  let macroFailed = 0;
  const failures: string[] = [];

  for (const tc of CASES) {
    const tolPct = tc.tolPct ?? DEFAULT_TOL_PCT;
    const macroTolPct = tolPct * 1.3;

    process.stdout.write(`${color("INPUT:", DIM)} ${tc.input}\n`);

    let result;
    try {
      const out = await estimateFromText(tc.input);
      result = out.result;
    } catch (e) {
      console.error(color(`  ERROR: ${e instanceof Error ? e.message : e}`, RED));
      failures.push(tc.input);
      continue;
    }

    const totals = result.totals;
    const actual = {
      kcal: totals.caloriesKcal,
      proteinG: totals.macros.proteinG,
      carbsG: totals.macros.carbsG,
      fatG: totals.macros.fatG,
    };

    const checks = {
      kcal: withinTolerance(actual.kcal, tc.expected.kcal, tolPct),
      proteinG: withinTolerance(actual.proteinG, tc.expected.proteinG, macroTolPct),
      carbsG: withinTolerance(actual.carbsG, tc.expected.carbsG, macroTolPct),
      fatG: withinTolerance(actual.fatG, tc.expected.fatG, macroTolPct),
    };

    const itemLines = result.items
      .map(
        i =>
          `    - ${i.name} (${i.estimatedPortion ?? "?"}) → ${i.caloriesKcal}kcal P:${i.macros?.proteinG ?? 0} C:${i.macros?.carbsG ?? 0} F:${i.macros?.fatG ?? 0}`,
      )
      .join("\n");
    console.log(color(itemLines, DIM));

    const fmt = (label: string, a: number, e: number, ok: boolean) =>
      `${label}: ${ok ? color(a.toString(), GREEN) : color(a.toString(), RED)} ${color(`(esperado ~${e}, ${deltaStr(a, e)})`, DIM)}`;

    console.log(
      `  ${fmt("kcal", actual.kcal, tc.expected.kcal, checks.kcal)}  ` +
        `${fmt("P", actual.proteinG, tc.expected.proteinG, checks.proteinG)}  ` +
        `${fmt("C", actual.carbsG, tc.expected.carbsG, checks.carbsG)}  ` +
        `${fmt("F", actual.fatG, tc.expected.fatG, checks.fatG)}`,
    );

    const allOk = Object.values(checks).every(Boolean);
    if (allOk) {
      passed++;
      console.log(color("  ✓ PASS\n", GREEN));
    } else {
      if (!checks.kcal) kcalFailed++;
      if (!checks.proteinG || !checks.carbsG || !checks.fatG) macroFailed++;
      failures.push(tc.input);
      console.log(color("  ✗ FAIL\n", RED));
    }
  }

  const total = CASES.length;
  const pct = ((passed / total) * 100).toFixed(0);
  console.log(color(`\n=== SUMMARY ===`, "1;36"));
  console.log(`  Pass: ${passed}/${total} (${pct}%)`);
  console.log(`  kcal failures: ${kcalFailed}`);
  console.log(`  macro failures: ${macroFailed}`);
  if (failures.length > 0) {
    console.log(color(`\n  Failed cases:`, YELLOW));
    failures.forEach(f => console.log(`    - ${f}`));
  }
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
