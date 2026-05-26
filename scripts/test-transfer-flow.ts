/**
 * Test E2E do fluxo de transferência via finance-engine.
 *
 * Cria 2 contas pra um user de teste, transfere, valida saldos, edita, deleta.
 */

import { PrismaClient } from "@prisma/client";
import { applyTransactionEffect, revertTransactionEffect } from "../src/lib/finance-engine";

const prisma = new PrismaClient();

const TEST_USER_EMAIL = "test-finance-e2e@lumeon.local";

async function ensureTestUser(): Promise<string> {
  let user = await prisma.user.findUnique({ where: { email: TEST_USER_EMAIL } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email: TEST_USER_EMAIL,
        name: "Test Finance E2E",
        password: "$2a$12$placeholder.hash.that.does.not.work.for.login",
      },
    });
    console.log(`✓ Test user criado: ${user.id}`);
  }
  return user.id;
}

async function cleanup(userId: string) {
  await prisma.transaction.deleteMany({ where: { userId } });
  await prisma.bankAccount.deleteMany({ where: { userId } });
  await prisma.category.deleteMany({ where: { userId } });
}

async function main() {
  const userId = await ensureTestUser();
  await cleanup(userId);

  console.log("\n=== Teste 1: Criar 2 contas ===");
  const acc1 = await prisma.bankAccount.create({
    data: { userId, name: "Nubank", type: "checking", balance: 1000, initialBalance: 1000, isDefault: true },
  });
  const acc2 = await prisma.bankAccount.create({
    data: { userId, name: "C6", type: "checking", balance: 500, initialBalance: 500 },
  });
  console.log(`✓ Nubank: R$ ${acc1.balance} | C6: R$ ${acc2.balance}`);

  console.log("\n=== Teste 2: Categoria Transferência ===");
  const transferCat = await prisma.category.create({
    data: { userId, name: "Transferência", emoji: "↔️", color: "#64748b" },
  });

  console.log("\n=== Teste 3: Criar transfer 200 Nubank → C6 ===");
  const tx = await prisma.$transaction(async (tx) => {
    const created = await tx.transaction.create({
      data: {
        userId,
        type: "transfer",
        amount: 200,
        date: "2026-04-30",
        categoryId: transferCat.id,
        bankAccountId: acc1.id,
        toBankAccountId: acc2.id,
        source: "manual",
      },
    });
    await applyTransactionEffect(tx, {
      type: "transfer",
      amount: 200,
      bankAccountId: acc1.id,
      toBankAccountId: acc2.id,
    });
    return created;
  });

  let after = await prisma.bankAccount.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  console.log(`✓ Após transfer: Nubank R$ ${after[0].balance} (esperado 800) | C6 R$ ${after[1].balance} (esperado 700)`);
  if (after[0].balance !== 800 || after[1].balance !== 700) {
    console.error("❌ Saldos errados!");
    process.exit(1);
  }

  console.log("\n=== Teste 4: Edit transfer 200 → 300 ===");
  await prisma.$transaction(async (txClient) => {
    await revertTransactionEffect(txClient, {
      type: "transfer",
      amount: 200,
      bankAccountId: acc1.id,
      toBankAccountId: acc2.id,
    });
    await txClient.transaction.update({
      where: { id: tx.id },
      data: { amount: 300 },
    });
    await applyTransactionEffect(txClient, {
      type: "transfer",
      amount: 300,
      bankAccountId: acc1.id,
      toBankAccountId: acc2.id,
    });
  });

  after = await prisma.bankAccount.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  console.log(`✓ Após edit: Nubank R$ ${after[0].balance} (esperado 700) | C6 R$ ${after[1].balance} (esperado 800)`);
  if (after[0].balance !== 700 || after[1].balance !== 800) {
    console.error("❌ Edit falhou!");
    process.exit(1);
  }

  console.log("\n=== Teste 5: Adicionar income e expense ===");
  await prisma.$transaction(async (txClient) => {
    const cat = await txClient.category.create({
      data: { userId, name: "Salário", emoji: "💼", color: "#10b981" },
    });
    await txClient.transaction.create({
      data: { userId, type: "income", amount: 5000, date: "2026-04-30", categoryId: cat.id, bankAccountId: acc1.id },
    });
    await applyTransactionEffect(txClient, { type: "income", amount: 5000, bankAccountId: acc1.id, toBankAccountId: null });

    await txClient.transaction.create({
      data: { userId, type: "expense", amount: 100, date: "2026-04-30", categoryId: cat.id, bankAccountId: acc2.id },
    });
    await applyTransactionEffect(txClient, { type: "expense", amount: 100, bankAccountId: acc2.id, toBankAccountId: null });
  });

  after = await prisma.bankAccount.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  console.log(`✓ Após income+expense: Nubank R$ ${after[0].balance} (esperado 5700) | C6 R$ ${after[1].balance} (esperado 700)`);
  if (after[0].balance !== 5700 || after[1].balance !== 700) {
    console.error("❌ Income/expense falharam!");
    process.exit(1);
  }

  console.log("\n=== Teste 6: Delete transfer ===");
  await prisma.$transaction(async (txClient) => {
    await revertTransactionEffect(txClient, {
      type: "transfer",
      amount: 300,
      bankAccountId: acc1.id,
      toBankAccountId: acc2.id,
    });
    await txClient.transaction.delete({ where: { id: tx.id } });
  });

  after = await prisma.bankAccount.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  console.log(`✓ Após delete: Nubank R$ ${after[0].balance} (esperado 6000) | C6 R$ ${after[1].balance} (esperado 400)`);
  if (after[0].balance !== 6000 || after[1].balance !== 400) {
    console.error("❌ Delete falhou!");
    process.exit(1);
  }

  console.log("\n=== Cleanup ===");
  await cleanup(userId);
  console.log("✓ Tudo limpo.");

  console.log("\n✅ Todos os 6 testes passaram!");
}

main()
  .catch((e) => {
    console.error("ERRO:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
