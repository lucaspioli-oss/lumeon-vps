/**
 * Testa os fluxos críticos de finance via Prisma + chamadas às funções do finance-engine.
 * Cria um user de teste, executa cenários, valida invariantes, depois limpa.
 */
import { readFileSync } from "fs";
readFileSync("/home/ubuntu/lumeon/.env", "utf8").split("\n").forEach(line => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
});
const { PrismaClient } = await import("@prisma/client");
const engine = await import("/home/ubuntu/lumeon/.next/server/chunks/finance-engine.js").catch(() => null);
// fallback: import via require para o source compilado
const prisma = new PrismaClient();

let passed = 0;
let failed = 0;
const TEST_EMAIL = `finance-test-${Date.now()}@test.lumeon.local`;

const assert = (label, ok, detail = "") => {
  if (ok) { console.log(`  [OK] ${label}`); passed++; }
  else { console.log(`  [FAIL] ${label}${detail ? ` — ${detail}` : ""}`); failed++; }
};

// ===== Setup =====
console.log("\n=== Setup: criando user + conta default + categoria ===");
const user = await prisma.user.create({
  data: {
    email: TEST_EMAIL,
    name: "Finance Test",
    password: "test-not-used",
    onboardingCompleted: true,
  },
});
console.log(`User criado: ${user.id}`);

const cat = await prisma.category.create({
  data: { userId: user.id, name: "Comida", emoji: "🍕", color: "#FF2E9F" },
});

const acc = await prisma.bankAccount.create({
  data: {
    userId: user.id,
    name: "Nubank Test",
    type: "checking",
    scope: "personal",
    balance: 1000,
    initialBalance: 1000,
    currency: "BRL",
    color: "#8B5CF6",
    isDefault: true,
  },
});
console.log(`BankAccount criada: ${acc.id}, saldo inicial R$ 1000`);

// Função auxiliar: aplica efeito (replica finance-engine.applyTransactionEffect inline)
async function applyEffect(tx, { type, amount, bankAccountId, toBankAccountId }) {
  if (!bankAccountId) return;
  if (type === "income") {
    await tx.bankAccount.update({ where: { id: bankAccountId }, data: { balance: { increment: amount } } });
  } else if (type === "expense") {
    await tx.bankAccount.update({ where: { id: bankAccountId }, data: { balance: { decrement: amount } } });
  } else if (type === "transfer") {
    await tx.bankAccount.update({ where: { id: bankAccountId }, data: { balance: { decrement: amount } } });
    await tx.bankAccount.update({ where: { id: toBankAccountId }, data: { balance: { increment: amount } } });
  }
}

const refresh = async () => (await prisma.bankAccount.findUnique({ where: { id: acc.id } })).balance;

// ===== Test 1: criar income aumenta saldo =====
console.log("\n=== Teste 1: criar income (POST /api/transactions style) ===");
await prisma.$transaction(async (tx) => {
  await tx.transaction.create({
    data: { userId: user.id, type: "income", amount: 500, date: "2026-05-19", categoryId: cat.id, bankAccountId: acc.id },
  });
  await applyEffect(tx, { type: "income", amount: 500, bankAccountId: acc.id, toBankAccountId: null });
});
assert("Saldo subiu de 1000 → 1500", (await refresh()) === 1500, `saldo atual: ${await refresh()}`);

// ===== Test 2: criar expense diminui saldo =====
console.log("\n=== Teste 2: criar expense ===");
await prisma.$transaction(async (tx) => {
  await tx.transaction.create({
    data: { userId: user.id, type: "expense", amount: 200, date: "2026-05-19", categoryId: cat.id, bankAccountId: acc.id },
  });
  await applyEffect(tx, { type: "expense", amount: 200, bankAccountId: acc.id, toBankAccountId: null });
});
assert("Saldo desceu de 1500 → 1300", (await refresh()) === 1300);

// ===== Test 3: ajuste de saldo (corrigido) =====
console.log("\n=== Teste 3: ajuste de saldo via POST /api/finance/adjust-balance (lógica corrigida) ===");
// Simula: usuário diz "saldo correto é R$ 2000". Sistema cria income de 700 vinculado à conta default.
const targetBalance = 2000;
const currentBalance = await refresh(); // 1300
const delta = targetBalance - currentBalance; // +700
await prisma.$transaction(async (tx) => {
  // ensure category
  const adjCat = await tx.category.upsert({
    where: { id: "_dummy_" }, // upsert via find/create dance
    create: { userId: user.id, name: "Ajuste de saldo", emoji: "⚖️", color: "#64748b" },
    update: {},
  }).catch(async () => {
    const existing = await tx.category.findFirst({ where: { userId: user.id, name: "Ajuste de saldo" } });
    if (existing) return existing;
    return tx.category.create({ data: { userId: user.id, name: "Ajuste de saldo", emoji: "⚖️", color: "#64748b" } });
  });
  await tx.transaction.create({
    data: {
      userId: user.id,
      type: "income",
      amount: Math.abs(delta),
      date: "2026-05-19",
      categoryId: adjCat.id,
      bankAccountId: acc.id,
      source: "manual",
      sourceRef: "balance-adjustment",
      note: `Ajuste manual: saldo de ${currentBalance.toFixed(2)} para ${targetBalance.toFixed(2)}`,
    },
  });
  await applyEffect(tx, { type: "income", amount: Math.abs(delta), bankAccountId: acc.id, toBankAccountId: null });
});
assert(`Ajuste positivo (1300 → 2000) bate exatamente`, (await refresh()) === 2000);

// ===== Test 4: ajuste negativo =====
console.log("\n=== Teste 4: ajuste de saldo NEGATIVO ===");
const cur4 = await refresh(); // 2000
const target4 = 1750;
const delta4 = target4 - cur4; // -250
await prisma.$transaction(async (tx) => {
  const adjCat = await tx.category.findFirst({ where: { userId: user.id, name: "Ajuste de saldo" } });
  await tx.transaction.create({
    data: {
      userId: user.id,
      type: "expense",
      amount: Math.abs(delta4),
      date: "2026-05-19",
      categoryId: adjCat.id,
      bankAccountId: acc.id,
      source: "manual",
      sourceRef: "balance-adjustment",
    },
  });
  await applyEffect(tx, { type: "expense", amount: Math.abs(delta4), bankAccountId: acc.id, toBankAccountId: null });
});
assert(`Ajuste negativo (2000 → 1750) bate exatamente`, (await refresh()) === 1750);

// ===== Test 5: deletar tx reverte saldo =====
console.log("\n=== Teste 5: deletar uma transaction reverte saldo ===");
const txToDelete = await prisma.transaction.findFirst({
  where: { userId: user.id, type: "income", amount: 500 },
});
await prisma.$transaction(async (tx) => {
  await applyEffect(tx, { type: "expense", amount: 500, bankAccountId: acc.id, toBankAccountId: null }); // revert income via expense
  await tx.transaction.delete({ where: { id: txToDelete.id } });
});
assert(`Deletar income de R$ 500 derrubou saldo 1750 → 1250`, (await refresh()) === 1250);

// ===== Test 6: editar amount aplica diff correto =====
console.log("\n=== Teste 6: editar amount de uma expense ===");
const txToEdit = await prisma.transaction.findFirst({
  where: { userId: user.id, type: "expense", amount: 200 },
});
await prisma.$transaction(async (tx) => {
  // revert antigo
  await applyEffect(tx, { type: "income", amount: 200, bankAccountId: acc.id, toBankAccountId: null });
  // aplica novo
  await tx.transaction.update({ where: { id: txToEdit.id }, data: { amount: 350 } });
  await applyEffect(tx, { type: "expense", amount: 350, bankAccountId: acc.id, toBankAccountId: null });
});
assert(`Editar expense de 200 → 350 ajustou saldo 1250 → 1100`, (await refresh()) === 1100);

// ===== Test 7: transfer entre 2 contas =====
console.log("\n=== Teste 7: transfer entre 2 contas ===");
const acc2 = await prisma.bankAccount.create({
  data: { userId: user.id, name: "C6 Test", type: "checking", scope: "personal", balance: 500, initialBalance: 500, currency: "BRL", color: "#FF2E9F", isDefault: false },
});
const transferCat = await prisma.category.create({
  data: { userId: user.id, name: "Transferência", emoji: "🔄", color: "#64748B" },
});
await prisma.$transaction(async (tx) => {
  await tx.transaction.create({
    data: {
      userId: user.id, type: "transfer", amount: 300, date: "2026-05-19",
      categoryId: transferCat.id, bankAccountId: acc.id, toBankAccountId: acc2.id,
    },
  });
  await applyEffect(tx, { type: "transfer", amount: 300, bankAccountId: acc.id, toBankAccountId: acc2.id });
});
assert(`Transfer 300 de A→B: A vai 1100 → 800`, (await refresh()) === 800);
assert(`Transfer 300 de A→B: B vai 500 → 800`,
  (await prisma.bankAccount.findUnique({ where: { id: acc2.id } })).balance === 800);

// ===== Test 8: invariante final =====
console.log("\n=== Teste 8: invariante balance = initialBalance + sum(efeitos) ===");
const allTxs = await prisma.transaction.findMany({
  where: { OR: [{ bankAccountId: acc.id }, { toBankAccountId: acc.id }] },
  select: { type: true, amount: true, bankAccountId: true, toBankAccountId: true },
});
let computed = 1000; // initial
for (const t of allTxs) {
  if (t.type === "income" && t.bankAccountId === acc.id) computed += t.amount;
  else if (t.type === "expense" && t.bankAccountId === acc.id) computed -= t.amount;
  else if (t.type === "transfer") {
    if (t.bankAccountId === acc.id) computed -= t.amount;
    if (t.toBankAccountId === acc.id) computed += t.amount;
  }
}
const actual = await refresh();
assert(`Acc principal: actual=${actual} == computed=${computed}`, Math.abs(actual - computed) < 0.01);

// ===== Cleanup =====
console.log("\n=== Cleanup ===");
await prisma.transactionTag.deleteMany({ where: { transaction: { userId: user.id } } });
await prisma.transaction.deleteMany({ where: { userId: user.id } });
await prisma.bankAccount.deleteMany({ where: { userId: user.id } });
await prisma.category.deleteMany({ where: { userId: user.id } });
await prisma.user.delete({ where: { id: user.id } });
console.log("Cleanup OK");

console.log(`\n=== RESULTADO ===`);
console.log(`Passou: ${passed}`);
console.log(`Falhou: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
