import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { getServerDate } from "@/lib/server-date";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";

// GET /api/transactions - Retorna transações filtradas por data
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date"); // YYYY-MM-DD
    const month = searchParams.get("month"); // YYYY-MM

    let whereClause: any = { userId: session.user.id };

    if (date) {
      whereClause.date = date;
    } else if (month) {
      const [year, monthNum] = month.split("-");
      const startDate = `${year}-${monthNum}-01`;
      const endDate = `${year}-${monthNum}-31`;
      whereClause.date = {
        gte: startDate,
        lte: endDate,
      };
    }

    const transactions = await prisma.transaction.findMany({
      where: whereClause,
      include: {
        category: true,
      },
      orderBy: {
        date: "desc",
      },
    });

    return NextResponse.json(transactions);
  } catch (error) {
    console.error("Error fetching transactions:", error);
    return NextResponse.json({ error: "Failed to fetch transactions" }, { status: 500 });
  }
}

// POST /api/transactions - Cria uma nova transação
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { type, amount, note, categoryId } = body;
    // Permite data retroativa (não no futuro)
    const today = getServerDate();
    let date = today;
    if (typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
      if (body.date <= today) {
        date = body.date;
      }
    }

    // Validação básica
    if (!type || !amount || !categoryId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const transaction = await prisma.transaction.create({
      data: {
        type,
        amount: parseFloat(amount),
        date,
        note,
        categoryId,
        userId: session.user.id,
      },
      include: {
        category: true,
      },
    });

    // Recompensa por registrar transação
    const currentStats = await prisma.userStats.findUnique({
      where: { userId: session.user.id },
    });
    const previousXp = currentStats?.totalXp ?? 0;
    const newXp = previousXp + REWARDS.TRANSACTION_REGISTER.xp;
    const { level, title } = calculateLevel(newXp);

    await prisma.userStats.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        totalXp: REWARDS.TRANSACTION_REGISTER.xp,
        totalCoins: REWARDS.TRANSACTION_REGISTER.coins,
        globalStreak: 0,
        level,
        title,
      },
      update: {
        totalXp: { increment: REWARDS.TRANSACTION_REGISTER.xp },
        totalCoins: { increment: REWARDS.TRANSACTION_REGISTER.coins },
        level,
        title,
      },
    });

    logAudit({ userId: session.user.id, action: "xp_earn", amount: REWARDS.TRANSACTION_REGISTER.xp, field: "totalXp", before: previousXp, after: newXp, source: "transaction", detail: `${type}: R$${parseFloat(amount).toFixed(2)}` }).catch(() => {});

    const newBadges = await checkBadges(session.user.id, "finance");

    return NextResponse.json({
      transaction,
      xp: REWARDS.TRANSACTION_REGISTER.xp,
      coins: REWARDS.TRANSACTION_REGISTER.coins,
      newBadges: newBadges.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("Error creating transaction:", error);
    return NextResponse.json({ error: "Failed to create transaction" }, { status: 500 });
  }
}
