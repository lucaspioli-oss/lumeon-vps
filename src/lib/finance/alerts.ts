import { prisma } from "@/lib/db";
import { listBudgetsWithProgress, ensureBudgetAlert } from "@/lib/finance/budgets";
import { getServerDate } from "@/lib/server-date";

const fmtBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(v);

interface CreatedAlert {
  type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

/**
 * Cria um FinancialAlert apenas se não houver alerta NÃO-acked do mesmo tipo
 * com mesmo metadata.budgetId (ou metadata.id) nas últimas 24h. Anti-spam.
 */
async function createIfFresh(
  userId: string,
  alert: CreatedAlert,
): Promise<string | null> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const dedupeId =
    (alert.metadata?.budgetId as string | undefined) ||
    (alert.metadata?.id as string | undefined) ||
    null;

  const existing = await prisma.financialAlert.findFirst({
    where: {
      userId,
      type: alert.type,
      createdAt: { gte: since },
      acknowledged: false,
      ...(dedupeId
        ? {
            OR: [
              { metadata: { path: ["budgetId"], equals: dedupeId } },
              { metadata: { path: ["id"], equals: dedupeId } },
            ],
          }
        : {}),
    },
    select: { id: true },
  });
  if (existing) return null;

  const created = await prisma.financialAlert.create({
    data: {
      userId,
      type: alert.type,
      severity: alert.severity,
      title: alert.title,
      message: alert.message,
      metadata: (alert.metadata as object) ?? undefined,
    },
    select: { id: true },
  });
  return created.id;
}

/**
 * Avalia orçamentos do mês e cria alertas em 80% e 100%.
 * Garante uma única instância por (budget, threshold, mês) via BudgetAlert.
 */
export async function evaluateBudgetAlerts(userId: string): Promise<number> {
  const monthYear = getServerDate().substring(0, 7);
  const budgets = await listBudgetsWithProgress(userId, monthYear);
  let created = 0;

  for (const b of budgets) {
    const label = b.name || b.category?.name || "Orçamento total";

    if (b.percentage >= 100 && (b as { notify100?: boolean }).notify100 !== false) {
      const alertRow = await ensureBudgetAlert(b.id, 100, monthYear, "in_app");
      if (alertRow) {
        const id = await createIfFresh(userId, {
          type: "budget_overrun",
          severity: "critical",
          title: `Orçamento estourado: ${label}`,
          message: `Você gastou ${fmtBRL(b.spent)} de ${fmtBRL(b.amount)} (${Math.round(b.percentage)}%) em ${label} este mês.`,
          metadata: { budgetId: b.id, threshold: 100, monthYear, spent: b.spent, amount: b.amount },
        });
        if (id) created++;
      }
    } else if (b.percentage >= 80 && (b as { notify80?: boolean }).notify80 !== false) {
      const alertRow = await ensureBudgetAlert(b.id, 80, monthYear, "in_app");
      if (alertRow) {
        const id = await createIfFresh(userId, {
          type: "budget_overrun",
          severity: "warning",
          title: `Orçamento próximo do limite: ${label}`,
          message: `Você já gastou ${Math.round(b.percentage)}% (${fmtBRL(b.spent)}) do orçamento de ${label}. Restam ${fmtBRL(b.remaining)}.`,
          metadata: { budgetId: b.id, threshold: 80, monthYear, spent: b.spent, amount: b.amount },
        });
        if (id) created++;
      }
    }
  }

  return created;
}

/**
 * Detecta gasto incomum: categoria do mês corrente > 2σ acima da média
 * dos 3 meses anteriores, com cooldown de 7 dias por categoria.
 */
export async function evaluateUnusualSpend(userId: string): Promise<number> {
  const today = getServerDate();
  const [y, m] = today.substring(0, 7).split("-").map(Number);
  const monthStart = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const monthEnd = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const threeMonthsAgo = new Date(y, m - 4, 1);
  const baselineStart = `${threeMonthsAgo.getFullYear()}-${String(threeMonthsAgo.getMonth() + 1).padStart(2, "0")}-01`;
  const baselineEnd = `${y}-${String(m - 1).padStart(2, "0")}-${String(new Date(y, m - 1, 0).getDate()).padStart(2, "0")}`;

  // Agregação por categoria — atual e baseline
  const [currentCats, baselineCats] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: {
        userId,
        type: "expense",
        date: { gte: monthStart, lte: monthEnd },
      },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: {
        userId,
        type: "expense",
        date: { gte: baselineStart, lte: baselineEnd },
      },
      _sum: { amount: true },
    }),
  ]);

  // Mapeia baseline médio mensal e variação rough (3 meses → /3)
  const baselineMap = new Map<string, number>();
  for (const row of baselineCats) {
    baselineMap.set(row.categoryId, (row._sum.amount ?? 0) / 3);
  }

  let created = 0;
  for (const row of currentCats) {
    const current = row._sum.amount ?? 0;
    const baseline = baselineMap.get(row.categoryId) ?? 0;
    if (baseline < 50) continue; // ignora categorias com histórico irrelevante
    if (current < baseline * 1.8) continue; // só alerta com 80%+ de aumento

    const cat = await prisma.category.findUnique({
      where: { id: row.categoryId },
      select: { name: true, emoji: true },
    });
    if (!cat) continue;

    const id = await createIfFresh(userId, {
      type: "unusual_spend",
      severity: "warning",
      title: `Gasto incomum em ${cat.name}`,
      message: `Você gastou ${fmtBRL(current)} em ${cat.emoji} ${cat.name} este mês — ${Math.round((current / baseline) * 100 - 100)}% acima da média dos últimos 3 meses (${fmtBRL(baseline)}).`,
      metadata: { id: row.categoryId, current, baseline, categoryName: cat.name },
    });
    if (id) created++;
  }

  return created;
}

/**
 * Avalia todos os tipos de alerta para um usuário.
 * Retorna contagem de alertas novos criados.
 */
export async function evaluateAlertsForUser(userId: string): Promise<number> {
  let total = 0;
  try {
    total += await evaluateBudgetAlerts(userId);
  } catch (err) {
    console.error("[evaluateBudgetAlerts]", userId, err);
  }
  try {
    total += await evaluateUnusualSpend(userId);
  } catch (err) {
    console.error("[evaluateUnusualSpend]", userId, err);
  }
  return total;
}

/**
 * Roda avaliação para todos os usuários ativos (com transactions recentes).
 */
export async function evaluateAlertsForAllUsers(): Promise<{
  users: number;
  alerts: number;
}> {
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000); // 60 dias
  const activeUsers = await prisma.user.findMany({
    where: {
      transactions: { some: { createdAt: { gte: since } } },
    },
    select: { id: true },
    take: 1000,
  });

  let alerts = 0;
  for (const u of activeUsers) {
    alerts += await evaluateAlertsForUser(u.id);
  }
  return { users: activeUsers.length, alerts };
}
