import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";
import { getEffectiveType } from "@/lib/pluggy-filter";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";

// GET /api/finance/type-transactions?type=income|expense&period=...&month=...
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const filterType = searchParams.get("type") as "income" | "expense";
    const period = searchParams.get("period") || "week";
    const monthParam = searchParams.get("month");
    const startDateParam = searchParams.get("startDate");
    const endDateParam = searchParams.get("endDate");
    const today = getServerDate();

    if (!filterType || !["income", "expense"].includes(filterType)) {
      return NextResponse.json({ error: "type must be income or expense" }, { status: 400 });
    }

    // Date range calculation
    let startDateStr: string;
    let endDateStr: string | undefined;

    if (period === "custom" && startDateParam && endDateParam) {
      startDateStr = startDateParam;
      endDateStr = endDateParam;
    } else if (period === "thismonth") {
      const mp = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.substring(0, 7);
      const [year, mon] = mp.split("-").map(Number);
      startDateStr = `${year}-${String(mon).padStart(2, "0")}-01`;
      const lastDay = new Date(year, mon, 0).getDate();
      endDateStr = `${year}-${String(mon).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    } else {
      let ref: Date;
      if (period === "today") {
        const [y, m, d] = today.split("-").map(Number);
        ref = new Date(y, m - 1, d);
      } else if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
        const [year, mon] = monthParam.split("-").map(Number);
        ref = new Date(year, mon, 0);
      } else {
        const [ty, tm, td] = today.split("-").map(Number);
        ref = new Date(ty, tm - 1, td);
      }

      switch (period) {
        case "today":
          startDateStr = today;
          endDateStr = today;
          break;
        case "day": {
          const s = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 6);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
          break;
        }
        case "week": {
          const s = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 29);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
          break;
        }
        case "month": {
          const s = new Date(ref.getFullYear(), ref.getMonth() - 5, 1);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
          break;
        }
        case "year": {
          const s = new Date(ref.getFullYear() - 1, ref.getMonth(), ref.getDate() + 1);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
          break;
        }
        default: {
          const s = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 29);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
        }
      }
    }

    const dateFilter = {
      gte: startDateStr,
      ...(endDateStr ? { lte: endDateStr } : {}),
    };

    interface DetailTransaction {
      id: string;
      source: "manual" | "pluggy";
      type: "income" | "expense";
      amount: number;
      date: string;
      description: string;
      categoryName: string;
      categoryEmoji: string;
      bankName?: string;
      isLoan?: boolean;
    }

    const results: DetailTransaction[] = [];

    // 1. Manual transactions
    const manualTransactions = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        type: filterType,
        date: dateFilter,
      },
      include: { category: true },
      orderBy: { date: "desc" },
    });

    for (const t of manualTransactions) {
      // Ajustes manuais de saldo não são despesa/receita real — não listar.
      if (t.sourceRef === "balance-adjustment") continue;
      results.push({
        id: t.id,
        source: "manual",
        type: filterType,
        amount: t.amount,
        date: t.date,
        description: t.note || t.category?.name || "",
        categoryName: t.category?.name || "Outros",
        categoryEmoji: t.category?.emoji || "📦",
      });
    }

    // 2. Pluggy transactions (unlinked only) — desabilitado quando Open Finance OFF
    const pluggyTransactions = OPEN_FINANCE_ENABLED
      ? await prisma.pluggyTransaction.findMany({
          where: {
            transactionId: null,
            date: dateFilter,
            pluggyAccount: {
              pluggyItem: {
                userId: session.user.id,
                status: { not: "DISCONNECTED" },
              },
            },
          },
          include: {
            pluggyAccount: {
              select: {
                name: true,
                subtype: true,
                pluggyItem: { select: { connectorName: true } },
              },
            },
          },
          orderBy: { date: "desc" },
        })
      : [];

    const { translatePluggyCategory } = await import("@/lib/pluggy-categories");

    for (const pt of pluggyTransactions) {
      const effType = getEffectiveType({
        type: pt.type,
        category: pt.category,
        description: pt.description,
        amount: pt.amount,
        accountSubtype: pt.pluggyAccount.subtype,
      });

      // Skip internal transactions
      if (effType === null) continue;

      // For expense filter: include expenses and refunds (refunds are negative expenses)
      // For income filter: include only income
      if (filterType === "expense") {
        if (effType !== "expense" && effType !== "refund") continue;
      } else {
        if (effType !== "income") continue;
      }

      // When AI says "Outros", prefer Pluggy's category (usually more specific)
      const useAi = pt.aiCategory && pt.aiCategory !== "Outros";
      const catName = useAi ? pt.aiCategory! : translatePluggyCategory(pt.category).name;
      const catEmoji = useAi ? (pt.aiEmoji || "🤖") : translatePluggyCategory(pt.category).emoji;
      const isLoan = pt.category === "Loans" || pt.category === "Loans and financing";

      results.push({
        id: pt.id,
        source: "pluggy",
        type: filterType,
        amount: effType === "refund" ? -Math.abs(pt.amount) : Math.abs(pt.amount),
        date: pt.date,
        description: pt.aiMerchant || pt.description || pt.descriptionRaw || "",
        categoryName: catName,
        categoryEmoji: catEmoji,
        bankName: pt.pluggyAccount.pluggyItem.connectorName || pt.pluggyAccount.name,
        ...(isLoan ? { isLoan: true } : {}),
      });
    }

    // Sort by date descending
    results.sort((a, b) => b.date.localeCompare(a.date));

    return NextResponse.json({ transactions: results });
  } catch (error) {
    console.error("Error fetching type transactions:", error);
    return NextResponse.json({ error: "Failed to fetch" }, { status: 500 });
  }
}
