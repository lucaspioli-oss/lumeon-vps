import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";

// POST /api/recurring-transactions/generate — Gera transações do mês atual que ainda não existem
export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const today = getServerDate();
    const currentMonth = today.substring(0, 7); // YYYY-MM
    const currentDay = parseInt(today.split("-")[2]);
    const [y, m] = currentMonth.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();

    // Busca recorrentes ativas cujo dia já passou e que não foram geradas neste mês
    const pending = await prisma.recurringTransaction.findMany({
      where: {
        userId: session.user.id,
        active: true,
        dayOfMonth: { lte: currentDay },
        OR: [
          { lastGenerated: null },
          { lastGenerated: { lt: currentMonth } },
        ],
      },
    });

    let created = 0;
    for (const r of pending) {
      const effectiveDay = Math.min(r.dayOfMonth, lastDay);
      const txDate = `${currentMonth}-${String(effectiveDay).padStart(2, "0")}`;

      await prisma.transaction.create({
        data: {
          type: r.type,
          amount: r.amount,
          date: txDate,
          note: r.note,
          categoryId: r.categoryId,
          userId: session.user.id,
        },
      });

      await prisma.recurringTransaction.update({
        where: { id: r.id },
        data: { lastGenerated: currentMonth },
      });

      created++;
    }

    return NextResponse.json({ created });
  } catch (error) {
    console.error("Error generating recurring transactions:", error);
    return NextResponse.json({ error: "Failed to generate" }, { status: 500 });
  }
}
