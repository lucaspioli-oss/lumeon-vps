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
import { getUserCurrency } from "@/lib/finance/currency";
import {
  applyTransactionEffect,
  ensureTransferCategoryId,
  getDefaultBankAccountId,
  resolveOrCreateCategory,
  validateTransfer,
} from "@/lib/finance-engine";

// GET /api/transactions
export async function GET(request: NextRequest) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;

  const query = parseQuery(request, transactionListQuerySchema);
  if (!query.ok) return query.response;

  try {
    const { date, month, limit, offset } = query.data;
    const url = new URL(request.url);
    const scopeParam = url.searchParams.get("scope");
    const whereClause: Record<string, unknown> = { userId: authed.session.user.id };

    if (date) {
      whereClause.date = date;
    } else if (month) {
      const [year, monthNum] = month.split("-");
      whereClause.date = {
        gte: `${year}-${monthNum}-01`,
        lte: `${year}-${monthNum}-31`,
      };
    }

    // Filtro de scope: limita a transações cuja bankAccount tem o scope correspondente.
    if (scopeParam === "personal" || scopeParam === "business") {
      const accs = await prisma.bankAccount.findMany({
        where: { userId: authed.session.user.id, scope: scopeParam },
        select: { id: true },
      });
      const ids = accs.map((a) => a.id);
      whereClause.bankAccountId = { in: ids };
    }

    // Oculta ajustes manuais de saldo do histórico (não são transações de fluxo).
    whereClause.OR = [
      { sourceRef: null },
      { sourceRef: { not: "balance-adjustment" } },
    ];

    const transactions = await prisma.transaction.findMany({
      where: whereClause,
      include: {
        category: true,
        bankAccount: { select: { id: true, name: true, color: true, emoji: true } },
        toBankAccount: { select: { id: true, name: true, color: true, emoji: true } },
        creditCard: { select: { id: true, name: true, color: true, emoji: true } },
      },
      orderBy: { date: "desc" },
      take: limit,
      skip: offset,
    });

    return NextResponse.json(transactions);
  } catch (error) {
    return serverError("fetch transactions", error);
  }
}

// POST /api/transactions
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
      const date = data.date && data.date <= today ? data.date : today;

      // Para transfer, usa categoria "Transferência" automaticamente
      let categoryId = data.categoryId ?? null;
      if (data.type === "transfer") {
        try {
          validateTransfer({
            amount: data.amount,
            bankAccountId: data.bankAccountId ?? null,
            toBankAccountId: data.toBankAccountId ?? null,
          });
        } catch (e) {
          return NextResponse.json(
            { error: e instanceof Error ? e.message : "Transferência inválida" },
            { status: 400 },
          );
        }
        categoryId = await ensureTransferCategoryId(prisma, userId);
      } else if (categoryId) {
        const cat = await prisma.category.findFirst({
          where: { id: categoryId, OR: [{ userId }, { isDefault: true }] },
          select: { id: true },
        });
        if (!cat) {
          return NextResponse.json({ error: "Categoria não encontrada" }, { status: 404 });
        }
      } else if (data.categoryHint) {
        // Sem categoryId mas com hint → cria/resolve categoria automaticamente.
        categoryId = await resolveOrCreateCategory(prisma, userId, data.categoryHint);
      } else {
        return NextResponse.json({ error: "Categoria é obrigatória" }, { status: 400 });
      }

      // Resolve bankAccountId: se não foi enviado e for income/expense, usa default
      let bankAccountId = data.bankAccountId ?? null;
      if (!bankAccountId && (data.type === "income" || data.type === "expense")) {
        bankAccountId = await getDefaultBankAccountId(prisma, userId);
      }

      // Carimbo server-side da moeda de conta (não confia no client — ignora data.currency).
      const currency = await getUserCurrency(userId);

      // Cria transação + atualiza saldos atomicamente
      const result = await prisma.$transaction(async (tx) => {
        const created = await tx.transaction.create({
          data: {
            type: data.type,
            amount: data.amount,
            date,
            note: data.note ?? null,
            categoryId: categoryId!,
            userId,
            bankAccountId,
            toBankAccountId: data.toBankAccountId ?? null,
            creditCardId: data.creditCardId ?? null,
            currency,
            ...(data.source ? { source: data.source } : {}),
            ...(data.sourceRef ? { sourceRef: data.sourceRef } : {}),
          },
          include: {
            category: true,
            bankAccount: { select: { id: true, name: true, color: true, emoji: true } },
            toBankAccount: { select: { id: true, name: true, color: true, emoji: true } },
          },
        });

        await applyTransactionEffect(tx, {
          type: data.type as "income" | "expense" | "transfer",
          amount: data.amount,
          bankAccountId: bankAccountId ?? null,
          toBankAccountId: data.toBankAccountId ?? null,
        });

        return created;
      });

      // Recompensa por registrar transação (não para transfers — não é nova movimentação real)
      if (data.type !== "transfer") {
        const currentStats = await prisma.userStats.findUnique({ where: { userId } });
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
      }

      const newBadges = data.type !== "transfer" ? await checkBadges(userId, "finance") : [];

      return NextResponse.json({
        transaction: result,
        xp: data.type !== "transfer" ? REWARDS.TRANSACTION_REGISTER.xp : 0,
        coins: data.type !== "transfer" ? REWARDS.TRANSACTION_REGISTER.coins : 0,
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
