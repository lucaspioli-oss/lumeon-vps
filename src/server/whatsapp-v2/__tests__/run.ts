/**
 * Runner do harness (dry-run): roda o cérebro v2 contra o contexto REAL do
 * banco, SEM gravar. Compara a classificação v2 com o que o legado fazia.
 *
 * Uso:
 *   node --env-file=.env --import tsx src/server/whatsapp-v2/__tests__/run.ts
 * Opcional: TEST_USER_ID=<id> e WHATSAPP_V2_MODEL=<modelo>.
 */

import { processMessageV2 } from "../orchestrator";
import { clearRecent, seedRecent } from "../memory";
import { CASES } from "./dataset";

const USER_ID = process.env.TEST_USER_ID || "cmltbxi63001use2le5h9dozq"; // "Talão ADM"
const TODAY = process.env.TEST_TODAY || "2026-06-17";

function fmtCalls(tcs: { name: string; args?: Record<string, unknown> }[]): string {
  if (!tcs.length) return "(nenhuma)";
  return tcs.map((t) => `${t.name}${t.args?.op ? `:${t.args.op}` : ""}`).join(", ");
}

async function main() {
  console.log(`\n🤖 Lu Brain v2 — rodada de testes (dry-run)\n   modelo: ${process.env.WHATSAPP_V2_MODEL || "gpt-4o"} · usuário: ${USER_ID} · hoje: ${TODAY}\n`);
  let pass = 0;
  const fails: string[] = [];

  const filter = process.env.TEST_FILTER;
  const cases = filter ? CASES.filter((c) => c.id.includes(filter)) : CASES;
  for (const c of cases) {
    clearRecent(USER_ID);
    if (c.seed) seedRecent(USER_ID, c.seed);
    let line: string;
    try {
      const res = await processMessageV2({
        userId: USER_ID,
        message: c.message,
        dryRun: true,
        today: TODAY,
        history: c.history,
      });
      const ok = c.check(res.toolCalls);
      if (ok) pass++; else fails.push(c.id);
      line =
        `${ok ? "✅ PASS" : "❌ FAIL"}  ${c.id}\n` +
        `        msg:     "${c.message}"\n` +
        `        tokens:  in=${res.usage.inputTokens} out=${res.usage.outputTokens} (planner)\n` +
        `        v2:      ${fmtCalls(res.toolCalls)}\n` +
        `        esperado:${c.expect}\n` +
        `        legado:  ${c.legacy}`;
    } catch (err) {
      fails.push(c.id);
      line = `💥 ERR   ${c.id}\n        ${err instanceof Error ? err.stack : String(err)}`;
    }
    console.log(line + "\n");
    await new Promise((r) => setTimeout(r, 2500)); // respeita TPM da conta
  }

  const total = cases.length;
  console.log("─".repeat(60));
  console.log(`RESULTADO: ${pass}/${total} passaram (${Math.round((pass / total) * 100)}%)`);
  if (fails.length) console.log(`Falhas: ${fails.join(", ")}`);
  console.log("─".repeat(60) + "\n");

  process.exit(fails.length ? 1 : 0);
}

main().catch((err) => {
  console.error("Erro fatal no runner:", err);
  process.exit(2);
});
