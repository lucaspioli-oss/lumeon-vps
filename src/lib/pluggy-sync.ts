import { pluggyClient } from "./pluggy";
import { prisma } from "./db";
import type { Item, Account, Transaction as PluggyTx } from "pluggy-sdk";

/**
 * Mapeia o status do Item da Pluggy para nosso status interno
 */
function mapItemStatus(item: Item): string {
  switch (item.status) {
    case "UPDATED":
      return "CONNECTED";
    case "UPDATING":
    case "MERGING":
      return "UPDATING";
    case "LOGIN_ERROR":
    case "OUTDATED":
      return "ERROR";
    case "WAITING_USER_INPUT":
    case "WAITING_USER_ACTION":
      return "UPDATING";
    default:
      return "CONNECTING";
  }
}

/**
 * Sincroniza o estado de um Item da Pluggy no banco local
 */
export async function syncItem(pluggyItemId: string): Promise<void> {
  const item = await pluggyClient.fetchItem(pluggyItemId);

  const status = mapItemStatus(item);
  const errorMessage =
    status === "ERROR" && item.error
      ? item.error.message ?? "Erro desconhecido"
      : null;

  await prisma.pluggyItem.update({
    where: { pluggyItemId },
    data: {
      status,
      errorMessage,
      connectorName: item.connector?.name ?? null,
      connectorId: item.connector?.id ?? null,
      lastSyncAt: item.lastUpdatedAt ?? new Date(),
    },
  });
}

/**
 * Sincroniza as contas de um Item da Pluggy
 */
export async function syncAccounts(pluggyItemId: string): Promise<void> {
  const localItem = await prisma.pluggyItem.findUnique({
    where: { pluggyItemId },
  });
  if (!localItem) return;

  const response = await pluggyClient.fetchAccounts(pluggyItemId);
  const accounts: Account[] = response.results;

  for (const account of accounts) {
    await prisma.pluggyAccount.upsert({
      where: { pluggyAccountId: account.id },
      create: {
        pluggyAccountId: account.id,
        type: account.type,
        subtype: account.subtype ?? null,
        name: account.name ?? account.marketingName ?? "Conta",
        balance: account.balance,
        currencyCode: account.currencyCode ?? "BRL",
        creditLimit: account.creditData?.creditLimit ?? null,
        lastSyncAt: new Date(),
        pluggyItemId: localItem.id,
      },
      update: {
        type: account.type,
        subtype: account.subtype ?? null,
        name: account.name ?? account.marketingName ?? "Conta",
        balance: account.balance,
        currencyCode: account.currencyCode ?? "BRL",
        creditLimit: account.creditData?.creditLimit ?? null,
        lastSyncAt: new Date(),
      },
    });
  }
}

/**
 * Sincroniza transações de uma conta específica
 */
export async function syncTransactions(
  pluggyAccountId: string,
  from?: string,
  to?: string
): Promise<number> {
  const localAccount = await prisma.pluggyAccount.findUnique({
    where: { pluggyAccountId },
  });
  if (!localAccount) return 0;

  const transactions: PluggyTx[] =
    await pluggyClient.fetchAllTransactions(pluggyAccountId, {
      from,
      to,
    });

  let count = 0;
  for (const tx of transactions) {
    const txDate =
      tx.date instanceof Date
        ? tx.date.toISOString().split("T")[0]
        : String(tx.date).split("T")[0];

    await prisma.pluggyTransaction.upsert({
      where: { pluggyTransactionId: tx.id },
      create: {
        pluggyTransactionId: tx.id,
        description: tx.description ?? "",
        descriptionRaw: tx.descriptionRaw ?? null,
        amount: tx.amount,
        date: txDate,
        type: tx.type,
        status: tx.status ?? "POSTED",
        category: tx.category ?? null,
        paymentMethod: tx.paymentData?.paymentMethod ?? null,
        currencyCode: tx.currencyCode ?? "BRL",
        pluggyAccountId: localAccount.id,
      },
      update: {
        description: tx.description ?? "",
        descriptionRaw: tx.descriptionRaw ?? null,
        amount: tx.amount,
        date: txDate,
        type: tx.type,
        status: tx.status ?? "POSTED",
        category: tx.category ?? null,
        paymentMethod: tx.paymentData?.paymentMethod ?? null,
        currencyCode: tx.currencyCode ?? "BRL",
      },
    });
    count++;
  }

  return count;
}

/**
 * Deleta transações específicas pelo ID da Pluggy
 */
export async function deleteTransactions(
  pluggyTransactionIds: string[]
): Promise<number> {
  const result = await prisma.pluggyTransaction.deleteMany({
    where: {
      pluggyTransactionId: { in: pluggyTransactionIds },
    },
  });
  return result.count;
}

/**
 * Sync completo: Item → Accounts → Transactions de todas as contas → AI Classify
 */
export async function fullSync(pluggyItemId: string): Promise<void> {
  // 1. Sync item status
  await syncItem(pluggyItemId);

  // 2. Sync accounts
  await syncAccounts(pluggyItemId);

  // 3. Sync transactions de cada conta
  const localItem = await prisma.pluggyItem.findUnique({
    where: { pluggyItemId },
    include: { accounts: true },
  });

  if (!localItem) return;

  for (const account of localItem.accounts) {
    await syncTransactions(account.pluggyAccountId);
  }

  // 4. Atualiza lastSyncAt do item
  await prisma.pluggyItem.update({
    where: { pluggyItemId },
    data: { lastSyncAt: new Date() },
  });

  // 5. Classificar transações via IA (async, não bloqueia)
  try {
    const { classifyTransactions } = await import("@/lib/ai-classify");
    await classifyTransactions(localItem.userId);
  } catch (err) {
    console.error("[fullSync] AI classify error (non-blocking):", err);
  }
}
