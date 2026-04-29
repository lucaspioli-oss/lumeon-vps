import { prisma } from "@/lib/db";
import { getServerDate } from "@/lib/server-date";

export interface MonthlySnapshot {
  month: string;
  income: number;
  expense: number;
  balance: number;
}

/**
 * Regressão linear simples sobre uma série histórica mensal.
 * Retorna { slope, intercept, predict(monthsAhead) }
 */
function linearRegression(values: number[]) {
  const n = values.length;
  if (n < 2) {
    const last = values[n - 1] ?? 0;
    return {
      slope: 0,
      intercept: last,
      predict: (_offset: number) => last,
      r2: 0,
    };
  }

  const xs = values.map((_, i) => i);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = values.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let denom = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (values[i] - meanY);
    denom += (xs[i] - meanX) ** 2;
  }
  const slope = denom === 0 ? 0 : num / denom;
  const intercept = meanY - slope * meanX;

  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const yhat = intercept + slope * xs[i];
    ssRes += (values[i] - yhat) ** 2;
    ssTot += (values[i] - meanY) ** 2;
  }
  const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;

  return {
    slope,
    intercept,
    predict: (offset: number) => intercept + slope * (n - 1 + offset),
    r2,
  };
}

/**
 * Constrói snapshot mensal das últimas N meses (default 6).
 */
export async function getMonthlyHistory(
  userId: string,
  months = 6,
): Promise<MonthlySnapshot[]> {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth() - (months - 1), 1);
  const startStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-01`;

  const txs = await prisma.transaction.findMany({
    where: {
      userId,
      date: { gte: startStr },
    },
    select: { type: true, amount: true, date: true },
  });

  const map = new Map<string, MonthlySnapshot>();
  for (let i = 0; i < months; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() - (months - 1 - i), 1);
    const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    map.set(m, { month: m, income: 0, expense: 0, balance: 0 });
  }
  for (const tx of txs) {
    const m = tx.date.substring(0, 7);
    const entry = map.get(m);
    if (!entry) continue;
    if (tx.type === "income") entry.income += tx.amount;
    else if (tx.type === "expense") entry.expense += tx.amount;
  }
  for (const v of map.values()) v.balance = v.income - v.expense;

  return Array.from(map.values());
}

export interface MonthEndProjection {
  monthYear: string;
  spentSoFar: number;
  earnedSoFar: number;
  realizedBalance: number;
  expectedAdditionalIncome: number;
  expectedAdditionalExpense: number;
  projectedBalance: number;
  daysUntilMonthEnd: number;
  confidence: "low" | "medium" | "high";
}

/**
 * Projeta saldo do fim do mês com base no consumido até hoje + recorrências
 * pendentes + média diária do mês corrente.
 */
export async function projectMonthEndBalance(
  userId: string,
): Promise<MonthEndProjection> {
  const today = getServerDate();
  const [y, m, d] = today.split("-").map(Number);
  const monthYear = `${y}-${String(m).padStart(2, "0")}`;
  const lastDay = new Date(y, m, 0).getDate();
  const monthStart = `${monthYear}-01`;
  const monthEnd = `${monthYear}-${String(lastDay).padStart(2, "0")}`;
  const daysElapsed = d;
  const daysUntilMonthEnd = Math.max(0, lastDay - d);

  // 1. Realizado até hoje
  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      date: { gte: monthStart, lte: today },
    },
    select: { type: true, amount: true },
  });
  const spentSoFar = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);
  const earnedSoFar = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  // 2. Recorrências ativas com dia ainda no futuro
  const recurring = await prisma.recurringTransaction.findMany({
    where: { userId, active: true },
    select: { type: true, amount: true, dayOfMonth: true },
  });
  let expectedAdditionalIncome = 0;
  let expectedAdditionalExpense = 0;
  for (const r of recurring) {
    const day = Math.min(r.dayOfMonth, lastDay);
    if (day <= d) continue;
    if (r.type === "income") expectedAdditionalIncome += r.amount;
    else if (r.type === "expense") expectedAdditionalExpense += r.amount;
  }

  // 3. Projeção pelo ritmo diário do mês — só despesas (gasto contínuo)
  const dailyAvgExpense = daysElapsed > 0 ? spentSoFar / daysElapsed : 0;
  const projectedFromPace = dailyAvgExpense * daysUntilMonthEnd;
  // Mistura: o maior entre soma de recorrências e projeção de ritmo
  const finalExpectedExpense = Math.max(
    expectedAdditionalExpense,
    projectedFromPace * 0.85, // 85% para evitar overshoot quando ritmo é alto
  );

  const projectedBalance =
    earnedSoFar + expectedAdditionalIncome - spentSoFar - finalExpectedExpense;

  let confidence: "low" | "medium" | "high" = "medium";
  if (daysElapsed < 5) confidence = "low";
  else if (daysElapsed > 20) confidence = "high";

  return {
    monthYear,
    spentSoFar,
    earnedSoFar,
    realizedBalance: earnedSoFar - spentSoFar,
    expectedAdditionalIncome,
    expectedAdditionalExpense: finalExpectedExpense,
    projectedBalance,
    daysUntilMonthEnd,
    confidence,
  };
}

/**
 * Forecast de meses futuros via regressão linear.
 */
export async function forecastMonthlyBalance(
  userId: string,
  monthsAhead = 3,
): Promise<{ month: string; expectedIncome: number; expectedExpense: number; expectedBalance: number; confidence: number }[]> {
  const history = await getMonthlyHistory(userId, 6);
  const incomeReg = linearRegression(history.map((h) => h.income));
  const expenseReg = linearRegression(history.map((h) => h.expense));

  const today = new Date();
  const results = [];
  for (let i = 1; i <= monthsAhead; i++) {
    const future = new Date(today.getFullYear(), today.getMonth() + i, 1);
    const month = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, "0")}`;
    const expectedIncome = Math.max(0, incomeReg.predict(i));
    const expectedExpense = Math.max(0, expenseReg.predict(i));
    results.push({
      month,
      expectedIncome,
      expectedExpense,
      expectedBalance: expectedIncome - expectedExpense,
      confidence: Math.max(0, Math.min(1, (incomeReg.r2 + expenseReg.r2) / 2)),
    });
  }
  return results;
}
