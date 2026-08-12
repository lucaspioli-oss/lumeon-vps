/**
 * Segunda passada do gate de plano (auditoria 07/08/2026): rotas que usam o
 * helper `requireAuth()` em vez do preâmbulo `await auth()`.
 *
 * Troca `requireAuth()` por `requireAuthWithPlan()` SÓ dentro de handlers de
 * escrita (POST/PUT/PATCH/DELETE). GET continua com `requireAuth`.
 *
 * Uso:
 *   node scripts/apply-plan-gate-requireauth.mjs           # dry-run
 *   node scripts/apply-plan-gate-requireauth.mjs --apply
 */

import { readFileSync, writeFileSync } from "fs";

const APPLY = process.argv.includes("--apply");

const ALVOS = [
  "src/app/api/finance/alerts/[id]/ack/route.ts",
  "src/app/api/finance/bank-accounts/[id]/route.ts",
  "src/app/api/finance/budgets/[id]/route.ts",
  "src/app/api/finance/credit-cards-managed/[id]/route.ts",
  "src/app/api/finance/goals/[id]/contributions/[contribId]/route.ts",
  "src/app/api/finance/goals/[id]/route.ts",
  "src/app/api/finance/tags/[id]/route.ts",
  "src/app/api/transactions/[id]/route.ts",
  "src/app/api/recurring-transactions/route.ts",
];

let trocas = 0, arquivos = 0;

for (const file of ALVOS) {
  let src = readFileSync(file, "utf8");
  const original = src;

  const exports = [...src.matchAll(/export async function (\w+)\s*\(/g)];
  let localTrocas = 0;

  for (let i = exports.length - 1; i >= 0; i--) {
    const metodo = exports[i][1];
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(metodo)) continue;

    const inicio = exports[i].index;
    const fim = i + 1 < exports.length ? exports[i + 1].index : src.length;
    const bloco = src.slice(inicio, fim);
    if (!bloco.includes("await requireAuth()")) continue;

    const novo = bloco.replace(/await requireAuth\(\)/g, "await requireAuthWithPlan()");
    src = src.slice(0, inicio) + novo + src.slice(fim);
    localTrocas++;
  }

  if (!localTrocas) {
    console.log(`·  ${file} — nada a trocar`);
    continue;
  }

  // Import: acrescenta ao import existente de api-helpers.
  if (!src.includes("requireAuthWithPlan,") && !/\brequireAuthWithPlan\b[^(]/.test(src.split("export async")[0])) {
    src = src.replace(
      /import \{([^}]*)\} from "@\/lib\/api-helpers";/,
      // Remove espaços E a vírgula final antes de concatenar: em import
      // multilinha o último item já termina com vírgula, e só aparar o espaço
      // produzia `withValidation,, requireAuthWithPlan` — erro de parse que
      // derruba o build (ver bug_lumeon_build_blocked_double_comma).
      (_all, dentro) => `import {${dentro.replace(/[\s,]*$/, "")}, requireAuthWithPlan } from "@/lib/api-helpers";`
    );
  }

  if (src !== original) {
    arquivos++;
    trocas += localTrocas;
    console.log(`${APPLY ? "✅" : "→ "} ${file} (${localTrocas} handler${localTrocas > 1 ? "s" : ""})`);
    if (APPLY) writeFileSync(file, src);
  }
}

console.log(`\n${APPLY ? "Aplicado" : "Dry-run"}: ${trocas} handlers em ${arquivos} arquivos.`);
