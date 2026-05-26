import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";
import { getEffectiveType, matchCreditCardRefunds } from "@/lib/pluggy-filter";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") || "week";
    const monthParam = searchParams.get("month");
    const today = getServerDate();

    let startDateStr: string;
    let endDate: string | undefined;
    let groupBy: "day" | "month";

    if (period === "custom") {
      // Custom range: use startDate/endDate directly
      startDateStr = searchParams.get("startDate") || today;
      endDate = searchParams.get("endDate") || today;
      // Auto-detect grouping: > 60 days → month, otherwise day
      const diffMs = new Date(endDate).getTime() - new Date(startDateStr).getTime();
      groupBy = diffMs > 60 * 24 * 60 * 60 * 1000 ? "month" : "day";
    } else if (period === "thismonth") {
      // Specific month: first to last day
      const mp = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.substring(0, 7);
      const [year, mon] = mp.split("-").map(Number);
      startDateStr = `${year}-${String(mon).padStart(2, "0")}-01`;
      const lastDay = new Date(year, mon, 0).getDate();
      endDate = `${year}-${String(mon).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
      groupBy = "day";
    } else {
      // Reference date: for "today" use actual today, otherwise last day of selected month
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
          endDate = today;
          groupBy = "day";
          break;
        case "day": {
          const s = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 6);
          startDateStr = s.toISOString().split("T")[0];
          endDate = ref.toISOString().split("T")[0];
          groupBy = "day";
          break;
        }
        case "week": {
          const s = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 29);
          startDateStr = s.toISOString().split("T")[0];
          endDate = ref.toISOString().split("T")[0];
          groupBy = "day";
          break;
        }
        case "month": {
          const s = new Date(ref.getFullYear(), ref.getMonth() - 5, 1);
          startDateStr = s.toISOString().split("T")[0];
          endDate = ref.toISOString().split("T")[0];
          groupBy = "month";
          break;
        }
        case "year": {
          const s = new Date(ref.getFullYear() - 1, ref.getMonth(), ref.getDate() + 1);
          startDateStr = s.toISOString().split("T")[0];
          endDate = ref.toISOString().split("T")[0];
          groupBy = "month";
          break;
        }
        default: {
          const s = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 29);
          startDateStr = s.toISOString().split("T")[0];
          endDate = ref.toISOString().split("T")[0];
          groupBy = "day";
        }
      }
    }

    // 1. Manual transactions (include category para evitar query separada)
    // Exclui transfers — não são receita nem despesa real.
    const transactions = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        date: {
          gte: startDateStr,
          ...(endDate ? { lte: endDate } : {}),
        },
        type: { in: ["income", "expense"] },
      },
      include: {
        category: { select: { id: true, name: true, emoji: true, color: true } },
      },
      orderBy: { date: "asc" },
    });

    // 2. Pluggy transactions — Open Finance está temporariamente desabilitado.
    const pluggyTransactions = OPEN_FINANCE_ENABLED
      ? await prisma.pluggyTransaction.findMany({
          where: {
            transactionId: null,
            date: {
              gte: startDateStr,
              ...(endDate ? { lte: endDate } : {}),
            },
            pluggyAccount: {
              pluggyItem: {
                userId: session.user.id,
                status: { not: "DISCONNECTED" },
              },
            },
          },
          include: {
            pluggyAccount: { select: { subtype: true } },
          },
          orderBy: { date: "asc" },
        })
      : [];

    // Normalize into a unified format
    interface NormalizedTx {
      date: string;
      type: "income" | "expense";
      amount: number;
      categoryName: string | null;
      categoryEmoji: string | null;
      categoryColor: string | null;
      macroGroupId: string | null; // Only set for AI-classified transactions
    }

    const allTransactions: NormalizedTx[] = [];

    // Add manual transactions (category já vem inclusa na query)
    for (const t of transactions) {
      // Ajustes manuais de saldo não são fluxo de caixa — fora dos gráficos.
      if (t.sourceRef === "balance-adjustment") continue;
      const cat = t.category;
      allTransactions.push({
        date: t.date,
        type: t.type as "income" | "expense",
        amount: t.amount,
        categoryName: cat?.name ?? null,
        categoryEmoji: cat?.emoji ?? null,
        categoryColor: cat?.color ?? null,
        macroGroupId: null,
      });
    }

    // Pluggy category translation (shared map)
    const { translatePluggyCategory } = await import("@/lib/pluggy-categories");
    const { getGroupById } = await import("@/lib/category-groups");

    // Load merchant cache for AI-classified macro groups
    const merchantCache = await prisma.merchantCategory.findMany({
      where: { userId: session.user.id },
    });
    const merchantByCategory = new Map(
      merchantCache.map((m) => [m.aiCategory, m.macroGroup])
    );

    // Pre-compute credit card refund matching
    const refundMap = matchCreditCardRefunds(
      pluggyTransactions.map((pt) => ({
        id: pt.id,
        type: pt.type,
        description: pt.description,
        amount: pt.amount,
        date: pt.date,
        status: pt.status,
        category: pt.category,
        pluggyAccountId: pt.pluggyAccountId,
        pluggyAccount: pt.pluggyAccount,
      }))
    );

    // Add Pluggy transactions (map CREDIT→income, DEBIT→expense, refund→negative expense)
    // Skip internal transactions (credit card payments, etc.)
    // Use AI category when available, fallback to Pluggy category translation
    for (const pt of pluggyTransactions) {
      // Check refund matching override first
      const matchOverride = refundMap.get(pt.id);
      let effType: "income" | "expense" | "refund" | null;
      if (matchOverride === "refund") {
        effType = "refund";
      } else if (matchOverride === "credit_adjustment") {
        effType = null; // neutral — exclude
      } else {
        effType = getEffectiveType({
          type: pt.type,
          category: pt.category,
          description: pt.description,
          amount: pt.amount,
          accountSubtype: pt.pluggyAccount.subtype,
        });
      }

      // Skip internal transactions and credit adjustments
      if (effType === null) continue;

      let catName: string;
      let catEmoji: string;
      let catColor: string;
      let macroGroupId: string | null = null;

      // When AI says "Outros", prefer Pluggy's category (usually more specific)
      const useAi = pt.aiCategory && pt.aiCategory !== "Outros";
      if (useAi) {
        catName = pt.aiCategory!;
        catEmoji = pt.aiEmoji || "🤖";
        macroGroupId = merchantByCategory.get(pt.aiCategory!) || null;
        // Use macro group color for consistency
        if (macroGroupId) {
          const group = getGroupById(macroGroupId);
          catColor = group.color;
        } else {
          const mapped = translatePluggyCategory(pt.category);
          catColor = mapped.color;
        }
      } else {
        const mapped = translatePluggyCategory(pt.category);
        catName = mapped.name;
        catEmoji = mapped.emoji;
        catColor = mapped.color;
      }

      // Refunds are negative expenses — they reduce category/period totals
      const txType = effType === "refund" ? "expense" : effType;
      const txAmount = effType === "refund" ? -Math.abs(pt.amount) : Math.abs(pt.amount);

      allTransactions.push({
        date: pt.date,
        type: txType,
        amount: txAmount,
        categoryName: catName,
        categoryEmoji: catEmoji,
        categoryColor: catColor,
        macroGroupId,
      });
    }

    // Sort all by date
    allTransactions.sort((a, b) => a.date.localeCompare(b.date));

    // Group by date and calculate running balance
    const dataMap = new Map<string, { income: number; expense: number; balance: number }>();
    let runningBalance = 0;

    for (const t of allTransactions) {
      const key = groupBy === "month" ? t.date.substring(0, 7) : t.date;
      const existing = dataMap.get(key) || { income: 0, expense: 0, balance: 0 };

      if (t.type === "income") {
        existing.income += t.amount;
        runningBalance += t.amount;
      } else {
        existing.expense += t.amount;
        runningBalance -= t.amount;
      }

      existing.balance = runningBalance;
      dataMap.set(key, existing);
    }

    // Convert to array
    const chartData = Array.from(dataMap.entries())
      .map(([date, data]) => ({
        date,
        ...data,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Helper: agrega transações por categoria (case-insensitive) e gera breakdown ordenado.
    const buildCategoryBreakdown = (txType: "expense" | "income") => {
      const map = new Map<string, { name: string; emoji: string; amount: number; color: string }>();
      for (const t of allTransactions) {
        if (t.type !== txType) continue;
        const catName = t.categoryName || "Outros";
        const key = catName.toLowerCase();
        const existing = map.get(key) || {
          name: catName,
          emoji: t.categoryEmoji || "📦",
          amount: 0,
          color: t.categoryColor || "#6366f1",
        };
        existing.amount += t.amount;
        map.set(key, existing);
      }
      const data = Array.from(map.values())
        .filter((c) => c.amount > 0) // exclui categorias zeradas/refund-only
        .sort((a, b) => b.amount - a.amount);
      const total = data.reduce((sum, c) => sum + c.amount, 0);
      return {
        data,
        total,
        breakdown: data.map((c) => ({
          ...c,
          percentage: total > 0 ? (c.amount / total) * 100 : 0,
        })),
      };
    };

    const expense = buildCategoryBreakdown("expense");
    const income = buildCategoryBreakdown("income");
    const totalExpense = expense.total;
    const categoryBreakdown = expense.breakdown;
    const incomeCategoryBreakdown = income.breakdown;

    // Group breakdown (macro categories)
    const { getCategoryGroup } = await import("@/lib/category-groups");

    const groupMap = new Map<string, {
      id: string;
      name: string;
      emoji: string;
      color: string;
      amount: number;
      subcategories: { name: string; emoji: string; amount: number; color: string; percentage: number }[];
    }>();

    // Build a map of AI category name → macroGroupId from the normalized transactions
    const aiCategoryToGroup = new Map<string, string>();
    for (const t of allTransactions) {
      if (t.macroGroupId && t.categoryName) {
        aiCategoryToGroup.set(t.categoryName, t.macroGroupId);
      }
    }

    for (const cat of categoryBreakdown) {
      // Use AI macro group if available, otherwise fall back to static lookup
      const aiGroup = aiCategoryToGroup.get(cat.name);
      const macro = aiGroup ? getGroupById(aiGroup) : getCategoryGroup(cat.name);
      const existing = groupMap.get(macro.id) || {
        id: macro.id,
        name: macro.name,
        emoji: macro.emoji,
        color: macro.color,
        amount: 0,
        subcategories: [],
      };
      existing.amount += cat.amount;
      existing.subcategories.push({
        name: cat.name,
        emoji: cat.emoji,
        amount: cat.amount,
        color: cat.color,
        percentage: cat.percentage,
      });
      groupMap.set(macro.id, existing);
    }

    const groupData = Array.from(groupMap.values())
      .sort((a, b) => b.amount - a.amount);

    const groupBreakdown = groupData.map((g) => ({
      ...g,
      percentage: totalExpense > 0 ? (g.amount / totalExpense) * 100 : 0,
      subcategories: g.subcategories.sort((a, b) => b.amount - a.amount),
    }));

    return NextResponse.json({
      chartData,
      categoryBreakdown,
      groupBreakdown,
      incomeCategoryBreakdown,
    });
  } catch (error) {
    console.error("Error fetching chart data:", error);
    return NextResponse.json({ error: "Failed to fetch chart data" }, { status: 500 });
  }
}
