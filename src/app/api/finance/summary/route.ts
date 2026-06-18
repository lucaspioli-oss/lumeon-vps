import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";
import { getEffectiveType, matchCreditCardRefunds } from "@/lib/pluggy-filter";
import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";
import { getUserCurrency } from "@/lib/finance/currency";

// GET /api/finance/summary - Resumo financeiro (manual + Pluggy mesclados)
// Params: period (today|day|week|month|year), month (YYYY-MM)
//
// Receitas/Despesas/Resultado = filtrados pelo período selecionado
// Saldo Atual = saldo REAL das contas bancárias + manual (sempre atual, não depende do período)
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") || "week";
    const monthParam = searchParams.get("month");
    const scopeParam = searchParams.get("scope"); // personal | business | all (default: all)
    const today = getServerDate(); // YYYY-MM-DD

    // Gate Pluggy/Open Finance → BRL: Pluggy é sempre BRL. Se a moeda de conta do
    // usuário não for BRL, NÃO agregamos PluggyTransaction (evita somar BRL + outra
    // unidade no mesmo total). Combina com o feature flag global.
    const userCurrency = await getUserCurrency(session.user.id);
    const pluggyActive = OPEN_FINANCE_ENABLED && userCurrency === "BRL";

    // Resolve scope filter para todas as queries: filtra por contas com scope correspondente.
    let scopedAccountIds: string[] | null = null;
    if (scopeParam === "personal" || scopeParam === "business") {
      const accs = await prisma.bankAccount.findMany({
        where: { userId: session.user.id, scope: scopeParam },
        select: { id: true },
      });
      scopedAccountIds = accs.map((a) => a.id);
    }
    const scopeWhereTx: Record<string, unknown> = scopedAccountIds
      ? { OR: [{ bankAccountId: { in: scopedAccountIds } }, { toBankAccountId: { in: scopedAccountIds } }] }
      : {};

    // Period date range
    let startDateStr: string;
    let endDateStr: string | undefined;

    if (period === "custom") {
      // Custom range: use startDate/endDate directly
      startDateStr = searchParams.get("startDate") || today;
      endDateStr = searchParams.get("endDate") || today;
    } else if (period === "thismonth") {
      // Specific month: first to last day
      const mp = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.substring(0, 7);
      const [year, mon] = mp.split("-").map(Number);
      startDateStr = `${year}-${String(mon).padStart(2, "0")}-01`;
      const lastDay = new Date(year, mon, 0).getDate();
      endDateStr = `${year}-${String(mon).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    } else {
      // Reference date: for "today" always use actual today, otherwise use last day of selected month
      let ref: Date;
      if (period === "today") {
        const [y, m, d] = today.split("-").map(Number);
        ref = new Date(y, m - 1, d);
      } else if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
        const [year, mon] = monthParam.split("-").map(Number);
        ref = new Date(year, mon, 0);
      } else {
        const [ty, tm, td] = today.split("-").map(Number);
        ref = new Date(ty, tm - 1, td);
      }

      switch (period) {
        case "today":
          startDateStr = today;
          endDateStr = today;
          break;
        case "day": {
          const s = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 6);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
          break;
        }
        case "week": {
          const s = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 29);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
          break;
        }
        case "month": {
          const s = new Date(ref.getFullYear(), ref.getMonth() - 5, 1);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
          break;
        }
        case "year": {
          const s = new Date(ref.getFullYear() - 1, ref.getMonth(), ref.getDate() + 1);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
          break;
        }
        default: {
          const s = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 29);
          startDateStr = s.toISOString().split("T")[0];
          endDateStr = ref.toISOString().split("T")[0];
        }
      }
    }

    const dateFilter = {
      gte: startDateStr,
      ...(endDateStr ? { lte: endDateStr } : {}),
    };

    // === 1. Period income/expense (manual transactions) ===
    // Exclui transfers (movimentação interna entre contas).
    const transactions = await prisma.transaction.findMany({
      where: {
        userId: session.user.id,
        date: dateFilter,
        type: { in: ["income", "expense"] },
        ...(scopedAccountIds ? { bankAccountId: { in: scopedAccountIds } } : {}),
      },
    });

    // Ajustes manuais de saldo não são fluxo de caixa — fora de entrou/saiu.
    const flowTx = transactions.filter(
      (t) => t.sourceRef !== "balance-adjustment",
    );

    let totalIncome = flowTx
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + t.amount, 0);

    let totalExpense = flowTx
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + t.amount, 0);

    // Today expense
    let todayExpense = 0;
    const todayInRange = today >= startDateStr && (!endDateStr || today <= endDateStr);

    if (todayInRange) {
      todayExpense = flowTx
        .filter((t) => t.date === today && t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0);
    }

    // === 2. Period income/expense (Pluggy transactions, unlinked only) ===
    // Open Finance está temporariamente desabilitado — não agregamos PluggyTransaction.
    let loanExpense = 0;
    let loanIncome = 0;
    let bankBalance = 0;

    if (pluggyActive) {
      const pluggyTransactions = await prisma.pluggyTransaction.findMany({
        where: {
          transactionId: null,
          date: dateFilter,
          pluggyAccount: {
            pluggyItem: {
              userId: session.user.id,
              status: { not: "DISCONNECTED" },
            },
          },
        },
        include: {
          pluggyAccount: { select: { subtype: true } },
        },
      });

      const refundMap = matchCreditCardRefunds(
        pluggyTransactions.map((pt) => ({
          id: pt.id,
          type: pt.type,
          description: pt.description,
          amount: pt.amount,
          date: pt.date,
          status: pt.status,
          category: pt.category,
          pluggyAccountId: pt.pluggyAccountId,
          pluggyAccount: pt.pluggyAccount,
        })),
      );

      for (const pt of pluggyTransactions) {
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

        const isLoan = pt.category === "Loans" || pt.category === "Loans and financing";
        if (effType === "income") {
          totalIncome += Math.abs(pt.amount);
          if (isLoan) loanIncome += Math.abs(pt.amount);
        } else if (effType === "expense") {
          totalExpense += Math.abs(pt.amount);
          if (isLoan) loanExpense += Math.abs(pt.amount);
        } else if (effType === "refund") {
          totalExpense -= Math.abs(pt.amount);
        }
      }

      if (todayInRange) {
        for (const pt of pluggyTransactions) {
          if (pt.date !== today) continue;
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
          if (effType === "expense") {
            todayExpense += Math.abs(pt.amount);
          } else if (effType === "refund") {
            todayExpense -= Math.abs(pt.amount);
          }
        }
      }

      const bankAccounts = await prisma.pluggyAccount.findMany({
        where: {
          type: "BANK",
          pluggyItem: {
            userId: session.user.id,
            status: { not: "DISCONNECTED" },
          },
        },
        select: { balance: true },
      });
      bankBalance = bankAccounts.reduce((sum, a) => sum + a.balance, 0);
    }

    // Resultado do período
    const periodBalance = totalIncome - totalExpense;

    // === 3. SALDO ATUAL (not period-dependent) ===
    // Prefer balance das BankAccounts (mantido pela finance-engine).
    // Fallback para soma de transações se user não tiver contas (legado).
    const userBankAccounts = await prisma.bankAccount.findMany({
      where: {
        userId: session.user.id,
        archived: false,
        ...(scopeParam === "personal" || scopeParam === "business" ? { scope: scopeParam } : {}),
      },
      select: { balance: true },
    });
    void scopeWhereTx;

    let manualBalance: number;
    if (userBankAccounts.length > 0) {
      manualBalance = userBankAccounts.reduce((s, a) => s + a.balance, 0);
    } else {
      // Legado: nenhuma BankAccount — soma transactions manualmente, ignorando transfers.
      const allManualTransactions = await prisma.transaction.findMany({
        where: {
          userId: session.user.id,
          ...(pluggyActive ? { pluggyTransaction: { is: null } } : {}),
          type: { in: ["income", "expense"] },
        },
        select: { type: true, amount: true },
      });
      manualBalance = allManualTransactions.reduce((sum, t) => {
        return sum + (t.type === "income" ? t.amount : -t.amount);
      }, 0);
    }

    // Saldo total = bank (Pluggy) + manual
    const currentBalance = bankBalance + manualBalance;

    return NextResponse.json({
      totalIncome,
      totalExpense,
      periodBalance,
      currentBalance,
      todayExpense,
      bankBalance,
      loanExpense,
      loanIncome,
    });
  } catch (error) {
    console.error("Error fetching finance summary:", error);
    return NextResponse.json({ error: "Failed to fetch summary" }, { status: 500 });
  }
}
