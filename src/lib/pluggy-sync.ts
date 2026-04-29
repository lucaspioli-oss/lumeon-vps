import { pluggyClient } from "./pluggy";
import { prisma } from "./db";
import { withSyncLock } from "./finance/sync-lock";
import type { Item, Account, Transaction as PluggyTx, Loan } from "pluggy-sdk";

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
        availableCreditLimit: account.creditData?.availableCreditLimit ?? null,
        minimumPayment: account.creditData?.minimumPayment ?? null,
        balanceDueDate: account.creditData?.balanceDueDate
          ? (typeof account.creditData.balanceDueDate === "string"
              ? account.creditData.balanceDueDate.split("T")[0]
              : (account.creditData.balanceDueDate as Date).toISOString().split("T")[0])
          : null,
        balanceCloseDate: account.creditData?.balanceCloseDate
          ? (typeof account.creditData.balanceCloseDate === "string"
              ? account.creditData.balanceCloseDate.split("T")[0]
              : (account.creditData.balanceCloseDate as Date).toISOString().split("T")[0])
          : null,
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
        availableCreditLimit: account.creditData?.availableCreditLimit ?? null,
        minimumPayment: account.creditData?.minimumPayment ?? null,
        balanceDueDate: account.creditData?.balanceDueDate
          ? (typeof account.creditData.balanceDueDate === "string"
              ? account.creditData.balanceDueDate.split("T")[0]
              : (account.creditData.balanceDueDate as Date).toISOString().split("T")[0])
          : null,
        balanceCloseDate: account.creditData?.balanceCloseDate
          ? (typeof account.creditData.balanceCloseDate === "string"
              ? account.creditData.balanceCloseDate.split("T")[0]
              : (account.creditData.balanceCloseDate as Date).toISOString().split("T")[0])
          : null,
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
 * Sincroniza empréstimos de um Item da Pluggy
 */
export async function syncLoans(pluggyItemId: string): Promise<number> {
  const localItem = await prisma.pluggyItem.findUnique({
    where: { pluggyItemId },
  });
  if (!localItem) return 0;

  let loans: Loan[] = [];
  try {
    const response = await pluggyClient.fetchLoans(pluggyItemId);
    loans = response.results ?? [];
  } catch (err) {
    // Some connectors don't support loans — not an error
    console.log(`[syncLoans] No loans for item ${pluggyItemId}:`, (err as Error).message);
    return 0;
  }

  let count = 0;
  for (const loan of loans) {
    // Estimate monthly payment from releases if available
    let monthlyPayment: number | null = null;
    if (loan.payments?.releases?.length) {
      const lastRelease = loan.payments.releases[loan.payments.releases.length - 1];
      monthlyPayment = lastRelease.paidAmount ?? null;
    }

    await prisma.pluggyLoan.upsert({
      where: { pluggyLoanId: loan.id },
      create: {
        pluggyLoanId: loan.id,
        productName: loan.productName ?? "Empréstimo",
        type: loan.type ?? null,
        contractNumber: loan.contractNumber ?? null,
        contractDate: loan.contractDate ?? null,
        contractAmount: loan.contractAmount ?? null,
        currencyCode: loan.currencyCode ?? "BRL",
        dueDate: loan.dueDate ?? null,
        installmentPeriodicity: loan.installmentPeriodicity ?? null,
        totalInstallments: loan.installments?.totalNumberOfInstallments ?? null,
        paidInstallments: loan.installments?.paidInstallments ?? null,
        dueInstallments: loan.installments?.dueInstallments ?? null,
        pastDueInstallments: loan.installments?.pastDueInstallments ?? null,
        outstandingBalance: loan.payments?.contractOutstandingBalance ?? null,
        monthlyPayment,
        CET: loan.CET ?? null,
        amortizationScheduled: loan.amortizationScheduled ?? null,
        rawData: JSON.parse(JSON.stringify(loan)),
        lastSyncAt: new Date(),
        pluggyItemId: localItem.id,
      },
      update: {
        productName: loan.productName ?? "Empréstimo",
        type: loan.type ?? null,
        contractNumber: loan.contractNumber ?? null,
        contractDate: loan.contractDate ?? null,
        contractAmount: loan.contractAmount ?? null,
        dueDate: loan.dueDate ?? null,
        installmentPeriodicity: loan.installmentPeriodicity ?? null,
        totalInstallments: loan.installments?.totalNumberOfInstallments ?? null,
        paidInstallments: loan.installments?.paidInstallments ?? null,
        dueInstallments: loan.installments?.dueInstallments ?? null,
        pastDueInstallments: loan.installments?.pastDueInstallments ?? null,
        outstandingBalance: loan.payments?.contractOutstandingBalance ?? null,
        monthlyPayment,
        CET: loan.CET ?? null,
        amortizationScheduled: loan.amortizationScheduled ?? null,
        rawData: JSON.parse(JSON.stringify(loan)),
        lastSyncAt: new Date(),
      },
    });
    count++;
  }

  return count;
}

/**
 * Aguarda o item sair do status UPDATING/CONNECTING antes de sincronizar.
 * Faz polling na API da Pluggy a cada 3s, até 60s.
 */
async function waitForItemReady(pluggyItemId: string): Promise<boolean> {
  const MAX_ATTEMPTS = 20;
  const DELAY_MS = 3000;

  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const item = await pluggyClient.fetchItem(pluggyItemId);
    const status = item.status;

    if (status === "UPDATED" || status === "LOGIN_ERROR" || status === "OUTDATED") {
      return status === "UPDATED";
    }

    // Still processing — wait and retry
    await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  }

  console.warn(`[fullSync] Item ${pluggyItemId} still not ready after ${MAX_ATTEMPTS} attempts`);
  return false;
}

/**
 * Sync completo: Item → Accounts → Transactions de todas as contas → Loans → AI Classify
 *
 * Serializa execuções concorrentes para o mesmo pluggyItemId via mutex —
 * webhook + sync manual não rodam ao mesmo tempo e não geram duplicatas.
 */
export async function fullSync(pluggyItemId: string): Promise<void> {
  return withSyncLock(pluggyItemId, async () => {
    // 0. Aguardar item ficar pronto (se ainda processando)
    await waitForItemReady(pluggyItemId);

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

    // 4. Sync loans
    try {
      await syncLoans(pluggyItemId);
    } catch (err) {
      console.error("[fullSync] Loan sync error (non-blocking):", err);
    }

    // 5. Atualiza lastSyncAt do item
    await prisma.pluggyItem.update({
      where: { pluggyItemId },
      data: { lastSyncAt: new Date() },
    });

    // 6. Classificar transações via IA (async, não bloqueia)
    try {
      const { classifyTransactions } = await import("@/lib/ai-classify");
      const { classified, usage } = await classifyTransactions(localItem.userId);
      if (usage.inputTokens > 0) {
        const { logAiUsage } = await import("@/lib/ai-usage");
        await logAiUsage({
          userId: localItem.userId,
          type: "transaction_classify",
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          metadata: { classifiedCount: classified },
        });
      }
    } catch (err) {
      console.error("[fullSync] AI classify error (non-blocking):", err);
    }
  });
}
