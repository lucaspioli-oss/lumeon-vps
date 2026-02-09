import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";
import { getEffectiveType } from "@/lib/pluggy-filter";

export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");

    const today = getServerDate();
    // Use provided date range or default to current month
    const monthStart = fromParam || `${today.substring(0, 7)}-01`;
    const [defY, defM] = today.split("-").map(Number);
    const lastDay = new Date(defY, defM, 0).getDate();
    const monthEnd = toParam || `${today.substring(0, 7)}-${String(lastDay).padStart(2, "0")}`;

    // Credit card always uses current month (independent of period filter)
    const ccMonthStart = `${today.substring(0, 7)}-01`;
    const ccLastDay = new Date(defY, defM, 0).getDate();
    const ccMonthEnd = `${today.substring(0, 7)}-${String(ccLastDay).padStart(2, "0")}`;

    // Get all user's Pluggy accounts with period-filtered transactions
    const items = await prisma.pluggyItem.findMany({
      where: { userId: session.user.id, status: { not: "DISCONNECTED" } },
      include: {
        accounts: {
          include: {
            transactions: {
              where: { date: { gte: monthStart, lte: monthEnd } },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (items.length === 0) {
      return NextResponse.json({ hasData: false });
    }

    // Fetch credit card transactions separately (always current month)
    const ccNeedsOwnQuery = fromParam && (monthStart !== ccMonthStart || monthEnd !== ccMonthEnd);
    let ccTransactions: Map<string, { type: string; amount: number }[]> | null = null;
    if (ccNeedsOwnQuery) {
      const ccTxs = await prisma.pluggyTransaction.findMany({
        where: {
          date: { gte: ccMonthStart, lte: ccMonthEnd },
          pluggyAccount: {
            type: "CREDIT",
            pluggyItem: { userId: session.user.id, status: { not: "DISCONNECTED" } },
          },
        },
        select: { pluggyAccountId: true, type: true, amount: true },
      });
      ccTransactions = new Map();
      for (const tx of ccTxs) {
        const arr = ccTransactions.get(tx.pluggyAccountId) || [];
        arr.push({ type: tx.type, amount: tx.amount });
        ccTransactions.set(tx.pluggyAccountId, arr);
      }
    }

    let bankBalance = 0;
    let totalIncome = 0;
    let totalExpense = 0;
    let todayExpense = 0;
    let accountsCount = 0;
    let lastSyncAt: string | null = null;
    const creditCards: {
      accountId: string;
      name: string;
      connectorName: string;
      currentBill: number;
      creditLimit: number;
      creditUsed: number;
      creditAvailable: number;
      billDueDay: number | null;
    }[] = [];

    for (const item of items) {
      // Track last sync
      if (item.lastSyncAt) {
        const syncStr = item.lastSyncAt.toISOString();
        if (!lastSyncAt || syncStr > lastSyncAt) lastSyncAt = syncStr;
      }

      for (const account of item.accounts) {
        accountsCount++;

        if (account.type === "BANK") {
          bankBalance += account.balance;
        }

        // Aggregate transactions for income/expense (uses period-filtered data)
        for (const tx of account.transactions) {
          const effType = getEffectiveType({
            type: tx.type,
            category: tx.category,
            description: tx.description,
            amount: tx.amount,
            accountSubtype: account.subtype,
          });

          if (effType === "income") {
            totalIncome += Math.abs(tx.amount);
          } else if (effType === "expense") {
            totalExpense += Math.abs(tx.amount);
          } else if (effType === "refund") {
            totalExpense -= Math.abs(tx.amount);
          }

          if (tx.date === today) {
            if (effType === "expense") {
              todayExpense += Math.abs(tx.amount);
            } else if (effType === "refund") {
              todayExpense -= Math.abs(tx.amount);
            }
          }
        }

        // Credit card details — ALWAYS uses current month data
        if (account.type === "CREDIT") {
          // Use separate current-month query if period filter differs from current month
          const txsForBill = ccTransactions
            ? (ccTransactions.get(account.id) || [])
            : account.transactions.map(tx => ({ type: tx.type, amount: tx.amount }));

          const monthDebits = txsForBill
            .filter((tx) => tx.type === "DEBIT")
            .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);

          const creditUsed = Math.abs(account.balance);
          const creditLimit = account.creditLimit ?? 0;

          creditCards.push({
            accountId: account.id,
            name: account.name,
            connectorName: item.connectorName ?? "Instituição",
            currentBill: monthDebits,
            creditLimit,
            creditUsed,
            creditAvailable: Math.max(0, creditLimit - creditUsed),
            billDueDay: account.billDueDay,
          });
        }
      }
    }

    return NextResponse.json({
      hasData: true,
      bankBalance,
      totalIncome,
      totalExpense,
      todayExpense,
      creditCards,
      accountsCount,
      lastSyncAt,
    });
  } catch (error) {
    console.error("[Pluggy] Erro ao gerar finance summary:", error);
    return NextResponse.json({ error: "Falha ao gerar resumo" }, { status: 500 });
  }
}
