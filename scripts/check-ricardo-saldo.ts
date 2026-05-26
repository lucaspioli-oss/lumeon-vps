import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const userId = "cmo0ncopm0o21hni4xpyqru5z"; // Ricardo Silva

async function main() {
  const transactions = await prisma.transaction.findMany({
    where: { userId },
    orderBy: { date: "desc" },
    select: {
      id: true,
      date: true,
      amount: true,
      type: true,
      source: true,
      note: true,
      createdAt: true,
    },
  });

  console.log(`Total transactions: ${transactions.length}`);
  console.log(JSON.stringify(transactions, null, 2));

  const bankAccounts = await prisma.bankAccount.findMany({
    where: { userId },
  });
  console.log(`\nBank accounts: ${bankAccounts.length}`);
  console.log(JSON.stringify(bankAccounts, null, 2));
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
