/**
 * Job standalone de reconciliação de saldos.
 *
 * Uso (cron):
 *   npx tsx scripts/reconcile-balances.ts
 *
 * Recomendado rodar 1x por dia (madrugada). Não chama HTTP — fala direto
 * com o DB via Prisma. Ignora deltas menores que 1 centavo (float noise).
 *
 * Saída:
 *   {
 *     accountsScanned: 42,
 *     accountsCorrected: 2,
 *     totalAbsDelta: 3.45,
 *     corrections: [...]
 *   }
 */

import { reconcileAllAccounts } from "../src/lib/finance-reconcile";
import { prisma } from "../src/lib/db";

async function main() {
  const startedAt = new Date();
  const results = await reconcileAllAccounts();
  const corrected = results.filter((r) => r.corrected);
  const totalDelta = corrected.reduce((s, r) => s + Math.abs(r.delta), 0);

  const summary = {
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    accountsScanned: results.length,
    accountsCorrected: corrected.length,
    totalAbsDelta: +totalDelta.toFixed(2),
    corrections: corrected.map((r) => ({
      bankAccountId: r.bankAccountId,
      userId: r.userId,
      accountName: r.accountName,
      storedBalance: r.storedBalance,
      computedBalance: r.computedBalance,
      delta: r.delta,
    })),
  };

  console.log(JSON.stringify(summary, null, 2));

  await prisma.$disconnect();
  process.exit(0);
}

main().catch(async (err) => {
  console.error("[reconcile] failed:", err);
  await prisma.$disconnect();
  process.exit(1);
});
