import { NextRequest, NextResponse } from "next/server";
import { reconcileAllAccounts } from "@/lib/finance-reconcile";

/**
 * POST /api/cron/reconcile-balances
 * GET  /api/cron/reconcile-balances
 *
 * Roda reconciliação de saldo em todas as BankAccounts ativas.
 * Auth: header `Authorization: Bearer <CRON_SECRET>` (env var).
 *
 * Idempotente — só corrige quando o delta excede 1 centavo. Cada correção
 * gera um BalanceAdjustment para auditoria.
 */
async function handle(request: NextRequest) {
  const auth = request.headers.get("authorization") || "";
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  }
  if (auth !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date().toISOString();
  try {
    const results = await reconcileAllAccounts();
    const corrected = results.filter((r) => r.corrected);
    const totalDelta = corrected.reduce((s, r) => s + Math.abs(r.delta), 0);

    return NextResponse.json({
      ok: true,
      startedAt,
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
    });
  } catch (error) {
    console.error("[cron/reconcile-balances] failed", error);
    return NextResponse.json(
      {
        ok: false,
        startedAt,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
