import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getTodayString } from "@/lib/utils";

// GET /api/finance/summary - Retorna resumo financeiro do mês
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month"); // YYYY-MM
    const today = getTodayString();

    let startDate: string;
    let endDate: string;

    if (month) {
      const [year, monthNum] = month.split("-");
      startDate = `${year}-${monthNum}-01`;
      endDate = `${year}-${monthNum}-31`;
    } else {
      // Mês atual
      const now = new Date();
      const year = now.getFullYear();
      const monthNum = String(now.getMonth() + 1).padStart(2, "0");
      startDate = `${year}-${monthNum}-01`;
      endDate = `${year}-${monthNum}-31`;
    }

    const transactions = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        date: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    const todayTransactions = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        date: today,
      },
    });

    const totalIncome = transactions
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + t.amount, 0);

    const totalExpense = transactions
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + t.amount, 0);

    const todayExpense = todayTransactions
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + t.amount, 0);

    const balance = totalIncome - totalExpense;

    return NextResponse.json({
      totalIncome,
      totalExpense,
      balance,
      todayExpense,
    });
  } catch (error) {
    console.error("Error fetching finance summary:", error);
    return NextResponse.json({ error: "Failed to fetch summary" }, { status: 500 });
  }
}
