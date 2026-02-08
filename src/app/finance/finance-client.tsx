"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout/header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SortablePageSections } from "@/components/ui/sortable-page-sections";
import type { PageSection } from "@/components/ui/sortable-page-sections";
import { SortablePageGrid } from "@/components/ui/sortable-page-grid";
import { TransactionManagementModal } from "@/components/finance/transaction-management-modal";
import { BalanceLineChart } from "@/components/finance/balance-line-chart";
import { IncomeExpenseBarChart } from "@/components/finance/income-expense-bar-chart";
import { CategoryDonutChart } from "@/components/finance/category-donut-chart";
import { TransactionList } from "@/components/finance/transaction-list";
import { OpenFinanceSection } from "@/components/finance/open-finance-section";
import { CreditCardSummaryCard } from "@/components/finance/credit-card-summary-card";
import { PluggyFinanceSummaryCard } from "@/components/finance/pluggy-finance-summary-card";
import { PluggyTransactionsList } from "@/components/finance/pluggy-transactions-list";
import { CategoryTransactionsModal } from "@/components/finance/category-transactions-modal";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Settings2,
  ArrowUpRight,
  ArrowDownRight,
  PieChart,
  Calendar,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { UserStats } from "@/types";
import { useCountUp } from "@/hooks/use-count-up";

interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  periodBalance: number;
  currentBalance: number;
  todayExpense: number;
  bankBalance: number;
}

interface ChartDataPoint {
  date: string;
  income: number;
  expense: number;
  balance: number;
}

interface CategoryData {
  name: string;
  emoji: string;
  amount: number;
  color: string;
  percentage: number;
}

interface GroupData {
  id: string;
  name: string;
  emoji: string;
  color: string;
  amount: number;
  percentage: number;
  subcategories: CategoryData[];
}

const FINANCE_SECTIONS: PageSection[] = [
  { id: "summary-cards", title: "Resumo Financeiro", description: "Receitas, despesas e saldo" },
  { id: "pluggy-summary", title: "Visão Bancária", description: "Dados reais das contas conectadas" },
  { id: "credit-cards", title: "Fatura do Cartão", description: "Fatura e limite dos cartões" },
  { id: "balance-chart", title: "Evolução do Saldo", description: "Gráfico de evolução do saldo" },
  { id: "income-expense-chart", title: "Receitas vs Despesas", description: "Comparativo de receitas e despesas" },
  { id: "category-breakdown", title: "Despesas por Categoria", description: "Breakdown por categoria" },
  { id: "bank-connections", title: "Contas Conectadas", description: "Gerenciar bancos via Open Finance" },
  { id: "bank-transactions", title: "Movimentações Bancárias", description: "Transações importadas dos bancos" },
  { id: "transaction-list", title: "Transações Manuais", description: "Transações inseridas manualmente" },
  { id: "insights", title: "Insights", description: "Insights do período" },
];

const FINANCE_LEFT_SECTIONS: PageSection[] = [
  { id: "summary-cards", title: "Resumo Financeiro", description: "Receitas, despesas e saldo" },
  { id: "pluggy-summary", title: "Visão Bancária", description: "Dados reais das contas conectadas" },
  { id: "balance-chart", title: "Evolução do Saldo", description: "Gráfico de evolução do saldo" },
  { id: "income-expense-chart", title: "Receitas vs Despesas", description: "Comparativo de receitas e despesas" },
];

const FINANCE_RIGHT_SECTIONS: PageSection[] = [
  { id: "credit-cards", title: "Fatura do Cartão", description: "Fatura e limite dos cartões" },
  { id: "category-breakdown", title: "Despesas por Categoria", description: "Breakdown por categoria" },
  { id: "bank-connections", title: "Contas Conectadas", description: "Gerenciar bancos via Open Finance" },
  { id: "bank-transactions", title: "Movimentações Bancárias", description: "Transações importadas dos bancos" },
  { id: "transaction-list", title: "Transações Manuais", description: "Transações inseridas manualmente" },
  { id: "insights", title: "Insights", description: "Insights do período" },
];

type PeriodType = "today" | "day" | "week" | "thismonth" | "custom";

const HIDDEN_KEY = "lifequest-finance-hidden";

export default function FinancePage() {
  const [stats, setStats] = useState<UserStats | null>(null);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
  const [categoryData, setCategoryData] = useState<CategoryData[]>([]);
  const [groupData, setGroupData] = useState<GroupData[]>([]);
  const [period, setPeriod] = useState<PeriodType>("week");
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split("T")[0];
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().split("T")[0]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [valuesHidden, setValuesHidden] = useState(true);
  const [drillDownCategory, setDrillDownCategory] = useState<{ name: string; emoji: string; color: string } | null>(null);

  const handleCategoryClick = useCallback((name: string, emoji: string, color: string) => {
    setDrillDownCategory({ name, emoji, color });
  }, []);

  // Sync client-side state after hydration to avoid React #418 mismatch
  useEffect(() => {
    const stored = localStorage.getItem(HIDDEN_KEY);
    if (stored === "false") setValuesHidden(false);
  }, []);

  // Counter animations for summary cards
  const animIncome = useCountUp(summary?.totalIncome || 0);
  const animExpense = useCountUp(summary?.totalExpense || 0);
  const animPBal = useCountUp(summary?.periodBalance ?? 0);
  const animCBal = useCountUp(summary?.currentBalance ?? 0);
  const animTodayExpense = useCountUp(summary?.todayExpense || 0);

  // Auto-refresh when Pluggy data changes (connect/sync/delete)
  useEffect(() => {
    const handler = () => {
      loadData();
      setRefreshKey((k) => k + 1);
    };
    window.addEventListener("pluggy-data-changed", handler);
    return () => window.removeEventListener("pluggy-data-changed", handler);
  }, [loadData]);

  const toggleHidden = () => {
    setValuesHidden((prev) => {
      const next = !prev;
      localStorage.setItem(HIDDEN_KEY, String(next));
      return next;
    });
  };

  const loadData = useCallback(async () => {
    try {
      let params = `period=${period}`;
      if (period === "thismonth") {
        params += `&month=${selectedMonth}`;
      } else if (period === "custom" && customStart && customEnd) {
        params += `&startDate=${customStart}&endDate=${customEnd}`;
      }
      const summaryUrl = `/api/finance/summary?${params}`;
      const chartUrl = `/api/finance/chart-data?${params}`;

      const [statsRes, summaryRes, chartRes] = await Promise.all([
        fetch("/api/stats"),
        fetch(summaryUrl),
        fetch(chartUrl),
      ]);

      const [statsData, summaryData, chartResData] = await Promise.all([
        statsRes.json(),
        summaryRes.json(),
        chartRes.json(),
      ]);

      setStats(statsData);
      setSummary(summaryData);
      setChartData(chartResData.chartData || []);
      setCategoryData(chartResData.categoryBreakdown || []);
      setGroupData(chartResData.groupBreakdown || []);
      setRefreshKey((k) => k + 1);
    } catch (error) {
      console.error("Error loading finance data:", error);
    } finally {
      setLoading(false);
    }
  }, [period, selectedMonth, customStart, customEnd]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const formatCurrency = (value: number) => {
    if (valuesHidden) return "R$ ••••";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  const totalExpenses = categoryData.reduce((sum, c) => sum + c.amount, 0);

  const currentMonth = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  })();

  // Navigate month forward/backward
  const navigateMonth = (direction: -1 | 1) => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const d = new Date(y, m - 1 + direction, 1);
    const newMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (newMonth <= currentMonth) setSelectedMonth(newMonth);
  };

  const monthLabel = (() => {
    try {
      return format(new Date(selectedMonth + "-15"), "MMM yyyy", { locale: ptBR });
    } catch { return selectedMonth; }
  })();

  // Period selector (shared between layouts)
  const periodSelector = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { value: "today" as const, label: "Hoje" },
          { value: "day" as const, label: "7 dias" },
          { value: "week" as const, label: "30 dias" },
          { value: "thismonth" as const, label: "Este mês" },
          { value: "custom" as const, label: "Personalizado" },
        ].map((p) => (
          <Button
            key={p.value}
            variant={period === p.value ? "primary" : "secondary"}
            size="sm"
            onClick={() => setPeriod(p.value)}
            className="text-xs"
          >
            {p.label}
          </Button>
        ))}
      </div>

      {/* Month navigation for "Este mês" */}
      {period === "thismonth" && (
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigateMonth(-1)}
            className="p-1.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-100"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-medium text-zinc-200 min-w-[100px] text-center capitalize">
            {monthLabel}
          </span>
          <button
            onClick={() => navigateMonth(1)}
            disabled={selectedMonth >= currentMonth}
            className="p-1.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {selectedMonth !== currentMonth && (
            <button
              onClick={() => setSelectedMonth(currentMonth)}
              className="text-xs text-primary-400 hover:text-primary-300"
            >
              Mês atual
            </button>
          )}
        </div>
      )}

      {/* Custom date range */}
      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-zinc-400">De</label>
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            max={customEnd || new Date().toISOString().split("T")[0]}
            className="h-8 px-2 text-sm rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500 [color-scheme:dark]"
          />
          <label className="text-xs text-zinc-400">Até</label>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            min={customStart}
            max={new Date().toISOString().split("T")[0]}
            className="h-8 px-2 text-sm rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500 [color-scheme:dark]"
          />
        </div>
      )}
    </div>
  );

  // === Section widgets ===
  const pBal = summary?.periodBalance ?? 0;
  const cBal = summary?.currentBalance ?? 0;

  const summaryCards = (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <Card className="p-4 border-l-4 border-l-green-500">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">Receitas</span>
          <ArrowUpRight className="w-4 h-4 text-green-500" />
        </div>
        <p className="text-lg lg:text-xl font-bold text-green-400">
          {formatCurrency(animIncome)}
        </p>
      </Card>

      <Card className="p-4 border-l-4 border-l-red-500">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">Despesas</span>
          <ArrowDownRight className="w-4 h-4 text-red-500" />
        </div>
        <p className="text-lg lg:text-xl font-bold text-red-400">
          {formatCurrency(animExpense)}
        </p>
      </Card>

      <Card
        className={`p-4 border-l-4 ${
          pBal >= 0 ? "border-l-blue-500" : "border-l-orange-500"
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">Resultado</span>
          {pBal >= 0 ? (
            <TrendingUp className="w-4 h-4 text-blue-500" />
          ) : (
            <TrendingDown className="w-4 h-4 text-orange-500" />
          )}
        </div>
        <p
          className={`text-lg lg:text-xl font-bold ${
            pBal >= 0 ? "text-blue-400" : "text-orange-400"
          }`}
        >
          {formatCurrency(animPBal)}
        </p>
      </Card>

      <Card
        className={`p-4 border-l-4 ${
          cBal >= 0 ? "border-l-primary-500" : "border-l-orange-500"
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">Saldo Atual</span>
          <DollarSign
            className={`w-4 h-4 ${
              cBal >= 0 ? "text-primary-500" : "text-orange-500"
            }`}
          />
        </div>
        <p
          className={`text-lg lg:text-xl font-bold ${
            cBal >= 0 ? "text-primary-400" : "text-orange-400"
          }`}
        >
          {formatCurrency(animCBal)}
        </p>
      </Card>
    </div>
  );

  const balanceChart = (
    <Card className="p-6">
      <div className="flex items-center gap-2 mb-4">
        <TrendingUp className="w-5 h-5 text-primary-500" />
        <h2 className="text-lg font-semibold text-zinc-100">
          Evolução do Saldo
        </h2>
      </div>
      <BalanceLineChart data={chartData.map((d) => ({ date: d.date, balance: d.balance }))} valuesHidden={valuesHidden} />
    </Card>
  );

  const incomeExpenseChart = (
    <Card className="p-6">
      <div className="flex items-center gap-2 mb-4">
        <TrendingDown className="w-5 h-5 text-orange-500" />
        <h2 className="text-lg font-semibold text-zinc-100">
          Receitas vs Despesas
        </h2>
      </div>
      <IncomeExpenseBarChart data={chartData} valuesHidden={valuesHidden} />
    </Card>
  );

  const categoryBreakdown = (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-4">
        <PieChart className="w-5 h-5 text-purple-500" />
        <h2 className="text-sm font-semibold text-zinc-100">
          Despesas por Categoria
        </h2>
      </div>
      <CategoryDonutChart data={categoryData} groups={groupData} total={totalExpenses} onCategoryClick={handleCategoryClick} valuesHidden={valuesHidden} />
    </Card>
  );

  const transactionList = <TransactionList refreshKey={refreshKey} month={period === "thismonth" ? selectedMonth : undefined} valuesHidden={valuesHidden} />;

  const insights = (
    <Card className="p-5 border border-primary-800">
      <div className="flex items-start gap-3">
        <Calendar className="w-5 h-5 text-primary-400 mt-0.5" />
        <div>
          <h3 className="font-semibold text-primary-100 mb-1 text-sm">
            Insights do Período
          </h3>
          <ul className="space-y-1 text-sm text-primary-300">
            <li>
              Gasto hoje: <strong>{formatCurrency(animTodayExpense)}</strong>
            </li>
            {categoryData.length > 0 && (
              <li>
                Maior categoria: <strong>{categoryData[0].emoji} {categoryData[0].name}</strong> (
                {formatCurrency(categoryData[0].amount)})
              </li>
            )}
            {summary && summary.periodBalance >= 0 && (
              <li className="text-green-400">
                Resultado positivo no período! Continue assim!
              </li>
            )}
            {summary && summary.periodBalance < 0 && (
              <li className="text-orange-400">
                Atenção! Despesas maiores que receitas neste período.
              </li>
            )}
          </ul>
        </div>
      </div>
    </Card>
  );

  const pluggySummary = <PluggyFinanceSummaryCard refreshKey={refreshKey} valuesHidden={valuesHidden} />;
  const creditCards = <CreditCardSummaryCard refreshKey={refreshKey} valuesHidden={valuesHidden} />;
  const bankConnections = <OpenFinanceSection refreshKey={refreshKey} />;
  const bankTransactions = <PluggyTransactionsList refreshKey={refreshKey} valuesHidden={valuesHidden} />;

  // Section widgets — each is independent and self-hiding when empty
  const sectionWidgets: Record<string, React.ReactNode> = {
    "summary-cards": summaryCards,
    "pluggy-summary": pluggySummary,
    "credit-cards": creditCards,
    "balance-chart": balanceChart,
    "income-expense-chart": incomeExpenseChart,
    "category-breakdown": categoryBreakdown,
    "bank-connections": bankConnections,
    "bank-transactions": bankTransactions,
    "transaction-list": transactionList,
    "insights": insights,
  };

  return (
    <>
      <Header stats={stats} />
      <TransactionManagementModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onRefresh={() => loadData()}
      />
      {drillDownCategory && (
        <CategoryTransactionsModal
          isOpen
          onClose={() => setDrillDownCategory(null)}
          onRefresh={() => loadData()}
          categoryName={drillDownCategory.name}
          categoryEmoji={drillDownCategory.emoji}
          categoryColor={drillDownCategory.color}
          month={selectedMonth}
          period={period}
        />
      )}

      <main className="max-w-md lg:max-w-7xl mx-auto px-5 lg:px-6 py-8 lg:py-6 mb-24 lg:mb-20">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-zinc-100">Finanças</h1>
            <p className="text-sm text-zinc-500">
              {period === "today" ? "Hoje" :
               period === "day" ? "Últimos 7 dias" :
               period === "week" ? "Últimos 30 dias" :
               period === "thismonth" ? format(new Date(selectedMonth + "-15"), "MMMM yyyy", { locale: ptBR }) :
               period === "custom" && customStart && customEnd ? `${customStart.split("-").reverse().join("/")} — ${customEnd.split("-").reverse().join("/")}` :
               "—"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleHidden}
              className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
              title={valuesHidden ? "Mostrar valores" : "Ocultar valores"}
            >
              {valuesHidden ? (
                <EyeOff className="w-5 h-5 text-zinc-400" />
              ) : (
                <Eye className="w-5 h-5 text-zinc-400" />
              )}
            </button>
            <Button onClick={() => setIsFormOpen(true)} className="gap-2">
              <Settings2 className="w-4 h-4" />
              Gerenciar
            </Button>
          </div>
        </div>

        {/* Period selector */}
        <div className="mb-6">
          {periodSelector}
        </div>

        {/* Desktop: multi-column with cross-column drag-and-drop */}
        <div className="hidden lg:block">
          <SortablePageGrid
            storageKey="lifequest-finance-grid-v2"
            defaultLeft={FINANCE_LEFT_SECTIONS}
            defaultRight={FINANCE_RIGHT_SECTIONS}
          >
            {sectionWidgets}
          </SortablePageGrid>
        </div>

        {/* Mobile: single-column sortable layout */}
        <div className="lg:hidden">
          <SortablePageSections
            storageKey="lifequest-finance-layout-v2"
            sections={FINANCE_SECTIONS}
          >
            {sectionWidgets}
          </SortablePageSections>
        </div>
      </main>
    </>
  );
}
