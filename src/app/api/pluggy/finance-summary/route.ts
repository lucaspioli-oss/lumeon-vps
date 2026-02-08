import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const today = getServerDate();
    const [year, month] = today.split("-");
    const monthStart = `${year}-${month}-01`;
    const monthEnd = `${year}-${month}-31`;

    // Get all user's Pluggy accounts via items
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

        // Aggregate transactions
        for (const tx of account.transactions) {
          if (tx.type === "CREDIT") {
            totalIncome += Math.abs(tx.amount);
          } else {
            totalExpense += Math.abs(tx.amount);
          }

          if (tx.type === "DEBIT" && tx.date === today) {
            todayExpense += Math.abs(tx.amount);
          }
        }

        // Credit card details
        if (account.type === "CREDIT") {
          const monthDebits = account.transactions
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
