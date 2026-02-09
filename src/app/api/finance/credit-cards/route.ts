import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";

// Simple in-memory cache (per-user, 120s TTL)
const cache = new Map<string, { data: unknown; expiresAt: number }>();

interface CreditCardSummary {
  id: string;
  name: string;
  issuer: string;
  currency: string;
  openBalance: number;
  dueDate: string | null;
  minimumPayment: number | null;
  creditLimit: number;
  availableCreditLimit: number;
  pendingSpend: number;
  billDueDay: number | null;
  updatedAt: string | null;
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    // Check cache
    const cacheKey = `cc-${session.user.id}`;
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.data);
    }

    const today = getServerDate();
    const [y, m] = today.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const monthStart = `${today.substring(0, 7)}-01`;
    const monthEnd = `${today.substring(0, 7)}-${String(lastDay).padStart(2, "0")}`;

    // Fetch all CREDIT accounts with current month transactions
    const items = await prisma.pluggyItem.findMany({
      where: {
        userId: session.user.id,
        status: { not: "DISCONNECTED" },
      },
      include: {
        accounts: {
          where: { type: "CREDIT" },
          include: {
            transactions: {
              where: { date: { gte: monthStart, lte: monthEnd } },
              select: {
                type: true,
                amount: true,
                status: true,
                date: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const cards: CreditCardSummary[] = [];

    for (const item of items) {
      for (const account of item.accounts) {
        // openBalance = |account.balance| — the real balance from Pluggy
        const openBalance = Math.abs(account.balance);
        const creditLimit = account.creditLimit ?? 0;
        const availableCreditLimit = Math.max(0, creditLimit - openBalance);

        // Pending transactions = sum of PENDING status debits
        const pendingSpend = account.transactions
          .filter((tx) => tx.status === "PENDING" && tx.type === "DEBIT")
          .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);

        // Due date: calculate next due date from billDueDay
        let dueDate: string | null = null;
        if (account.billDueDay) {
          const currentDay = parseInt(today.split("-")[2]);
          let dueMonth = m;
          let dueYear = y;
          if (currentDay > account.billDueDay) {
            dueMonth += 1;
            if (dueMonth > 12) {
              dueMonth = 1;
              dueYear += 1;
            }
          }
          dueDate = `${dueYear}-${String(dueMonth).padStart(2, "0")}-${String(account.billDueDay).padStart(2, "0")}`;
        }

        cards.push({
          id: account.id,
          name: account.name,
          issuer: item.connectorName ?? "Instituição",
          currency: account.currencyCode || "BRL",
          openBalance,
          dueDate,
          minimumPayment: null, // Pluggy doesn't expose this in current integration
          creditLimit,
          availableCreditLimit,
          pendingSpend,
          billDueDay: account.billDueDay,
          updatedAt: item.lastSyncAt?.toISOString() ?? null,
        });
      }
    }

    const response = { cards };

    // Cache for 120 seconds
    cache.set(cacheKey, { data: response, expiresAt: Date.now() + 120_000 });

    return NextResponse.json(response);
  } catch (error) {
    console.error("[CreditCards] Error fetching summary:", error);
    return NextResponse.json({ error: "Falha ao buscar dados do cartão" }, { status: 500 });
  }
}
