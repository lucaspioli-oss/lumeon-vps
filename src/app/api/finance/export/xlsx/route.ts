import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import * as XLSX from "xlsx";
import { z } from "zod";
import { parseQuery, requireAuth, serverError } from "@/lib/api-helpers";
import { formatCurrency, getUserCurrency } from "@/lib/finance/currency";

const querySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

// GET /api/finance/export/xlsx?month=YYYY-MM — relatório do mês
export async function GET(request: NextRequest) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;
  const query = parseQuery(request, querySchema);
  if (!query.ok) return query.response;

  try {
    const userId = authed.session.user.id;
    // Formata na moeda de conta do usuário (símbolo/locale derivados dela).
    const currency = await getUserCurrency(userId);
    const fmt = (v: number) => formatCurrency(v, currency);
    const today = new Date();
    const monthYear =
      query.data.month ??
      `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    const [y, m] = monthYear.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const start = `${monthYear}-01`;
    const end = `${monthYear}-${String(lastDay).padStart(2, "0")}`;

    const txs = await prisma.transaction.findMany({
      where: {
        userId,
        date: { gte: start, lte: end },
        type: { in: ["income", "expense"] },
        // Ajustes manuais de saldo não são fluxo de caixa — fora do relatório.
        NOT: { sourceRef: "balance-adjustment" },
      },
      include: { category: true, tags: { include: { tag: true } } },
      orderBy: { date: "asc" },
    });

    const totalIncome = txs
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0);
    const totalExpense = txs
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amount, 0);

    // Sheet 1: Resumo
    const summarySheet = XLSX.utils.aoa_to_sheet([
      ["Lumeon — Relatório Financeiro"],
      [""],
      ["Período", monthYear],
      ["Moeda", currency],
      ["Total receitas", fmt(totalIncome)],
      ["Total despesas", fmt(totalExpense)],
      ["Saldo do período", fmt(totalIncome - totalExpense)],
      ["Quantidade de lançamentos", txs.length],
    ]);

    // Sheet 2: Transações
    const txHeader = ["Data", "Tipo", "Categoria", "Nota", "Valor", "Tags"];
    const txRows = txs.map((t) => [
      t.date,
      t.type === "income" ? "Receita" : "Despesa",
      t.category?.name ?? "—",
      t.note ?? "",
      t.amount,
      t.tags.map((tt) => tt.tag.name).join(", "),
    ]);
    const txSheet = XLSX.utils.aoa_to_sheet([txHeader, ...txRows]);

    // Sheet 3: Por categoria
    const catMap = new Map<string, { name: string; emoji: string; total: number; count: number }>();
    for (const t of txs.filter((t) => t.type === "expense")) {
      const key = t.categoryId;
      const entry = catMap.get(key) || {
        name: t.category?.name ?? "Outros",
        emoji: t.category?.emoji ?? "📦",
        total: 0,
        count: 0,
      };
      entry.total += t.amount;
      entry.count += 1;
      catMap.set(key, entry);
    }
    const catRows = Array.from(catMap.values())
      .sort((a, b) => b.total - a.total)
      .map((c) => [
        `${c.emoji} ${c.name}`,
        c.total,
        c.count,
        totalExpense > 0 ? `${((c.total / totalExpense) * 100).toFixed(1)}%` : "0%",
      ]);
    const catSheet = XLSX.utils.aoa_to_sheet([
      ["Categoria", "Total", "Lançamentos", "% das despesas"],
      ...catRows,
    ]);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, summarySheet, "Resumo");
    XLSX.utils.book_append_sheet(wb, txSheet, "Transações");
    XLSX.utils.book_append_sheet(wb, catSheet, "Categorias");

    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buf, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="lumeon-finance-${monthYear}.xlsx"`,
      },
    });
  } catch (error) {
    return serverError("export xlsx", error);
  }
}
