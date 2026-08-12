import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DEFAULT_CATEGORIES, REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { getDefaultBankAccountId } from "@/lib/finance-engine";
import { getServerDate } from "@/lib/server-date";
import { requireActivePlan } from "@/lib/require-plan";

const MAX_TRANSACTIONS = 500;

interface ImportTransaction {
  date: string;
  description: string;
  amount: number;
  type: "income" | "expense";
  categoryId?: string | null;
}

export async function POST(req: Request) {
  const planCheck = await requireActivePlan();
  if (planCheck.blocked) return planCheck.response;
  const session = planCheck.session;

  const userId = session.user.id;

  let body: { transactions: ImportTransaction[]; bankAccountId?: string };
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
    // Conta de destino: a escolhida pelo usuário (se pertencer a ele) ou a default.
    // Sem conta, BankAccount.balance não reflete os lançamentos importados.
    let defaultBankAccountId = await getDefaultBankAccountId(prisma, userId);
    if (body.bankAccountId) {
      const owned = await prisma.bankAccount.findFirst({
        where: { id: body.bankAccountId, userId },
        select: { id: true },
      });
      if (owned) defaultBankAccountId = owned.id;
    }

    // Dedupe server-side: ignora lançamentos que já existem (mesma data+valor+nota)
    // e duplicatas dentro do próprio lote. Não confiar só na seleção do cliente,
    // senão dá pra duplicar lançamentos e inflar o saldo.
    const fp = (d: string, a: number, n: string | null) =>
      `${d}|${a.toFixed(2)}|${(n ?? "").trim().toLowerCase()}`;

    const importDates = transactions.map((t) => t.date).filter(Boolean).sort();
    let existingFps = new Set<string>();
    if (importDates.length > 0) {
      const existing = await prisma.transaction.findMany({
        where: { userId, date: { gte: importDates[0], lte: importDates[importDates.length - 1] } },
        select: { date: true, amount: true, note: true },
      });
      existingFps = new Set(existing.map((e) => fp(e.date, e.amount, e.note)));
    }

    const today = getServerDate();
    const seen = new Set<string>();
    let skipped = 0;

    // Delta líquido (income - expense) a aplicar no saldo da conta default.
    let netDelta = 0;
    const dataToInsert = transactions
      .filter((t) => {
        if (!t.date || t.date > today) {
          skipped++;
          return false; // ignora datas inválidas/futuras
        }
        const key = fp(t.date, t.amount, t.description);
        if (existingFps.has(key) || seen.has(key)) {
          skipped++;
          return false; // já existe ou repetida no lote
        }
        seen.add(key);
        return true;
      })
      .map((t) => {
        const categoryId =
          t.categoryId && validCategoryIds.has(t.categoryId) ? t.categoryId : fallbackCategory.id;
        if (t.type === "income") netDelta += t.amount;
        else if (t.type === "expense") netDelta -= t.amount;
        return {
          type: t.type,
          amount: t.amount,
          date: t.date,
          note: t.description,
          categoryId,
          userId,
          bankAccountId: defaultBankAccountId,
          source: "import" as const,
        };
      });

    if (dataToInsert.length === 0) {
      return NextResponse.json({ imported: 0, skipped, xp: 0, newBadges: [] });
    }

    const result = await prisma.$transaction(async (tx) => {
      const created = await tx.transaction.createMany({ data: dataToInsert });

      if (defaultBankAccountId && netDelta !== 0) {
        await tx.bankAccount.update({
          where: { id: defaultBankAccountId },
          data: { balance: { increment: netDelta } },
        });
      }

      return created;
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
      skipped,
      xp: totalXp,
      newBadges: newBadges.map((u) => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("[import/confirm] Error:", error);
    return NextResponse.json({ error: "Erro ao importar transações" }, { status: 500 });
  }
}
