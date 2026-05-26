import { prisma } from "@/lib/db";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";

export interface BudgetWithProgress {
  id: string;
  name: string | null;
  amount: number;
  period: string;
  rolloverEnabled: boolean;
  startMonth: string;
  endMonth: string | null;
  active: boolean;
  color: string;
  emoji: string | null;
  notify80: boolean;
  notify100: boolean;
  createdAt: Date;
  updatedAt: Date;
  category: {
    id: string;
    name: string;
    emoji: string;
    color: string;
  } | null;
  spent: number;
  remaining: number;
  percentage: number; // 0..N — pode passar de 100
  status: "ok" | "warning" | "exceeded";
  monthYear: string;
}

/**
 * Resolve o intervalo de datas (YYYY-MM-DD..YYYY-MM-DD) coberto pelo orçamento
 * para um determinado mês de referência.
 */
function resolvePeriodRange(
  period: string,
  monthYear: string,
  vigencia?: { startMonth: string; endMonth: string | null },
): { start: string; end: string } {
  const [y, m] = monthYear.split("-").map(Number);
  if (period === "yearly") {
    let start = `${y}-01-01`;
    let end = `${y}-12-31`;
    // Clampa à vigência: não soma meses fora do período de validade do orçamento.
    if (vigencia?.startMonth && vigencia.startMonth >= `${y}-01` && vigencia.startMonth <= `${y}-12`) {
      start = `${vigencia.startMonth}-01`;
    }
    if (vigencia?.endMonth && vigencia.endMonth >= `${y}-01` && vigencia.endMonth <= `${y}-12`) {
      const [ey, em] = vigencia.endMonth.split("-").map(Number);
      const lastDay = new Date(ey, em, 0).getDate();
      end = `${vigencia.endMonth}-${String(lastDay).padStart(2, "0")}`;
    }
    return { start, end };
  }
  if (period === "weekly") {
    // Mês corrente → semana atual; outro mês → semana do último dia daquele mês,
    // para o gasto semanal ficar coerente com o mês que está sendo visualizado.
    const now = new Date();
    const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const ref = monthYear === currentYM ? now : new Date(y, m, 0);
    const dow = ref.getDay();
    const offsetToMonday = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(ref);
    monday.setDate(ref.getDate() + offsetToMonday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { start: fmt(monday), end: fmt(sunday) };
  }
  // monthly default
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${y}-${String(m).padStart(2, "0")}-01`,
    end: `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
}

/**
 * Filtra orçamentos vigentes para um mês: ativos, com startMonth <= mês e
 * (endMonth null OR endMonth >= mês).
 */
function isActiveForMonth(
  budget: { active: boolean; startMonth: string; endMonth: string | null },
  monthYear: string,
): boolean {
  if (!budget.active) return false;
  if (budget.startMonth > monthYear) return false;
  if (budget.endMonth && budget.endMonth < monthYear) return false;
  return true;
}

/**
 * Soma o gasto efetivo (apenas type=expense) num intervalo, cobrindo
 * Transactions manuais. Quando Open Finance volta, soma também
 * PluggyTransaction filtrada (já garantido pela flag).
 */
async function sumExpensesInRange(
  userId: string,
  start: string,
  end: string,
  categoryId: string | null,
): Promise<number> {
  const manual = await prisma.transaction.findMany({
    where: {
      userId,
      type: "expense",
      date: { gte: start, lte: end },
      ...(categoryId ? { categoryId } : {}),
      // Ajustes manuais de saldo não são gasto real — fora do orçamento.
      NOT: { sourceRef: "balance-adjustment" },
    },
    select: { amount: true },
  });
  let total = manual.reduce((sum, t) => sum + t.amount, 0);

  if (OPEN_FINANCE_ENABLED) {
    const pluggy = await prisma.pluggyTransaction.findMany({
      where: {
        transactionId: null,
        date: { gte: start, lte: end },
        type: "DEBIT",
        pluggyAccount: {
          pluggyItem: { userId, status: { not: "DISCONNECTED" } },
        },
      },
      select: { amount: true },
    });
    total += pluggy.reduce((sum, t) => sum + Math.abs(t.amount), 0);
  }

  return total;
}

/**
 * Lista os orçamentos do usuário para um determinado mês com progresso real.
 */
export async function listBudgetsWithProgress(
  userId: string,
  monthYear: string,
): Promise<BudgetWithProgress[]> {
  const budgets = await prisma.budget.findMany({
    where: { userId },
    include: {
      category: {
        select: { id: true, name: true, emoji: true, color: true },
      },
    },
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
  });

  const visible = budgets.filter((b) => isActiveForMonth(b, monthYear));

  const results: BudgetWithProgress[] = [];
  for (const budget of visible) {
    const { start, end } = resolvePeriodRange(budget.period, monthYear, {
      startMonth: budget.startMonth,
      endMonth: budget.endMonth,
    });
    const spent = await sumExpensesInRange(userId, start, end, budget.categoryId);
    const remaining = budget.amount - spent;
    const percentage = budget.amount > 0 ? (spent / budget.amount) * 100 : 0;

    let status: "ok" | "warning" | "exceeded" = "ok";
    if (percentage >= 100) status = "exceeded";
    else if (percentage >= 80) status = "warning";

    results.push({
      ...budget,
      spent,
      remaining,
      percentage,
      status,
      monthYear,
    });
  }

  return results;
}

/**
 * Calcula gasto pontual de um único orçamento — usado pelo cron de alertas.
 */
export async function computeBudgetSpent(
  budgetId: string,
  monthYear: string,
): Promise<number> {
  const budget = await prisma.budget.findUnique({
    where: { id: budgetId },
    select: {
      userId: true,
      categoryId: true,
      period: true,
      startMonth: true,
      endMonth: true,
      active: true,
    },
  });
  if (!budget) return 0;
  if (!isActiveForMonth(budget, monthYear)) return 0;
  const { start, end } = resolvePeriodRange(budget.period, monthYear, {
    startMonth: budget.startMonth,
    endMonth: budget.endMonth,
  });
  return sumExpensesInRange(budget.userId, start, end, budget.categoryId);
}

/**
 * Garante que um BudgetAlert para (budgetId, threshold, monthYear) só existe
 * uma vez. Retorna o alerta criado ou null se já existia.
 */
export async function ensureBudgetAlert(
  budgetId: string,
  threshold: number,
  monthYear: string,
  channel: "whatsapp" | "in_app" | "email",
) {
  try {
    return await prisma.budgetAlert.create({
      data: {
        budgetId,
        threshold,
        monthYear,
        channel,
      },
    });
  } catch {
    // Unique constraint — alerta deste mês já foi disparado
    return null;
  }
}
