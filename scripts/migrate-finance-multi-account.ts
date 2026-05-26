/**
 * Data migration: backfill multi-account
 *
 * Para cada usuário:
 *   1. Garante uma BankAccount default chamada "Carteira" (se não tiver nenhuma).
 *   2. Atualiza Transaction.bankAccountId = wallet.id para todas as transações sem bankAccountId.
 *   3. Cria categoria "Transferência" (per-user) se não existir.
 *   4. Recalcula BankAccount.balance somando initialBalance + transactions.
 *
 * Idempotente. Pode ser re-executado sem efeito colateral.
 *
 * Uso:
 *   npx tsx scripts/migrate-finance-multi-account.ts          # dry-run
 *   npx tsx scripts/migrate-finance-multi-account.ts --apply  # executa
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");

async function main() {
  console.log(`Modo: ${APPLY ? "APPLY" : "DRY-RUN"}\n`);

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      _count: { select: { transactions: true, bankAccounts: true } },
    },
  });
  console.log(`Total de users: ${users.length}`);

  let walletsCreated = 0;
  let txsBackfilled = 0;
  let categoriesCreated = 0;
  let balancesRecalculated = 0;

  for (const user of users) {
    if (user._count.transactions === 0 && user._count.bankAccounts === 0) continue;

    // 1. Garante wallet default
    let wallet = await prisma.bankAccount.findFirst({
      where: { userId: user.id, isDefault: true, archived: false },
      select: { id: true, name: true, initialBalance: true },
    });

    if (!wallet) {
      // Pega qualquer conta não-archived; se não tiver, cria
      const anyAccount = await prisma.bankAccount.findFirst({
        where: { userId: user.id, archived: false },
        select: { id: true, name: true, initialBalance: true },
      });
      if (anyAccount) {
        if (APPLY) {
          await prisma.bankAccount.update({
            where: { id: anyAccount.id },
            data: { isDefault: true },
          });
        }
        wallet = anyAccount;
        console.log(`  [${user.email}] usando conta existente "${anyAccount.name}" como default`);
      } else {
        if (APPLY) {
          const created = await prisma.bankAccount.create({
            data: {
              userId: user.id,
              name: "Carteira",
              type: "checking",
              scope: "personal",
              balance: 0,
              initialBalance: 0,
              color: "#8B5CF6",
              emoji: "💰",
              isDefault: true,
            },
            select: { id: true, name: true, initialBalance: true },
          });
          wallet = created;
        } else {
          wallet = { id: "(would-create)", name: "Carteira", initialBalance: 0 };
        }
        walletsCreated++;
      }
    }

    // 2. Backfill transactions sem bankAccountId
    const orphans = await prisma.transaction.count({
      where: { userId: user.id, bankAccountId: null, type: { in: ["income", "expense"] } },
    });
    if (orphans > 0 && wallet.id !== "(would-create)") {
      if (APPLY) {
        const r = await prisma.transaction.updateMany({
          where: { userId: user.id, bankAccountId: null, type: { in: ["income", "expense"] } },
          data: { bankAccountId: wallet.id },
        });
        txsBackfilled += r.count;
      } else {
        txsBackfilled += orphans;
      }
    }

    // 3. Categoria "Transferência" (per-user)
    const transferCat = await prisma.category.findFirst({
      where: { userId: user.id, name: "Transferência" },
      select: { id: true },
    });
    if (!transferCat) {
      if (APPLY) {
        await prisma.category.create({
          data: {
            userId: user.id,
            name: "Transferência",
            emoji: "↔️",
            color: "#64748b",
            isDefault: false,
          },
        });
      }
      categoriesCreated++;
    }

    // 4. Recalcula saldo da wallet (somente em APPLY)
    if (APPLY && wallet.id !== "(would-create)") {
      const txs = await prisma.transaction.findMany({
        where: { userId: user.id, bankAccountId: wallet.id },
        select: { type: true, amount: true },
      });
      let bal = wallet.initialBalance;
      for (const t of txs) {
        if (t.type === "income") bal += t.amount;
        else if (t.type === "expense") bal -= t.amount;
      }
      // transfers que ENTRAM nessa wallet (toBankAccountId)
      const transfersIn = await prisma.transaction.findMany({
        where: { userId: user.id, type: "transfer", toBankAccountId: wallet.id },
        select: { amount: true },
      });
      for (const t of transfersIn) bal += t.amount;
      // transfers que SAEM (bankAccountId = origem) — já contabilizados acima como "expense-like"
      // Como type=transfer não é income/expense, precisa subtrair manualmente:
      const transfersOut = await prisma.transaction.findMany({
        where: { userId: user.id, type: "transfer", bankAccountId: wallet.id },
        select: { amount: true },
      });
      for (const t of transfersOut) bal -= t.amount;

      await prisma.bankAccount.update({
        where: { id: wallet.id },
        data: { balance: bal },
      });
      balancesRecalculated++;
    }
  }

  console.log("\n=== RESUMO ===");
  console.log(`Wallets criadas:                 ${walletsCreated}`);
  console.log(`Transactions backfilled:         ${txsBackfilled}`);
  console.log(`Categorias "Transferência":       ${categoriesCreated}`);
  console.log(`Saldos recalculados:             ${balancesRecalculated}`);

  if (!APPLY) {
    console.log("\n>> Para executar de fato: npx tsx scripts/migrate-finance-multi-account.ts --apply");
  } else {
    console.log("\n✅ Migration concluída.");
  }
}

main()
  .catch((e) => {
    console.error("ERRO:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
