import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DEFAULT_CATEGORIES, REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";

const MAX_TRANSACTIONS = 500;

interface ImportTransaction {
  date: string;
  description: string;
  amount: number;
  type: "income" | "expense";
  categoryId?: string | null;
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  let body: { transactions: ImportTransaction[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const { transactions } = body;

  if (!transactions || !Array.isArray(transactions) || transactions.length === 0) {
    return NextResponse.json({ error: "Nenhuma transação para importar" }, { status: 400 });
  }

  if (transactions.length > MAX_TRANSACTIONS) {
    return NextResponse.json({ error: `Máximo de ${MAX_TRANSACTIONS} transações por importação` }, { status: 400 });
  }

  // Garante que o usuário tenha pelo menos as categorias padrão (importação não pode falhar
  // por usuário novo / categorias não carregadas no front).
  let userCategories = await prisma.category.findMany({
    where: { userId },
    select: { id: true, name: true, isDefault: true },
  });

  if (userCategories.length === 0) {
    await prisma.category.createMany({
      data: DEFAULT_CATEGORIES.map((cat) => ({
        name: cat.name,
        emoji: cat.emoji,
        color: cat.color,
        isDefault: true,
        userId,
      })),
    });
    userCategories = await prisma.category.findMany({
      where: { userId },
      select: { id: true, name: true, isDefault: true },
    });
  }

  const validCategoryIds = new Set(userCategories.map((c) => c.id));
  const fallbackCategory =
    userCategories.find((c) => c.name.toLowerCase().includes("outro")) ?? userCategories[0];

  if (!fallbackCategory) {
    // Falha defensiva — não deveria acontecer após o seed acima.
    return NextResponse.json({ error: "Não foi possível resolver categorias do usuário" }, { status: 500 });
  }

  try {
    // Bulk create — substitui categoryId inválido/vazio pelo fallback.
    const result = await prisma.transaction.createMany({
      data: transactions.map((t) => {
        const categoryId =
          t.categoryId && validCategoryIds.has(t.categoryId) ? t.categoryId : fallbackCategory.id;
        return {
          type: t.type,
          amount: t.amount,
          date: t.date,
          note: t.description,
          categoryId,
          userId,
        };
      }),
    });

    // Award XP: 2 per transaction, capped at 20
    const xpPerTx = REWARDS.TRANSACTION_REGISTER.xp;
    const totalXp = Math.min(result.count * xpPerTx, 20);

    const currentStats = await prisma.userStats.findUnique({
      where: { userId },
    });
    const previousXp = currentStats?.totalXp ?? 0;
    const newXp = previousXp + totalXp;
    const { level, title } = calculateLevel(newXp);

    await prisma.userStats.upsert({
      where: { userId },
      create: {
        userId,
        totalXp,
        totalCoins: 0,
        globalStreak: 0,
        level,
        title,
      },
      update: {
        totalXp: { increment: totalXp },
        level,
        title,
      },
    });

    logAudit({ userId, action: "xp_earn", amount: totalXp, field: "totalXp", before: previousXp, after: newXp, source: "transaction", detail: `Importação: ${result.count} transações (+${totalXp}xp)` }).catch(() => {});

    const newBadges = await checkBadges(userId, "finance");

    return NextResponse.json({
      imported: result.count,
      xp: totalXp,
      newBadges: newBadges.map((u) => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("[import/confirm] Error:", error);
    return NextResponse.json({ error: "Erro ao importar transações" }, { status: 500 });
  }
}
