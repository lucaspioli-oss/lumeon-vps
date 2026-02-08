import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";

// GET /api/finance/category-transactions
// Returns manual + Pluggy transactions filtered by category name and period
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const categoryName = searchParams.get("categoryName");
    const period = searchParams.get("period") || "week";
    const monthParam = searchParams.get("month");
    const today = getServerDate();

    if (!categoryName) {
      return NextResponse.json({ error: "categoryName is required" }, { status: 400 });
    }

    // Date range calculation (same logic as chart-data)
    let ref: Date;
    if (period === "today") {
      const [y, m, d] = today.split("-").map(Number);
      ref = new Date(y, m - 1, d);
    } else if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [year, mon] = monthParam.split("-").map(Number);
      ref = new Date(year, mon, 0);
    } else {
      ref = new Date();
    }

    let startDateStr: string;
    let endDateStr: string | undefined;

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

    const dateFilter = {
      gte: startDateStr,
      ...(endDateStr ? { lte: endDateStr } : {}),
    };

    // 1. Manual transactions filtered by category name
    const manualTransactions = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        date: dateFilter,
        category: { name: categoryName },
      },
      include: { category: true },
      orderBy: { date: "desc" },
    });

    // 2. Pluggy transactions (unlinked only)
    const pluggyTransactions = await prisma.pluggyTransaction.findMany({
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
            pluggyItem: { select: { connectorName: true } },
          },
        },
      },
      orderBy: { date: "desc" },
    });

    // Filter pluggy transactions by translated category name
    const { translatePluggyCategory } = await import("@/lib/pluggy-categories");

    const filteredPluggy = pluggyTransactions.filter((pt) => {
      const mapped = translatePluggyCategory(pt.category);
      return mapped.name === categoryName;
    });

    // Build unified response
    interface CategoryTransaction {
      id: string;
      source: "manual" | "pluggy";
      type: "income" | "expense";
      amount: number;
      date: string;
      description: string;
      categoryName: string;
      categoryEmoji: string;
      categoryId?: string;
      transactionId?: string;
      bankName?: string;
    }

    const results: CategoryTransaction[] = [];

    for (const t of manualTransactions) {
      results.push({
        id: t.id,
        source: "manual",
        type: t.type as "income" | "expense",
        amount: t.amount,
        date: t.date,
        description: t.note || t.category?.name || "",
        categoryName: t.category?.name || categoryName,
        categoryEmoji: t.category?.emoji || "📦",
        categoryId: t.categoryId,
        transactionId: t.id,
      });
    }

    for (const pt of filteredPluggy) {
      const mapped = translatePluggyCategory(pt.category);
      results.push({
        id: pt.id,
        source: "pluggy",
        type: pt.type === "CREDIT" ? "income" : "expense",
        amount: Math.abs(pt.amount),
        date: pt.date,
        description: pt.description || pt.descriptionRaw || "",
        categoryName: mapped.name,
        categoryEmoji: mapped.emoji,
        bankName: pt.pluggyAccount.pluggyItem.connectorName || pt.pluggyAccount.name,
      });
    }

    // Sort by date descending
    results.sort((a, b) => b.date.localeCompare(a.date));

    return NextResponse.json({ transactions: results });
  } catch (error) {
    console.error("Error fetching category transactions:", error);
    return NextResponse.json({ error: "Failed to fetch" }, { status: 500 });
  }
}
