/**
 * Roda audit de integridade finance para TODOS users com dados.
 * Reporta drift em BankAccount.balance e transactions órfãs.
 */
import { readFileSync } from "fs";
readFileSync("/home/ubuntu/lumeon/.env", "utf8").split("\n").forEach(line => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
});
const { PrismaClient } = await import("@prisma/client");
const prisma = new PrismaClient();

const users = await prisma.user.findMany({
  where: { OR: [{ bankAccounts: { some: {} } }, { transactions: { some: {} } }] },
  select: { id: true, email: true },
});

let driftTotal = 0;
let orphanTotal = 0;
let usersWithBugs = 0;
const driftedUsers = [];

for (const u of users) {
  const accounts = await prisma.bankAccount.findMany({ where: { userId: u.id, archived: false } });
  let userDrift = 0;
  let userDriftDetails = [];
  for (const acc of accounts) {
    const txs = await prisma.transaction.findMany({
      where: { OR: [{ bankAccountId: acc.id }, { toBankAccountId: acc.id }] },
      select: { type: true, amount: true, bankAccountId: true, toBankAccountId: true },
    });
    let computed = acc.initialBalance;
    for (const t of txs) {
      if (t.type === "income" && t.bankAccountId === acc.id) computed += t.amount;
      else if (t.type === "expense" && t.bankAccountId === acc.id) computed -= t.amount;
      else if (t.type === "transfer") {
        if (t.bankAccountId === acc.id) computed -= t.amount;
        if (t.toBankAccountId === acc.id) computed += t.amount;
      }
    }
    const drift = Math.abs(computed - acc.balance);
    if (drift > 0.01) {
      userDrift++;
      userDriftDetails.push(`  ${acc.name}: balance=${acc.balance.toFixed(2)} esperado=${computed.toFixed(2)} (drift R$ ${drift.toFixed(2)})`);
      driftTotal++;
    }
  }

  const orphan = await prisma.transaction.count({
    where: { userId: u.id, type: { in: ["income", "expense"] }, bankAccountId: null },
  });
  orphanTotal += orphan;

  if (userDrift > 0 || orphan > 0) {
    usersWithBugs++;
    console.log(`\n${u.email} (${u.id})`);
    if (userDrift > 0) {
      console.log(`  ⚠️ ${userDrift} conta(s) com drift:`);
      userDriftDetails.forEach(d => console.log(d));
      driftedUsers.push(u.email);
    }
    if (orphan > 0) console.log(`  ⚠️ ${orphan} tx income/expense sem bankAccountId`);
  }
}

console.log(`\n=== RESUMO GLOBAL ===`);
console.log(`Total users auditados: ${users.length}`);
console.log(`Users com problemas: ${usersWithBugs}`);
console.log(`Contas com drift de saldo: ${driftTotal}`);
console.log(`Transactions órfãs (sem bankAccountId): ${orphanTotal}`);

await prisma.$disconnect();
