/**
 * Reconciliação de saldos — detecta divergências entre o `balance` armazenado
 * em BankAccount e a soma reconstruída a partir de initialBalance + transactions.
 *
 * Roda em background (cron noturno) e/ou sob demanda. Quando encontra delta
 * acima do tolerance, corrige o saldo e grava um BalanceAdjustment de auditoria.
 */

import { prisma } from "@/lib/db";
import { getServerDate } from "@/lib/server-date";

export interface ReconcileResult {
  bankAccountId: string;
  userId: string;
  accountName: string;
  storedBalance: number;
  computedBalance: number;
  delta: number;
  corrected: boolean;
}

const TOLERANCE_CENTS = 0.01; // ignora diffs menores que 1 centavo (float noise)

async function reconcileOne(bankAccountId: string): Promise<ReconcileResult> {
  return prisma.$transaction(async (tx) => {
    const account = await tx.bankAccount.findUnique({
      where: { id: bankAccountId },
      select: { id: true, userId: true, name: true, balance: true, initialBalance: true, adjustmentOffset: true },
    });
    if (!account) throw new Error(`BankAccount ${bankAccountId} não encontrada`);

    const txs = await tx.transaction.findMany({
      where: {
        userId: account.userId,
        OR: [{ bankAccountId }, { toBankAccountId: bankAccountId }],
      },
      select: { type: true, amount: true, bankAccountId: true, toBankAccountId: true },
    });

    // initialBalance = valor real informado; adjustmentOffset = ajustes manuais.
    let computed = account.initialBalance + account.adjustmentOffset;
    for (const t of txs) {
      if (t.type === "income" && t.bankAccountId === bankAccountId) computed += t.amount;
      else if (t.type === "expense" && t.bankAccountId === bankAccountId) computed -= t.amount;
      else if (t.type === "transfer") {
        if (t.bankAccountId === bankAccountId) computed -= t.amount;
        if (t.toBankAccountId === bankAccountId) computed += t.amount;
      }
    }

    const delta = +(computed - account.balance).toFixed(2);
    const corrected = Math.abs(delta) > TOLERANCE_CENTS;

    if (corrected) {
      await tx.bankAccount.update({
        where: { id: bankAccountId },
        data: { balance: computed },
      });
      await tx.balanceAdjustment.create({
        data: {
          bankAccountId,
          oldBalance: account.balance,
          newBalance: computed,
          delta,
          reason: "Reconciliação automática (cron)",
          date: getServerDate(),
        },
      });
    }

    return {
      bankAccountId: account.id,
      userId: account.userId,
      accountName: account.name,
      storedBalance: account.balance,
      computedBalance: computed,
      delta,
      corrected,
    };
  });
}

/**
 * Reconcile todas as contas não-arquivadas. Retorna lista de resultados,
 * com `corrected: true` apenas naquelas que tiveram delta acima do tolerance.
 */
export async function reconcileAllAccounts(): Promise<ReconcileResult[]> {
  const accounts = await prisma.bankAccount.findMany({
    where: { archived: false },
    select: { id: true },
  });

  const results: ReconcileResult[] = [];
  for (const acc of accounts) {
    try {
      const r = await reconcileOne(acc.id);
      results.push(r);
    } catch (err) {
      // Continua mesmo com erro em uma conta — não derruba o batch
      console.error(`[reconcile] failed for ${acc.id}`, err);
    }
  }
  return results;
}

/**
 * Reconcile apenas uma conta. Util para chamadas pontuais.
 */
export async function reconcileAccount(bankAccountId: string): Promise<ReconcileResult> {
  return reconcileOne(bankAccountId);
}
