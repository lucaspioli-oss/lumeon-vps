/**
 * Smoke test de integridade da aba /finance.
 *
 * Verifica invariantes:
 *  1. BankAccount.balance == initialBalance + (income+transferIn - expense-transferOut)
 *  2. Toda transaction income/expense criada via /api/transactions tem bankAccountId
 *     (tx legadas sem account = OK, mas contam para diagnóstico)
 *  3. Cada transfer tem bankAccountId E toBankAccountId, e são diferentes
 *  4. Categorias com isDefault=true existem
 *  5. Goals: currentAmount <= targetAmount quando status=completed
 *  6. Budgets ativos têm startMonth válido
 *  7. RecurringTransaction.lastGenerated não é futuro
 */
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
readFileSync(join(__dirname, "../.env"), "utf8").split("\n").forEach(line => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
});

const { PrismaClient } = await import("@prisma/client");
const prisma = new PrismaClient();

const USER_EMAIL = "lucas.pioli@gmail.com";

const user = await prisma.user.findUnique({ where: { email: USER_EMAIL }, select: { id: true, name: true } });
if (!user) {
  console.error(`Usuário ${USER_EMAIL} não encontrado.`);
  process.exit(1);
}
const userId = user.id;
console.log(`\n=== Audit de integridade finance para ${user.name} (${userId}) ===\n`);

let issues = 0;
const log = (label, status, detail = "") => {
  const icon = status === "OK" ? "[OK]" : status === "WARN" ? "[WARN]" : "[FAIL]";
  console.log(`${icon} ${label}${detail ? ` — ${detail}` : ""}`);
  if (status === "FAIL") issues++;
};

// === 1. BankAccount balance integrity ===
const accounts = await prisma.bankAccount.findMany({ where: { userId, archived: false } });
console.log(`\n--- 1. BankAccount balance check (${accounts.length} contas) ---`);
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
    log(`${acc.emoji ?? "💰"} ${acc.name}`, "FAIL",
      `balance=${acc.balance.toFixed(2)} mas deveria ser ${computed.toFixed(2)} (drift R$ ${drift.toFixed(2)})`);
  } else {
    log(`${acc.emoji ?? "💰"} ${acc.name}`, "OK",
      `balance ${acc.balance.toFixed(2)} confere (${txs.length} txs)`);
  }
}

// === 2. Income/expense sem bankAccountId ===
console.log(`\n--- 2. Transactions órfãs (sem bankAccountId) ---`);
const orphan = await prisma.transaction.count({
  where: { userId, type: { in: ["income", "expense"] }, bankAccountId: null },
});
if (orphan === 0) log("Nenhuma transação income/expense órfã", "OK");
else log(`${orphan} transactions income/expense sem bankAccountId`, "WARN",
  "legado — saldo dessas não é refletido em BankAccount.balance");

// === 3. Transfers ===
console.log(`\n--- 3. Transfers ---`);
const transfers = await prisma.transaction.findMany({
  where: { userId, type: "transfer" },
  select: { id: true, bankAccountId: true, toBankAccountId: true },
});
let badTransfers = 0;
for (const t of transfers) {
  if (!t.bankAccountId || !t.toBankAccountId) { badTransfers++; continue; }
  if (t.bankAccountId === t.toBankAccountId) { badTransfers++; continue; }
}
if (badTransfers === 0) log(`Todas ${transfers.length} transfers OK`, "OK");
else log(`${badTransfers}/${transfers.length} transfers com origem/destino faltando ou iguais`, "FAIL");

// === 4. Categorias ===
console.log(`\n--- 4. Categorias ---`);
const cats = await prisma.category.count({ where: { userId } });
const defaults = await prisma.category.count({ where: { userId, isDefault: true } });
log(`${cats} categorias (${defaults} default)`, defaults >= 5 ? "OK" : "WARN",
  defaults < 5 ? "esperado >= 5 categorias default" : "");

// === 5. Goals ===
console.log(`\n--- 5. Goals ---`);
const goals = await prisma.financialGoal.findMany({ where: { userId } });
let goalBugs = 0;
for (const g of goals) {
  if (g.status === "completed" && g.currentAmount < g.targetAmount - 0.01) {
    log(`Goal "${g.title}" completed mas currentAmount(${g.currentAmount}) < target(${g.targetAmount})`, "WARN");
    goalBugs++;
  }
  if (g.currentAmount > g.targetAmount + 0.01) {
    log(`Goal "${g.title}" currentAmount(${g.currentAmount}) > target(${g.targetAmount}) — clamp falhou`, "WARN");
    goalBugs++;
  }
}
if (goalBugs === 0) log(`${goals.length} goals consistentes`, "OK");

// === 6. Budgets ===
console.log(`\n--- 6. Budgets ---`);
const budgets = await prisma.budget.findMany({ where: { userId, active: true } });
let budgetBugs = 0;
for (const b of budgets) {
  if (!/^\d{4}-\d{2}$/.test(b.startMonth)) { budgetBugs++; log(`Budget ${b.id} startMonth inválido: ${b.startMonth}`, "FAIL"); }
  if (b.amount <= 0) { budgetBugs++; log(`Budget ${b.id} amount <= 0`, "FAIL"); }
}
if (budgetBugs === 0) log(`${budgets.length} budgets ativos OK`, "OK");

// === 7. Recurring ===
console.log(`\n--- 7. RecurringTransaction ---`);
const today = new Date().toISOString().slice(0, 7);
const recs = await prisma.recurringTransaction.findMany({ where: { userId } });
let recBugs = 0;
for (const r of recs) {
  if (r.lastGenerated && r.lastGenerated > today) {
    recBugs++;
    log(`Recurring ${r.id} lastGenerated=${r.lastGenerated} no futuro`, "FAIL");
  }
}
if (recBugs === 0) log(`${recs.length} recorrências OK`, "OK");

// === 8. CreditCard invoices ===
console.log(`\n--- 8. Credit card invoices ---`);
const invoices = await prisma.creditCardInvoice.findMany({
  where: { creditCard: { userId } },
  select: { id: true, paid: true, paidAmount: true, totalAmount: true, monthYear: true },
});
let invBugs = 0;
for (const inv of invoices) {
  if (inv.paid && inv.paidAmount < inv.totalAmount - 0.01) {
    log(`Invoice ${inv.monthYear} marcada paid=true mas paidAmount(${inv.paidAmount}) < total(${inv.totalAmount})`, "WARN");
    invBugs++;
  }
}
if (invBugs === 0) log(`${invoices.length} invoices OK`, "OK");

// === Summary ===
console.log(`\n=== Resumo ===`);
console.log(`Issues bloqueantes: ${issues}`);

await prisma.$disconnect();
process.exit(0);
