import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { getServerDate } from "@/lib/server-date";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import {
  transactionCreateSchema,
  transactionListQuerySchema,
} from "@/lib/validations/finance";
import {
  parseQuery,
  requireAuth,
  serverError,
  withValidation,
} from "@/lib/api-helpers";
import { rateLimit } from "@/lib/rate-limit";

// GET /api/transactions - Retorna transações filtradas por data
export async function GET(request: NextRequest) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;

  const query = parseQuery(request, transactionListQuerySchema);
  if (!query.ok) return query.response;

  try {
    const { date, month, limit, offset } = query.data;
    const whereClause: {
      userId: string;
      date?: string | { gte: string; lte: string };
    } = { userId: authed.session.user.id };

    if (date) {
      whereClause.date = date;
    } else if (month) {
      const [year, monthNum] = month.split("-");
      whereClause.date = {
        gte: `${year}-${monthNum}-01`,
        lte: `${year}-${monthNum}-31`,
      };
    }

    const transactions = await prisma.transaction.findMany({
      where: whereClause,
      include: { category: true },
      orderBy: { date: "desc" },
      take: limit,
      skip: offset,
    });

    return NextResponse.json(transactions);
  } catch (error) {
    return serverError("fetch transactions", error);
  }
}

// POST /api/transactions - Cria uma nova transação
export const POST = withValidation(
  transactionCreateSchema,
  async (data, session) => {
    const userId = session.user.id;

    const limited = rateLimit(`tx-create:${userId}`, 60, 60_000);
    if (!limited.success) {
      return NextResponse.json(
        { error: "Rate limit excedido. Tente novamente em instantes." },
        { status: 429 },
      );
    }

    try {
      const today = getServerDate();
      const date =
        data.date && data.date <= today ? data.date : today;

      const category = await prisma.category.findFirst({
        where: {
          id: data.categoryId,
          OR: [{ userId }, { isDefault: true }],
        },
        select: { id: true },
      });
      if (!category) {
        return NextResponse.json(
          { error: "Categoria não encontrada" },
          { status: 404 },
        );
      }

      const transaction = await prisma.transaction.create({
        data: {
          type: data.type,
          amount: data.amount,
          date,
          note: data.note ?? null,
          categoryId: data.categoryId,
          userId,
          ...(data.currency ? { currency: data.currency } : {}),
          ...(data.source ? { source: data.source } : {}),
          ...(data.sourceRef ? { sourceRef: data.sourceRef } : {}),
        },
        include: { category: true },
      });

      // Recompensa por registrar transação
      const currentStats = await prisma.userStats.findUnique({
        where: { userId },
      });
      const previousXp = currentStats?.totalXp ?? 0;
      const newXp = previousXp + REWARDS.TRANSACTION_REGISTER.xp;
      const { level, title } = calculateLevel(newXp);

      await prisma.userStats.upsert({
        where: { userId },
        create: {
          userId,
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

      logAudit({
        userId,
        action: "xp_earn",
        amount: REWARDS.TRANSACTION_REGISTER.xp,
        field: "totalXp",
        before: previousXp,
        after: newXp,
        source: "transaction",
        detail: `${data.type}: R$${data.amount.toFixed(2)}`,
      }).catch(() => {});

      const newBadges = await checkBadges(userId, "finance");

      return NextResponse.json({
        transaction,
        xp: REWARDS.TRANSACTION_REGISTER.xp,
        coins: REWARDS.TRANSACTION_REGISTER.coins,
        newBadges: newBadges.map((u) => ({
          ...u.badge,
          unlockedAt: u.unlockedAt.toISOString(),
        })),
      });
    } catch (error) {
      return serverError("create transaction", error);
    }
  },
);
