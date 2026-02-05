import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") || "week"; // day, week, month, year

    const now = new Date();
    let startDate: Date;
    let groupBy: "day" | "week" | "month";

    switch (period) {
      case "day":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
        groupBy = "day";
        break;
      case "week":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
        groupBy = "day";
        break;
      case "month":
        startDate = new Date(now.getFullYear(), now.getMonth() - 6, 1);
        groupBy = "month";
        break;
      case "year":
        startDate = new Date(now.getFullYear() - 1, 0, 1);
        groupBy = "month";
        break;
      default:
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
        groupBy = "day";
    }

    const startDateStr = startDate.toISOString().split("T")[0];

    const transactions = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        date: {
          gte: startDateStr,
        },
      },
      orderBy: {
        date: "asc",
      },
    });

    // Group by date and calculate running balance
    const dataMap = new Map<string, { income: number; expense: number; balance: number }>();
    let runningBalance = 0;

    transactions.forEach((t) => {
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
    });

    // Convert to array
    const chartData = Array.from(dataMap.entries())
      .map(([date, data]) => ({
        date,
        ...data,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Get category breakdown
    const categories = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        type: "expense",
        date: {
          gte: startDateStr,
        },
      },
      include: {
        category: true,
      },
    });

    const categoryMap = new Map<string, { name: string; emoji: string; amount: number; color: string }>();

    categories.forEach((t) => {
      const key = t.category.name;
      const existing = categoryMap.get(key) || {
        name: t.category.name,
        emoji: t.category.emoji,
        amount: 0,
        color: t.category.color,
      };
      existing.amount += t.amount;
      categoryMap.set(key, existing);
    });

    const categoryData = Array.from(categoryMap.values())
      .sort((a, b) => b.amount - a.amount);

    const totalExpense = categoryData.reduce((sum, c) => sum + c.amount, 0);
    const categoryBreakdown = categoryData.map((c) => ({
      ...c,
      percentage: totalExpense > 0 ? (c.amount / totalExpense) * 100 : 0,
    }));

    return NextResponse.json({
      chartData,
      categoryBreakdown,
    });
  } catch (error) {
    console.error("Error fetching chart data:", error);
    return NextResponse.json({ error: "Failed to fetch chart data" }, { status: 500 });
  }
}
