import { prisma } from "@/lib/db";

export interface GoalProjection {
  monthsRemaining: number | null;
  monthlyContributionNeeded: number | null;
  monthlyContributionPace: number | null;
  isOnTrack: boolean | null;
  projectedDate: string | null; // YYYY-MM-DD
}

const daysBetween = (a: string, b: string): number => {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  const da = new Date(y1, m1 - 1, d1);
  const db = new Date(y2, m2 - 1, d2);
  return Math.round((db.getTime() - da.getTime()) / (1000 * 60 * 60 * 24));
};

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const addMonths = (ymd: string, monthsAhead: number): string => {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setMonth(date.getMonth() + Math.ceil(monthsAhead));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

/**
 * Projeta a evolução de uma meta com base no ritmo histórico de aportes
 * e na meta de tempo. Retorna nulls quando não há dados suficientes.
 */
export async function projectGoalCompletion(goalId: string): Promise<GoalProjection> {
  const goal = await prisma.financialGoal.findUnique({
    where: { id: goalId },
    include: {
      contributions: {
        orderBy: { date: "asc" },
        select: { amount: true, date: true },
      },
    },
  });

  if (!goal) {
    return {
      monthsRemaining: null,
      monthlyContributionNeeded: null,
      monthlyContributionPace: null,
      isOnTrack: null,
      projectedDate: null,
    };
  }

  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  const today = todayStr();

  // Pace histórico: total aportado / meses transcorridos desde startDate
  const monthsElapsed = Math.max(
    1,
    daysBetween(goal.startDate, today) / 30,
  );
  const totalContributed = goal.contributions.reduce(
    (sum, c) => sum + c.amount,
    0,
  );
  const monthlyContributionPace =
    monthsElapsed > 0 ? totalContributed / monthsElapsed : null;

  // Quanto precisa aportar/mês para bater a meta na data alvo?
  let monthlyContributionNeeded: number | null = null;
  let monthsRemaining: number | null = null;
  if (goal.targetDate) {
    const daysToTarget = daysBetween(today, goal.targetDate);
    if (daysToTarget > 0) {
      monthsRemaining = daysToTarget / 30;
      monthlyContributionNeeded = remaining / Math.max(1, monthsRemaining);
    } else if (daysToTarget <= 0 && remaining > 0) {
      // já passou da targetDate
      monthsRemaining = 0;
      monthlyContributionNeeded = remaining;
    }
  }

  // On-track: pace >= necessidade
  let isOnTrack: boolean | null = null;
  if (monthlyContributionNeeded !== null && monthlyContributionPace !== null) {
    isOnTrack = monthlyContributionPace >= monthlyContributionNeeded;
  }

  // Projeção de data conclusão se manter o ritmo atual
  let projectedDate: string | null = null;
  if (monthlyContributionPace && monthlyContributionPace > 0 && remaining > 0) {
    const monthsAtPace = remaining / monthlyContributionPace;
    projectedDate = addMonths(today, monthsAtPace);
  }

  return {
    monthsRemaining,
    monthlyContributionNeeded,
    monthlyContributionPace,
    isOnTrack,
    projectedDate,
  };
}
