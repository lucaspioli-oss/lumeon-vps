import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const userId = "cmo0ncopm0o21hni4xpyqru5z"; // Ricardo Silva

const APPLY = process.argv.includes("--apply");

async function snapshot(label: string) {
  const [pluggyLegacyTx, manualTx, pluggyItems, pluggyAccounts, pluggyTransactions, bankAccounts] =
    await Promise.all([
      prisma.transaction.count({ where: { userId, source: "pluggy_legacy" } }),
      prisma.transaction.count({ where: { userId, source: "manual" } }),
      prisma.pluggyItem.count({ where: { userId } }),
      prisma.pluggyAccount.count({ where: { pluggyItem: { userId } } }),
      prisma.pluggyTransaction.count({ where: { pluggyAccount: { pluggyItem: { userId } } } }),
      prisma.bankAccount.count({ where: { userId } }),
    ]);
  console.log(`\n=== ${label} ===`);
  console.log({ pluggyLegacyTx, manualTx, pluggyItems, pluggyAccounts, pluggyTransactions, bankAccounts });
}

async function main() {
  console.log(`Modo: ${APPLY ? "APPLY (vai executar)" : "DRY-RUN (não muda nada)"}`);
  console.log(`User: Ricardo Silva (${userId})`);

  await snapshot("ANTES");

  if (!APPLY) {
    console.log("\n>> Para executar: npx tsx scripts/cleanup-ricardo-pluggy.ts --apply");
    return;
  }

  console.log("\n>> Executando limpeza em transaction...");

  await prisma.$transaction(async (tx) => {
    // 1. Nullear FKs de PluggyTransaction → Transaction antes de deletar
    const nulled = await tx.pluggyTransaction.updateMany({
      where: {
        pluggyAccount: { pluggyItem: { userId } },
        transactionId: { not: null },
      },
      data: { transactionId: null },
    });
    console.log(`[1] PluggyTransaction.transactionId nullificadas: ${nulled.count}`);

    // 2. Deletar Transaction com source = pluggy_legacy
    const txDeleted = await tx.transaction.deleteMany({
      where: { userId, source: "pluggy_legacy" },
    });
    console.log(`[2] Transaction (pluggy_legacy) deletadas: ${txDeleted.count}`);

    // 3. Deletar PluggyItem (cascade: PluggyAccount, PluggyTransaction, PluggyLoan)
    const itemsDeleted = await tx.pluggyItem.deleteMany({ where: { userId } });
    console.log(`[3] PluggyItem deletados (cascade Account/Transaction/Loan): ${itemsDeleted.count}`);

    // 4. Deletar BankAccount manuais (criadas hoje como espelho Pluggy, sem transactions vinculadas)
    const banksDeleted = await tx.bankAccount.deleteMany({ where: { userId } });
    console.log(`[4] BankAccount deletadas: ${banksDeleted.count}`);
  });

  await snapshot("DEPOIS");
  console.log("\n✓ Limpeza concluída.");
}

main()
  .catch((e) => {
    console.error("ERRO:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
