import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";
import { getEffectiveType } from "@/lib/pluggy-filter";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";

// GET /api/finance/category-transactions
// Returns manual + Pluggy transactions filtered by category name (or group) and period
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const categoryName = searchParams.get("categoryName");
    const groupId = searchParams.get("groupId"); // macro group id (e.g. "alimentacao")
    const period = searchParams.get("period") || "week";
    const monthParam = searchParams.get("month");
    const txTypeParam = searchParams.get("txType") === "income" ? "income" : "expense";
    const today = getServerDate();

    if (!categoryName) {
      return NextResponse.json({ error: "categoryName is required" }, { status: 400 });
    }

    // Date range calculation (same logic as chart-data)
    let startDateStr: string;
    let endDateStr: string | undefined;

    if (period === "custom") {
      startDateStr = searchParams.get("startDate") || today;
      endDateStr = searchParams.get("endDate") || today;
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

    const { translatePluggyCategory } = await import("@/lib/pluggy-categories");
    const { getCategoryGroup, getGroupById } = await import("@/lib/category-groups");

    // When groupId is provided, we need to match ALL subcategories in that group
    // We need the merchant cache to know AI category → macroGroup overrides
    let merchantGroupMap: Map<string, string> | null = null;
    if (groupId) {
      const merchantCache = await prisma.merchantCategory.findMany({
        where: { userId: session.user.id },
      });
      merchantGroupMap = new Map(merchantCache.map((m) => [m.aiCategory, m.macroGroup]));
    }

    // Helper: check if a subcategory name belongs to the target group
    const matchesGroup = (subcatName: string): boolean => {
      if (!groupId) return false;
      // Check merchant cache override first
      if (merchantGroupMap) {
        const override = merchantGroupMap.get(subcatName);
        if (override) return override === groupId;
      }
      // Static lookup
      const resolved = getCategoryGroup(subcatName);
      return resolved.id === groupId;
    };

    // Helper: check if a transaction's category matches our filter
    const matchesFilter = (catName: string): boolean => {
      if (groupId) {
        return matchesGroup(catName);
      }
      // Direct subcategory name match (case-insensitive)
      return catName.toLowerCase() === categoryName.toLowerCase();
    };

    // 1. Manual transactions
    const manualTransactions = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        type: txTypeParam,
        date: dateFilter,
      },
      include: { category: true },
      orderBy: { date: "desc" },
    });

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

    // Build unified response
    interface CategoryTransaction {
      id: string;
      source: "manual" | "pluggy";
      type: "income" | "expense" | "refund";
      amount: number;
      date: string;
      description: string;
      categoryName: string;
      categoryEmoji: string;
      categoryId?: string;
      transactionId?: string;
      bankName?: string;
      paymentMethod?: string;
    }

    const results: CategoryTransaction[] = [];

    // Manual transactions: filter by category name or group
    for (const t of manualTransactions) {
      const catName = t.category?.name || "Outros";
      if (!matchesFilter(catName)) continue;

      results.push({
        id: t.id,
        source: "manual",
        type: t.type as "income" | "expense",
        amount: t.amount,
        date: t.date,
        description: t.note || catName,
        categoryName: catName,
        categoryEmoji: t.category?.emoji || "📦",
        categoryId: t.categoryId,
        transactionId: t.id,
      });
    }

    // Pluggy transactions: filter by AI/translated category or group
    for (const pt of pluggyTransactions) {
      const effType = getEffectiveType({
        type: pt.type,
        category: pt.category,
        description: pt.description,
        amount: pt.amount,
        accountSubtype: pt.pluggyAccount.subtype,
      });
      // Quando filtrando receitas, mantém só income; senão mantém expense/refund.
      if (txTypeParam === "income") {
        if (effType !== "income") continue;
      } else {
        if (effType !== "expense" && effType !== "refund") continue;
      }

      // When AI says "Outros", prefer Pluggy's category (usually more specific)
      const useAi = pt.aiCategory && pt.aiCategory !== "Outros";
      const catName = useAi ? pt.aiCategory! : translatePluggyCategory(pt.category).name;
      if (!matchesFilter(catName)) continue;

      const catEmoji = useAi ? (pt.aiEmoji || "🤖") : translatePluggyCategory(pt.category).emoji;
      let desc = pt.description || pt.descriptionRaw || "";
      const paymentLabel = pt.paymentMethod === "PIX" ? "PIX" :
        pt.paymentMethod === "TED" ? "TED" :
        pt.paymentMethod === "BOLETO" ? "Boleto" : null;

      const resolvedType = effType === "refund" ? "refund" : effType || (pt.type === "CREDIT" ? "income" : "expense");

      results.push({
        id: pt.id,
        source: "pluggy",
        type: resolvedType as "income" | "expense" | "refund",
        amount: Math.abs(pt.amount),
        date: pt.date,
        description: desc,
        categoryName: catName,
        categoryEmoji: catEmoji,
        bankName: pt.pluggyAccount.pluggyItem.connectorName || pt.pluggyAccount.name,
        paymentMethod: paymentLabel || undefined,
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
