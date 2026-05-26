import { readFileSync } from "fs";
readFileSync("/home/ubuntu/lumeon/.env", "utf8").split("\n").forEach(line => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
});
const { PrismaClient } = await import("@prisma/client");
const prisma = new PrismaClient();

const u = await prisma.user.findUnique({ where: { email: "lucas.pioli@gmail.com" } });
console.log("Lucas userId:", u.id);
const pluggyItems = await prisma.pluggyItem.findMany({ where: { userId: u.id }, select: { id: true, status: true, connectorName: true } });
console.log("Pluggy items:", pluggyItems);
const pluggyAccounts = await prisma.pluggyAccount.findMany({
  where: { pluggyItem: { userId: u.id } },
  select: { id: true, name: true, type: true, subtype: true, balance: true },
});
console.log("Pluggy accounts:", pluggyAccounts);
const txCount = await prisma.transaction.count({ where: { userId: u.id } });
console.log("Total transactions:", txCount);
const lastTx = await prisma.transaction.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, take: 3, select: { id: true, type: true, amount: true, date: true, bankAccountId: true, note: true } });
console.log("Last 3 transactions:", lastTx);

// Other users with finance data
const usersWithAccts = await prisma.user.findMany({
  where: { bankAccounts: { some: {} } },
  select: { id: true, email: true, _count: { select: { bankAccounts: true, transactions: true } } },
  take: 10,
});
console.log("\nUsers com BankAccount:", usersWithAccts);

await prisma.$disconnect();
