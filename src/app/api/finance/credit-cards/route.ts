import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";
import { isInternalTransaction } from "@/lib/pluggy-filter";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";

// Simple in-memory cache (per-user, 120s TTL)
export const creditCardsCache = new Map<string, { data: unknown; expiresAt: number }>();
const cache = creditCardsCache;

interface CreditCardSummary {
  id: string;
  name: string;
  issuer: string;
  currency: string;
  dueDate: string | null;
  closingDate: string | null;
  minimumPayment: number | null;
  creditLimit: number;
  availableCreditLimit: number;
  billDueDay: number | null;
  billClosingDay: number | null;
}

/**
 * Calculate the billing cycle date range based on the closing day.
 * If today > closingDay, the current bill covers (closingDay+1 of current month) to (closingDay of next month).
 * Otherwise, covers (closingDay+1 of previous month) to (closingDay of current month).
 */
function getBillingCycle(closingDay: number, todayStr: string): { start: string; end: string } {
  const [y, m, d] = todayStr.split("-").map(Number);
  let cycleStartMonth: number;
  let cycleStartYear: number;
  let cycleEndMonth: number;
  let cycleEndYear: number;

  if (d > closingDay) {
    // Current bill: closingDay+1 this month → closingDay next month
    cycleStartMonth = m;
    cycleStartYear = y;
    cycleEndMonth = m + 1;
    cycleEndYear = y;
    if (cycleEndMonth > 12) { cycleEndMonth = 1; cycleEndYear += 1; }
  } else {
    // Current bill: closingDay+1 previous month → closingDay this month
    cycleStartMonth = m - 1;
    cycleStartYear = y;
    if (cycleStartMonth < 1) { cycleStartMonth = 12; cycleStartYear -= 1; }
    cycleEndMonth = m;
    cycleEndYear = y;
  }

  const startDay = closingDay + 1;
  // Clamp to last day of month
  const maxStartDay = new Date(cycleStartYear, cycleStartMonth, 0).getDate();
  const actualStartDay = Math.min(startDay, maxStartDay);
  const maxEndDay = new Date(cycleEndYear, cycleEndMonth, 0).getDate();
  const actualEndDay = Math.min(closingDay, maxEndDay);

  const start = `${cycleStartYear}-${String(cycleStartMonth).padStart(2, "0")}-${String(actualStartDay).padStart(2, "0")}`;
  const end = `${cycleEndYear}-${String(cycleEndMonth).padStart(2, "0")}-${String(actualEndDay).padStart(2, "0")}`;
  return { start, end };
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    // Open Finance temporariamente desabilitado — sem cartões para retornar.
    if (!OPEN_FINANCE_ENABLED) {
      return NextResponse.json({ cards: [], openFinanceDisabled: true });
    }

    // Check cache
    const cacheKey = `cc-${session.user.id}`;
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.data);
    }

    const today = getServerDate();
    const [y, m] = today.split("-").map(Number);

    // Date 90 days ago for fallback queries
    const d90 = new Date(y, m - 1, parseInt(today.split("-")[2]) - 90);
    const date90ago = `${d90.getFullYear()}-${String(d90.getMonth() + 1).padStart(2, "0")}-${String(d90.getDate()).padStart(2, "0")}`;

    // Date 30 days ago for fallback display
    const d30 = new Date(y, m - 1, parseInt(today.split("-")[2]) - 30);
    const date30ago = `${d30.getFullYear()}-${String(d30.getMonth() + 1).padStart(2, "0")}-${String(d30.getDate()).padStart(2, "0")}`;

    // Fetch all CREDIT accounts with recent transactions (90 days + all PENDING)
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
              where: {
                OR: [
                  { date: { gte: date90ago } },
                  { status: "PENDING" },
                ],
              },
              select: {
                type: true,
                amount: true,
                status: true,
                date: true,
                description: true,
                category: true,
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
        const creditLimit = account.creditLimit ?? 0;

        // Available credit: use bank-provided value, fallback to manual calculation
        let availableCreditLimit: number;
        if (account.availableCreditLimit != null) {
          availableCreditLimit = Math.round(account.availableCreditLimit * 100) / 100;
        } else {
          console.warn(`[CreditCards] availableCreditLimit is null for account ${account.name.trim()} (${account.id}), using manual calculation`);
          // Helper: check if a transaction is a real expense (not internal/payment)
          const isRealExpense = (tx: { type: string; category: string | null; description: string; amount: number }) => {
            const txInfo = { type: tx.type, category: tx.category, description: tx.description, amount: tx.amount, accountSubtype: "CREDIT_CARD" };
            return !isInternalTransaction(txInfo);
          };
          const pendingSpend = account.transactions
            .filter((tx) => tx.status === "PENDING" && tx.type === "DEBIT" && isRealExpense(tx))
            .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
          const last30Txs = account.transactions.filter(
            (tx) => tx.date >= date30ago && tx.type === "DEBIT" && isRealExpense(tx)
          );
          const debitSum = last30Txs.reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
          availableCreditLimit = Math.max(0, creditLimit - debitSum - pendingSpend);
        }

        // Due date calculation — prefer manual, fallback to Pluggy
        let dueDate: string | null = null;
        if (account.billDueDay) {
          const currentDay = parseInt(today.split("-")[2]);
          let dueMonth = m;
          let dueYear = y;
          if (currentDay > account.billDueDay) {
            dueMonth += 1;
            if (dueMonth > 12) { dueMonth = 1; dueYear += 1; }
          }
          dueDate = `${dueYear}-${String(dueMonth).padStart(2, "0")}-${String(account.billDueDay).padStart(2, "0")}`;
        } else if (account.balanceDueDate) {
          // Pluggy provides the exact due date — if it's in the past, project forward using the day
          if (account.balanceDueDate >= today) {
            dueDate = account.balanceDueDate;
          } else {
            const pluggyDueDay = parseInt(account.balanceDueDate.split("-")[2]);
            const currentDay = parseInt(today.split("-")[2]);
            let dueMonth = m;
            let dueYear = y;
            if (currentDay > pluggyDueDay) {
              dueMonth += 1;
              if (dueMonth > 12) { dueMonth = 1; dueYear += 1; }
            }
            dueDate = `${dueYear}-${String(dueMonth).padStart(2, "0")}-${String(pluggyDueDay).padStart(2, "0")}`;
          }
        }

        // Closing date — prefer manual, fallback to Pluggy
        let closingDate: string | null = null;
        if (account.billClosingDay) {
          const currentDay = parseInt(today.split("-")[2]);
          let closeMonth = m;
          let closeYear = y;
          if (currentDay > account.billClosingDay) {
            closeMonth += 1;
            if (closeMonth > 12) { closeMonth = 1; closeYear += 1; }
          }
          closingDate = `${closeYear}-${String(closeMonth).padStart(2, "0")}-${String(account.billClosingDay).padStart(2, "0")}`;
        } else if (account.balanceCloseDate) {
          if (account.balanceCloseDate >= today) {
            closingDate = account.balanceCloseDate;
          } else {
            const pluggyCloseDay = parseInt(account.balanceCloseDate.split("-")[2]);
            const currentDay = parseInt(today.split("-")[2]);
            let closeMonth = m;
            let closeYear = y;
            if (currentDay > pluggyCloseDay) {
              closeMonth += 1;
              if (closeMonth > 12) { closeMonth = 1; closeYear += 1; }
            }
            closingDate = `${closeYear}-${String(closeMonth).padStart(2, "0")}-${String(pluggyCloseDay).padStart(2, "0")}`;
          }
        }

        // Extract day-of-month for display (from manual or Pluggy-provided dates)
        const effectiveDueDay = account.billDueDay ?? (account.balanceDueDate ? parseInt(account.balanceDueDate.split("-")[2]) : null);
        const effectiveClosingDay = account.billClosingDay ?? (account.balanceCloseDate ? parseInt(account.balanceCloseDate.split("-")[2]) : null);

        cards.push({
          id: account.id,
          name: account.name,
          issuer: item.connectorName ?? "Instituição",
          currency: account.currencyCode || "BRL",
          dueDate,
          closingDate,
          minimumPayment: account.minimumPayment ?? null,
          creditLimit,
          availableCreditLimit,
          billDueDay: effectiveDueDay,
          billClosingDay: effectiveClosingDay,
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
