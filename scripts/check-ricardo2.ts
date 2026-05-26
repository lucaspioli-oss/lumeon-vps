import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const userId = "cmo0ncopm0o21hni4xpyqru5z";

async function main() {
  // 1) Distribuição temporal de criação das transactions pluggy_legacy
  const byCreated = await prisma.$queryRaw<Array<{ day: string; count: bigint }>>`
    SELECT DATE("createdAt")::text AS day, COUNT(*)::bigint AS count
    FROM "Transaction"
    WHERE "userId" = ${userId} AND source = 'pluggy_legacy'
    GROUP BY 1 ORDER BY 1 DESC LIMIT 20
  `;
  console.log("=== pluggy_legacy criadas em (createdAt):");
  console.log(byCreated);

  // 2) Quantos PluggyTransaction tem transactionId vs não tem
  const withLink = await prisma.pluggyTransaction.count({
    where: {
      pluggyAccount: { pluggyItem: { userId } },
      transactionId: { not: null },
    },
  });
  const withoutLink = await prisma.pluggyTransaction.count({
    where: {
      pluggyAccount: { pluggyItem: { userId } },
      transactionId: null,
    },
  });
  console.log(`\nPluggyTransaction com transactionId: ${withLink}`);
  console.log(`PluggyTransaction sem transactionId: ${withoutLink}`);

  // 3) Quantas Transaction com source pluggy_legacy têm sourceRef que existe em PluggyTransaction
  const sample = await prisma.transaction.findMany({
    where: { userId, source: "pluggy_legacy" },
    select: { sourceRef: true },
    take: 5,
  });
  console.log("\nAmostra sourceRef pluggy_legacy:", sample);
  if (sample[0]?.sourceRef) {
    const found = await prisma.pluggyTransaction.findFirst({
      where: { pluggyTransactionId: sample[0].sourceRef },
      select: { id: true, transactionId: true, pluggyTransactionId: true },
    });
    console.log("Match em PluggyTransaction:", found);
  }

  // 4) BalanceAdjustment do Ricardo
  const adjustments = await prisma.balanceAdjustment.findMany({
    where: { bankAccount: { userId } },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  console.log("\nBalanceAdjustments:", adjustments);

  // 5) Categories source
  const cats = await prisma.category.findMany({
    where: { userId },
    select: { id: true, name: true, type: true, source: true, _count: { select: { transactions: true } } },
  });
  console.log("\nCategorias:");
  console.log(cats);
}

main().finally(() => prisma.$disconnect());
