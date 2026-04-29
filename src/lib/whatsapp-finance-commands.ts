/**
 * Comandos slash de finanças para o bot WhatsApp.
 *
 * Disparados deterministicamente quando a mensagem do usuário começa com `/`,
 * antes da classificação por IA. Devolve string formatada ou null se a
 * mensagem não for um comando reconhecido.
 */
import { prisma } from "@/lib/db";
import { getServerDate } from "@/lib/server-date";
import { listBudgetsWithProgress } from "@/lib/finance/budgets";
import { projectMonthEndBalance } from "@/lib/finance/projections";

const fmtBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(v);

const fmtBRLShort = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(v);

export interface FinanceCommandResult {
  reply: string;
}

const stripDiacritics = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "");

const COMMAND_ALIASES: Record<string, string> = {
  saldo: "saldo",
  gasto: "gastos",
  gastos: "gastos",
  fatura: "fatura",
  faturas: "fatura",
  cartao: "fatura",
  cartoes: "fatura",
  orcamento: "orcamento",
  orcamentos: "orcamento",
  budget: "orcamento",
  budgets: "orcamento",
  meta: "meta",
  metas: "meta",
  goal: "meta",
  goals: "meta",
  extrato: "extrato",
  hoje: "hoje",
};

/**
 * Detecta se a mensagem é um comando finance e devolve resposta formatada.
 * null = não é um comando (rota normal por IA segue).
 */
export async function tryHandleFinanceCommand(
  rawText: string,
  userId: string,
): Promise<FinanceCommandResult | null> {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith("/")) return null;
  const tokens = trimmed
    .slice(1)
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return null;
  const cmd = stripDiacritics(tokens[0].toLowerCase());
  const canonical = COMMAND_ALIASES[cmd];
  if (!canonical) return null;

  switch (canonical) {
    case "saldo":
      return { reply: await replySaldo(userId) };
    case "gastos":
      return { reply: await replyGastos(userId) };
    case "fatura":
      return { reply: replyFaturaPaused() };
    case "orcamento":
      return { reply: await replyOrcamentos(userId) };
    case "meta":
      return { reply: await replyMetas(userId) };
    case "extrato": {
      const limit = parseInt(tokens[1] ?? "10", 10) || 10;
      return { reply: await replyExtrato(userId, Math.min(20, Math.max(1, limit))) };
    }
    case "hoje":
      return { reply: await replyHoje(userId) };
    default:
      return null;
  }
}

async function replySaldo(userId: string): Promise<string> {
  const today = getServerDate();
  const monthStart = `${today.substring(0, 7)}-01`;
  const [allTx, monthTx] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId },
      select: { type: true, amount: true },
    }),
    prisma.transaction.findMany({
      where: { userId, date: { gte: monthStart, lte: today } },
      select: { type: true, amount: true },
    }),
  ]);

  const totalBalance = allTx.reduce(
    (sum, t) => sum + (t.type === "income" ? t.amount : -t.amount),
    0,
  );
  const monthIncome = monthTx
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);
  const monthExpense = monthTx
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);
  const monthBalance = monthIncome - monthExpense;

  const lines = [
    `💰 *Saldo*`,
    ``,
    `Acumulado: ${fmtBRL(totalBalance)}`,
    `Mês corrente: ${monthBalance >= 0 ? "+" : ""}${fmtBRL(monthBalance)}`,
    `   Entradas: ${fmtBRL(monthIncome)}`,
    `   Saídas: ${fmtBRL(monthExpense)}`,
  ];
  return lines.join("\n");
}

async function replyGastos(userId: string): Promise<string> {
  const today = getServerDate();
  const monthStart = `${today.substring(0, 7)}-01`;
  const txs = await prisma.transaction.findMany({
    where: {
      userId,
      type: "expense",
      date: { gte: monthStart, lte: today },
    },
    include: { category: { select: { name: true, emoji: true } } },
  });

  const todayTotal = txs
    .filter((t) => t.date === today)
    .reduce((sum, t) => sum + t.amount, 0);
  const monthTotal = txs.reduce((sum, t) => sum + t.amount, 0);

  // Top categorias do mês
  const byCat = new Map<string, { name: string; emoji: string; total: number }>();
  for (const t of txs) {
    const key = t.categoryId;
    const existing = byCat.get(key) || {
      name: t.category?.name ?? "Outros",
      emoji: t.category?.emoji ?? "📦",
      total: 0,
    };
    existing.total += t.amount;
    byCat.set(key, existing);
  }
  const topCats = Array.from(byCat.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);

  const lines = [
    `📊 *Gastos*`,
    ``,
    `Hoje: ${fmtBRL(todayTotal)}`,
    `Mês: ${fmtBRL(monthTotal)} (${txs.length} lançamentos)`,
  ];
  if (topCats.length > 0) {
    lines.push(``, `*Top categorias:*`);
    for (const c of topCats) {
      lines.push(`${c.emoji} ${c.name}: ${fmtBRL(c.total)}`);
    }
  }
  return lines.join("\n");
}

function replyFaturaPaused(): string {
  return [
    `💳 *Cartão*`,
    ``,
    `A integração com Open Finance está temporariamente desativada — sem acesso automático a faturas dos bancos.`,
    `Em breve traremos rastreamento manual de cartões aqui.`,
  ].join("\n");
}

async function replyOrcamentos(userId: string): Promise<string> {
  const monthYear = getServerDate().substring(0, 7);
  const budgets = await listBudgetsWithProgress(userId, monthYear);
  if (budgets.length === 0) {
    return [
      `🎯 *Orçamentos*`,
      ``,
      `Você ainda não tem orçamentos. Crie um em lumeonapp.com/finance/orcamentos para acompanhar tetos por categoria.`,
    ].join("\n");
  }
  const lines = [`🎯 *Orçamentos do mês*`, ``];
  for (const b of budgets.slice(0, 8)) {
    const label = b.name || b.category?.name || "Orçamento total";
    const emoji =
      b.status === "exceeded" ? "🔴" : b.status === "warning" ? "🟡" : "🟢";
    lines.push(
      `${emoji} ${label}: ${Math.round(b.percentage)}% (${fmtBRLShort(b.spent)} de ${fmtBRLShort(b.amount)})`,
    );
  }
  if (budgets.length > 8) lines.push(`+ ${budgets.length - 8} outros`);
  return lines.join("\n");
}

async function replyMetas(userId: string): Promise<string> {
  const goals = await prisma.financialGoal.findMany({
    where: { userId, status: "active" },
    take: 10,
    orderBy: { createdAt: "desc" },
  });
  if (goals.length === 0) {
    return [
      `🏆 *Metas*`,
      ``,
      `Você ainda não tem metas ativas. Crie uma em lumeonapp.com/finance/metas para começar a juntar com propósito.`,
    ].join("\n");
  }
  const lines = [`🏆 *Metas ativas*`, ``];
  for (const g of goals) {
    const pct =
      g.targetAmount > 0
        ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100))
        : 0;
    lines.push(
      `${g.emoji} ${g.title}: ${pct}% (${fmtBRLShort(g.currentAmount)}/${fmtBRLShort(g.targetAmount)})`,
    );
  }
  return lines.join("\n");
}

async function replyExtrato(userId: string, limit: number): Promise<string> {
  const txs = await prisma.transaction.findMany({
    where: { userId },
    take: limit,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    include: { category: { select: { name: true, emoji: true } } },
  });
  if (txs.length === 0) {
    return `📋 *Extrato*\n\nNenhuma transação registrada ainda.`;
  }
  const lines = [`📋 *Últimos ${txs.length} lançamentos*`, ``];
  for (const t of txs) {
    const sign = t.type === "income" ? "+" : "−";
    const dateLabel = t.date.split("-").reverse().slice(0, 2).join("/");
    lines.push(
      `${dateLabel} ${t.category?.emoji ?? "📦"} ${t.note ?? t.category?.name ?? "—"}  ${sign}${fmtBRLShort(t.amount)}`,
    );
  }
  return lines.join("\n");
}

async function replyHoje(userId: string): Promise<string> {
  const today = getServerDate();
  const txs = await prisma.transaction.findMany({
    where: { userId, date: today },
    include: { category: { select: { name: true, emoji: true } } },
    orderBy: { createdAt: "desc" },
  });
  if (txs.length === 0) {
    return `📅 *Hoje*\n\nSem lançamentos hoje.`;
  }
  const income = txs
    .filter((t) => t.type === "income")
    .reduce((s, t) => s + t.amount, 0);
  const expense = txs
    .filter((t) => t.type === "expense")
    .reduce((s, t) => s + t.amount, 0);
  const lines = [
    `📅 *Hoje (${today.split("-").reverse().join("/")})*`,
    ``,
    `${fmtBRL(income)} entrou · ${fmtBRL(expense)} saiu`,
    ``,
  ];
  for (const t of txs) {
    const sign = t.type === "income" ? "+" : "−";
    lines.push(
      `${t.category?.emoji ?? "📦"} ${t.note ?? t.category?.name ?? "—"}  ${sign}${fmtBRLShort(t.amount)}`,
    );
  }
  // bonus: saldo previsto fim do mês
  try {
    const proj = await projectMonthEndBalance(userId);
    lines.push(``, `_Saldo previsto fim do mês: ${fmtBRL(proj.projectedBalance)}_`);
  } catch {}
  return lines.join("\n");
}
