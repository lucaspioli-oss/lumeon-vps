import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // 1) Procurar usuário Ricardo Silva
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { name: { contains: "Ricardo Silva", mode: "insensitive" } },
        { email: { contains: "ricardosilva", mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true, email: true, username: true, createdAt: true },
  });
  console.log("=== USUÁRIOS COM 'RICARDO' ===");
  console.log(JSON.stringify(users, null, 2));

  for (const u of users) {
    console.log(`\n=== Inspecionando ${u.name} (${u.id}) ===`);

    // 2) Pluggy items
    const items = await prisma.pluggyItem.findMany({
      where: { userId: u.id },
      include: {
        accounts: { select: { id: true, name: true, balance: true, type: true } },
      },
    });
    console.log(`PluggyItems: ${items.length}`);
    if (items.length > 0) {
      console.log(JSON.stringify(items, null, 2));
    }

    // 3) Transactions agregadas por source
    const txBySource = await prisma.transaction.groupBy({
      by: ["source"],
      where: { userId: u.id },
      _count: { id: true },
      _sum: { amount: true },
    });
    console.log("Transactions por source:", JSON.stringify(txBySource, null, 2));

    // 4) PluggyTransactions
    const pluggyTxCount = await prisma.pluggyTransaction.count({
      where: { pluggyAccount: { pluggyItem: { userId: u.id } } },
    });
    console.log(`PluggyTransactions ligadas: ${pluggyTxCount}`);

    // 5) Transactions com bankAccountId (vindas de pluggy)
    const txWithBank = await prisma.transaction.count({
      where: { userId: u.id, bankAccountId: { not: null } },
    });
    console.log(`Transactions com bankAccountId: ${txWithBank}`);

    // 6) Bank accounts
    const banks = await prisma.bankAccount.findMany({
      where: { userId: u.id },
      select: { id: true, name: true, balance: true, type: true, archived: true, isDefault: true, emoji: true, initialBalance: true, createdAt: true },
    });
    console.log("BankAccounts:", JSON.stringify(banks, null, 2));

    // 6b) Totais por tipo
    const sums = await prisma.transaction.groupBy({
      by: ["type"],
      where: { userId: u.id },
      _sum: { amount: true },
      _count: { id: true },
    });
    console.log("Totais por tipo:", JSON.stringify(sums, null, 2));

    // 6c) Total transactions
    const totalTx = await prisma.transaction.count({ where: { userId: u.id } });
    console.log(`Total transactions: ${totalTx}`);

    // 7) Sample 5 transactions recentes
    const recent = await prisma.transaction.findMany({
      where: { userId: u.id },
      orderBy: { date: "desc" },
      take: 8,
      select: {
        id: true,
        date: true,
        type: true,
        amount: true,
        note: true,
        source: true,
        sourceRef: true,
        bankAccountId: true,
        category: { select: { name: true } },
      },
    });
    console.log("\nÚltimas 8 transactions:");
    console.log(JSON.stringify(recent, null, 2));
  }
}

main().finally(() => prisma.$disconnect());
