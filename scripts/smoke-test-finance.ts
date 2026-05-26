/**
 * Smoke test pós-migration de finanças.
 *
 * Valida:
 *   1. Todo user com transações tem ao menos 1 BankAccount default.
 *   2. Toda Transaction (income/expense) tem bankAccountId preenchido (após migration).
 *   3. Categoria "Transferência" existe pra todos os users com >= 1 conta.
 *   4. Soma das BankAccount.balance bate com soma de transações por user (sample).
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("\n=== SMOKE TEST: Multi-account migration ===\n");

  // 1. Users com transações precisam ter pelo menos 1 conta
  const usersWithTxButNoAccount = await prisma.$queryRaw<{ id: string; email: string; tx_count: bigint }[]>`
    SELECT u.id, u.email, COUNT(t.id) as tx_count
    FROM "User" u
    INNER JOIN "Transaction" t ON t."userId" = u.id
    LEFT JOIN "BankAccount" b ON b."userId" = u.id AND b."archived" = false
    WHERE b.id IS NULL
    GROUP BY u.id, u.email
    LIMIT 10
  `;
  if (usersWithTxButNoAccount.length === 0) {
    console.log("✅ Todo user com transação tem pelo menos 1 BankAccount ativa.");
  } else {
    console.log(`❌ ${usersWithTxButNoAccount.length} users com transações mas sem conta:`);
    for (const u of usersWithTxButNoAccount.slice(0, 5)) console.log(`   - ${u.email} (${u.tx_count} txs)`);
  }

  // 2. Transactions income/expense devem ter bankAccountId
  const orphanTx = await prisma.transaction.count({
    where: { type: { in: ["income", "expense"] }, bankAccountId: null },
  });
  if (orphanTx === 0) {
    console.log("✅ Todas as Transactions income/expense têm bankAccountId.");
  } else {
    console.log(`⚠️  ${orphanTx} transações income/expense sem bankAccountId (legado pré-migration).`);
  }

  // 3. Categoria "Transferência" presente
  const usersWithoutTransferCat = await prisma.$queryRaw<{ id: string; email: string }[]>`
    SELECT u.id, u.email
    FROM "User" u
    INNER JOIN "BankAccount" b ON b."userId" = u.id
    WHERE NOT EXISTS (
      SELECT 1 FROM "Category" c WHERE c."userId" = u.id AND c.name = 'Transferência'
    )
    LIMIT 5
  `;
  if (usersWithoutTransferCat.length === 0) {
    console.log("✅ Todo user com conta tem categoria 'Transferência'.");
  } else {
    console.log(`❌ ${usersWithoutTransferCat.length} users com conta mas sem categoria 'Transferência'.`);
  }

  // 4. Reconciliação de saldo (sample 10 contas aleatórias)
  const sample = await prisma.bankAccount.findMany({
    where: { archived: false },
    take: 10,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      balance: true,
      initialBalance: true,
      userId: true,
      user: { select: { email: true } },
    },
  });

  let mismatches = 0;
  for (const a of sample) {
    const txs = await prisma.transaction.findMany({
      where: {
        userId: a.userId,
        OR: [{ bankAccountId: a.id }, { toBankAccountId: a.id }],
      },
      select: { type: true, amount: true, bankAccountId: true, toBankAccountId: true },
    });
    let computed = a.initialBalance;
    for (const t of txs) {
      if (t.type === "income" && t.bankAccountId === a.id) computed += t.amount;
      else if (t.type === "expense" && t.bankAccountId === a.id) computed -= t.amount;
      else if (t.type === "transfer") {
        if (t.bankAccountId === a.id) computed -= t.amount;
        if (t.toBankAccountId === a.id) computed += t.amount;
      }
    }
    const delta = Math.abs(a.balance - computed);
    if (delta > 0.01) {
      mismatches++;
      console.log(
        `⚠️  Saldo inconsistente: ${a.user.email} / ${a.name}: stored=${a.balance.toFixed(2)} vs computed=${computed.toFixed(2)} (delta=${delta.toFixed(2)})`,
      );
    }
  }
  if (mismatches === 0) {
    console.log(`✅ ${sample.length} contas amostradas têm saldo consistente.`);
  }

  // 5. Schema check: campos novos existem
  console.log("\n=== Schema check ===");
  const sampleTx = await prisma.transaction.findFirst({ select: { toBankAccountId: true } });
  console.log(`✅ Transaction.toBankAccountId: ${sampleTx === null ? "(nenhuma transaction ainda)" : "campo OK"}`);
  const sampleAcc = await prisma.bankAccount.findFirst({ select: { scope: true } });
  console.log(`✅ BankAccount.scope: ${sampleAcc?.scope ?? "(no rows)"}`);
  const sampleCard = await prisma.creditCard.findFirst({ select: { scope: true } });
  console.log(`✅ CreditCard.scope: ${sampleCard?.scope ?? "(nenhum cartão ainda)"}`);
  const sampleSettings = await prisma.settings.findFirst({ select: { showBusinessFinances: true } });
  console.log(`✅ Settings.showBusinessFinances: ${sampleSettings?.showBusinessFinances ?? false}`);
  const sampleRec = await prisma.recurringTransaction.findFirst({ select: { bankAccountId: true, scope: true } });
  console.log(`✅ RecurringTransaction.bankAccountId/scope: ${sampleRec ? "OK" : "(no rows yet)"}`);

  console.log("\n=== FIM ===\n");
}

main()
  .catch((e) => {
    console.error("ERRO:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
