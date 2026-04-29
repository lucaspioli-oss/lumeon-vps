import { openai } from "@/lib/openai";
import { prisma } from "@/lib/db";
import { getEffectiveType, matchCreditCardRefunds } from "@/lib/pluggy-filter";
import { createHash } from "crypto";



// --- Interfaces ---

export interface MonthlyTrend {
  month: string; // "2026-01"
  income: number;
  expense: number;
  balance: number;
}

export interface CategorySummary {
  name: string;
  emoji: string;
  amount: number;
  percentage: number;
}

export interface FinancialSnapshot {
  monthlyTrends: MonthlyTrend[];
  topCategories: CategorySummary[];
  creditCards: {
    totalLimit: number;
    totalUsed: number;
    utilizationPct: number;
  } | null;
  loans: {
    totalOutstanding: number;
    totalMonthlyPayment: number;
    count: number;
  } | null;
  currentBalance: number;
  averageMonthlyIncome: number;
  averageMonthlyExpense: number;
  savingsRate: number;
  totalTransactions: number;
}

export interface FinancialAnalysisResult {
  diagnostico: { titulo: string; texto: string };
  padroes: Array<{ titulo: string; descricao: string }>;
  atencao: Array<{ titulo: string; descricao: string }>;
  positivos: Array<{ titulo: string; descricao: string }>;
  recomendacoes: Array<{ titulo: string; descricao: string; prioridade: "alta" | "media" | "baixa" }>;
  proximoPasso: { titulo: string; descricao: string };
  resumoEmUmaFrase: string;
}

// --- Data Aggregation ---

export async function aggregateFinancialData(userId: string): Promise<FinancialSnapshot> {
  const now = new Date();
  const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const startDate = `${twelveMonthsAgo.getFullYear()}-${String(twelveMonthsAgo.getMonth() + 1).padStart(2, "0")}-01`;

  // Open Finance temporariamente desabilitado — análise IA usa apenas dados manuais
  // quando off. Mantemos o filtro `pluggyItem.status === "USING_FAKE"` impossível
  // para retornar [] sem mudar a forma do tipo retornado.
  const { OPEN_FINANCE_ENABLED } = await import("@/lib/feature-flags");
  const pluggyStatusFilter = OPEN_FINANCE_ENABLED
    ? { not: "DISCONNECTED" }
    : { equals: "__OPEN_FINANCE_DISABLED__" };

  // Fetch all data in parallel
  const [manualTxs, pluggyTxs, creditAccounts, loans, bankAccounts] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, date: { gte: startDate } },
      select: { type: true, amount: true, date: true, category: { select: { name: true, emoji: true } } },
    }),
    prisma.pluggyTransaction.findMany({
      where: {
        transactionId: null,
        date: { gte: startDate },
        pluggyAccount: {
          pluggyItem: { userId, status: pluggyStatusFilter },
        },
      },
      include: {
        pluggyAccount: { select: { subtype: true } },
      },
    }),
    prisma.pluggyAccount.findMany({
      where: {
        type: "CREDIT",
        pluggyItem: { userId, status: pluggyStatusFilter },
      },
      select: { creditLimit: true, availableCreditLimit: true },
    }),
    prisma.pluggyLoan.findMany({
      where: { pluggyItem: { userId, status: pluggyStatusFilter } },
      select: { outstandingBalance: true, monthlyPayment: true },
    }),
    prisma.pluggyAccount.findMany({
      where: {
        type: "BANK",
        pluggyItem: { userId, status: pluggyStatusFilter },
      },
      select: { balance: true },
    }),
  ]);

  // Pre-compute credit card refund matching
  const refundMap = matchCreditCardRefunds(
    pluggyTxs.map((pt) => ({
      id: pt.id,
      type: pt.type,
      description: pt.description,
      amount: pt.amount,
      date: pt.date,
      status: pt.status,
      category: pt.category,
      pluggyAccountId: pt.pluggyAccountId,
      pluggyAccount: pt.pluggyAccount,
    }))
  );

  // Monthly aggregation
  const monthMap = new Map<string, { income: number; expense: number }>();

  // Manual transactions
  for (const tx of manualTxs) {
    const month = tx.date.substring(0, 7);
    const entry = monthMap.get(month) || { income: 0, expense: 0 };
    if (tx.type === "income") entry.income += tx.amount;
    else if (tx.type === "expense") entry.expense += tx.amount;
    monthMap.set(month, entry);
  }

  // Category aggregation
  const categoryMap = new Map<string, { name: string; emoji: string; amount: number }>();

  // Manual expense categories
  for (const tx of manualTxs) {
    if (tx.type === "expense" && tx.category) {
      const key = tx.category.name;
      const entry = categoryMap.get(key) || { name: tx.category.name, emoji: tx.category.emoji, amount: 0 };
      entry.amount += tx.amount;
      categoryMap.set(key, entry);
    }
  }

  // Pluggy transactions
  for (const pt of pluggyTxs) {
    const matchOverride = refundMap.get(pt.id);
    let effType: "income" | "expense" | "refund" | null;
    if (matchOverride === "refund") {
      effType = "refund";
    } else if (matchOverride === "credit_adjustment") {
      effType = null;
    } else {
      effType = getEffectiveType({
        type: pt.type,
        category: pt.category,
        description: pt.description,
        amount: pt.amount,
        accountSubtype: pt.pluggyAccount.subtype,
      });
    }

    const month = pt.date.substring(0, 7);
    const entry = monthMap.get(month) || { income: 0, expense: 0 };

    if (effType === "income") {
      entry.income += Math.abs(pt.amount);
    } else if (effType === "expense") {
      entry.expense += Math.abs(pt.amount);
      // Category tracking
      const catName = pt.aiCategory || pt.category || "Outros";
      const catEmoji = pt.aiEmoji || "📦";
      const catEntry = categoryMap.get(catName) || { name: catName, emoji: catEmoji, amount: 0 };
      catEntry.amount += Math.abs(pt.amount);
      categoryMap.set(catName, catEntry);
    } else if (effType === "refund") {
      entry.expense -= Math.abs(pt.amount);
    }

    monthMap.set(month, entry);
  }

  // Sort months chronologically
  const monthlyTrends: MonthlyTrend[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, data]) => ({
      month,
      income: Math.round(data.income * 100) / 100,
      expense: Math.round(data.expense * 100) / 100,
      balance: Math.round((data.income - data.expense) * 100) / 100,
    }));

  // Top 10 categories by amount
  const totalExpenseForCategories = Array.from(categoryMap.values()).reduce((s, c) => s + c.amount, 0);
  const topCategories: CategorySummary[] = Array.from(categoryMap.values())
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10)
    .map((c) => ({
      name: c.name,
      emoji: c.emoji,
      amount: Math.round(c.amount * 100) / 100,
      percentage: totalExpenseForCategories > 0 ? Math.round((c.amount / totalExpenseForCategories) * 1000) / 10 : 0,
    }));

  // Credit cards
  let creditCardsData = null;
  if (creditAccounts.length > 0) {
    const totalLimit = creditAccounts.reduce((s, a) => s + (a.creditLimit ?? 0), 0);
    const totalAvailable = creditAccounts.reduce((s, a) => s + (a.availableCreditLimit ?? 0), 0);
    const totalUsed = totalLimit - totalAvailable;
    creditCardsData = {
      totalLimit: Math.round(totalLimit * 100) / 100,
      totalUsed: Math.round(totalUsed * 100) / 100,
      utilizationPct: totalLimit > 0 ? Math.round((totalUsed / totalLimit) * 1000) / 10 : 0,
    };
  }

  // Loans
  let loansData = null;
  if (loans.length > 0) {
    loansData = {
      totalOutstanding: Math.round(loans.reduce((s, l) => s + (l.outstandingBalance ?? 0), 0) * 100) / 100,
      totalMonthlyPayment: Math.round(loans.reduce((s, l) => s + (l.monthlyPayment ?? 0), 0) * 100) / 100,
      count: loans.length,
    };
  }

  // Balance
  const currentBalance = Math.round(bankAccounts.reduce((s, a) => s + a.balance, 0) * 100) / 100;

  // Averages
  const monthCount = Math.max(monthlyTrends.length, 1);
  const totalIncome = monthlyTrends.reduce((s, m) => s + m.income, 0);
  const totalExpense = monthlyTrends.reduce((s, m) => s + m.expense, 0);
  const avgIncome = Math.round((totalIncome / monthCount) * 100) / 100;
  const avgExpense = Math.round((totalExpense / monthCount) * 100) / 100;
  const savingsRate = avgIncome > 0 ? Math.round(((avgIncome - avgExpense) / avgIncome) * 1000) / 10 : 0;

  return {
    monthlyTrends,
    topCategories,
    creditCards: creditCardsData,
    loans: loansData,
    currentBalance,
    averageMonthlyIncome: avgIncome,
    averageMonthlyExpense: avgExpense,
    savingsRate,
    totalTransactions: manualTxs.length + pluggyTxs.length,
  };
}

// --- Data Hash ---

export function computeDataHash(snapshot: FinancialSnapshot): string {
  const raw = [
    snapshot.averageMonthlyIncome.toFixed(2),
    snapshot.averageMonthlyExpense.toFixed(2),
    snapshot.currentBalance.toFixed(2),
    snapshot.totalTransactions.toString(),
    snapshot.monthlyTrends.length.toString(),
  ].join("|");
  return createHash("md5").update(raw).digest("hex").substring(0, 16);
}

// --- AI Prompt & Call ---

const SYSTEM_PROMPT = `Você é um analista financeiro pessoal experiente. Analise os dados financeiros do usuário e produza uma análise profunda, útil e personalizada.

REGRAS:
- Seja direto, inteligente e prático
- NÃO moralize, NÃO julgue, NÃO use frases como "você precisa gastar menos"
- Identifique padrões REAIS nos dados (sazonalidade, tendências, anomalias)
- Dê recomendações específicas com números concretos quando possível
- Considere o contexto brasileiro (inflação, CDI, consignado, cartão de crédito)
- Se não houver dados suficientes para uma conclusão, diga isso honestamente
- Linguagem clara em pt-BR, sem jargão financeiro desnecessário
- O tom deve ser como um amigo inteligente que entende de finanças

FORMATO DE RESPOSTA (JSON estrito):
{
  "diagnostico": { "titulo": "string curto", "texto": "string (2-4 frases com diagnóstico geral)" },
  "padroes": [{ "titulo": "string curto", "descricao": "string explicativa" }],
  "atencao": [{ "titulo": "string curto", "descricao": "string explicativa" }],
  "positivos": [{ "titulo": "string curto", "descricao": "string explicativa" }],
  "recomendacoes": [{ "titulo": "string curto", "descricao": "string acionável", "prioridade": "alta|media|baixa" }],
  "proximoPasso": { "titulo": "string curto", "descricao": "string (1-2 frases, ação simples e imediata)" },
  "resumoEmUmaFrase": "string (uma frase que resume tudo)"
}

REGRAS DO JSON:
- padroes: 2-5 items
- atencao: 1-4 items (pode ser 0 se não houver)
- positivos: 1-4 items
- recomendacoes: 3-5 items, ordenadas por prioridade
- Responda SOMENTE o JSON, sem texto antes ou depois`;

function buildUserPrompt(snapshot: FinancialSnapshot): string {
  const lines: string[] = [];

  lines.push(`Dados financeiros dos últimos ${snapshot.monthlyTrends.length} meses:\n`);

  lines.push("EVOLUÇÃO MENSAL:");
  for (const m of snapshot.monthlyTrends) {
    const sign = m.balance >= 0 ? "+" : "";
    lines.push(`  ${m.month}: Receita R$${m.income.toFixed(2)} | Despesa R$${m.expense.toFixed(2)} | Saldo ${sign}R$${m.balance.toFixed(2)}`);
  }

  lines.push("\nTOP CATEGORIAS DE GASTO:");
  for (let i = 0; i < snapshot.topCategories.length; i++) {
    const c = snapshot.topCategories[i];
    lines.push(`  ${i + 1}. ${c.emoji} ${c.name}: R$${c.amount.toFixed(2)} (${c.percentage}%)`);
  }

  if (snapshot.creditCards) {
    lines.push(`\nCARTÕES DE CRÉDITO:`);
    lines.push(`  Limite total: R$${snapshot.creditCards.totalLimit.toFixed(2)}`);
    lines.push(`  Utilizado: R$${snapshot.creditCards.totalUsed.toFixed(2)} (${snapshot.creditCards.utilizationPct}%)`);
  }

  if (snapshot.loans) {
    lines.push(`\nEMPRÉSTIMOS:`);
    lines.push(`  Saldo devedor total: R$${snapshot.loans.totalOutstanding.toFixed(2)}`);
    lines.push(`  Parcela mensal: R$${snapshot.loans.totalMonthlyPayment.toFixed(2)}`);
    lines.push(`  Quantidade: ${snapshot.loans.count}`);
  }

  lines.push(`\nMÉTRICAS:`);
  lines.push(`  Saldo atual em conta: R$${snapshot.currentBalance.toFixed(2)}`);
  lines.push(`  Renda média mensal: R$${snapshot.averageMonthlyIncome.toFixed(2)}`);
  lines.push(`  Gasto médio mensal: R$${snapshot.averageMonthlyExpense.toFixed(2)}`);
  lines.push(`  Taxa de poupança: ${snapshot.savingsRate}%`);

  return lines.join("\n");
}

export async function generateAnalysis(
  snapshot: FinancialSnapshot
): Promise<{ result: FinancialAnalysisResult; usage: { inputTokens: number; outputTokens: number } }> {
  const userPrompt = buildUserPrompt(snapshot);

  const response = await openai.chat.completions.create({
    model: "gpt-4.1-nano",
    temperature: 0.3,
    max_tokens: 2000,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("AI returned empty response");
  }

  const result = JSON.parse(content) as FinancialAnalysisResult;

  // Basic validation
  if (!result.diagnostico || !result.padroes || !result.recomendacoes || !result.proximoPasso) {
    throw new Error("AI response missing required sections");
  }

  const usage = {
    inputTokens: response.usage?.prompt_tokens ?? 0,
    outputTokens: response.usage?.completion_tokens ?? 0,
  };

  return { result, usage };
}
