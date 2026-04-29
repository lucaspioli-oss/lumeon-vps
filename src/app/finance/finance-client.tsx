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
import { OpenFinanceSection } from "@/components/finance/open-finance-section";
import { OpenFinancePausedBanner } from "@/components/finance/open-finance-paused-banner";
import { BudgetsSection } from "@/components/finance/budgets-section";
import { GoalsSection } from "@/components/finance/goals-section";
import { AlertsFeed } from "@/components/finance/alerts-feed";
import { MonthOverMonthCard } from "@/components/finance/month-over-month-card";
import { ExportButton } from "@/components/finance/export-button";
import { RecurringSection } from "@/components/finance/recurring-section";
import { AdjustBalanceModal } from "@/components/finance/adjust-balance-modal";
import { CategoryManagerModal } from "@/components/finance/category-manager-modal";
import { CreditCardSummaryCard } from "@/components/finance/credit-card-summary-card";
// PluggyFinanceSummaryCard removed — Visão Bancária card was deprecated
import { PluggyTransactionsList } from "@/components/finance/pluggy-transactions-list";
// LoanSummaryCard removed — loans feature disabled
import { CategoryTransactionsModal } from "@/components/finance/category-transactions-modal";
import { IncomeExpenseDetailModal } from "@/components/finance/income-expense-detail-modal";
import { AiAnalysisModal } from "@/components/finance/ai-analysis-modal";
import { StatementUploadCard } from "@/components/finance/statement-upload-card";
import { StatementUploadModal } from "@/components/finance/statement-upload-modal";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Settings2,
  Tags,
  ArrowUpRight,
  ArrowDownRight,
  PieChart,
  Calendar,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { UserStats } from "@/types";
import { useCountUp } from "@/hooks/use-count-up";
import { useCachedFetch } from "@/hooks/use-cached-fetch";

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

import { OPEN_FINANCE_ENABLED } from "@/lib/feature-flags";

const FINANCE_SECTIONS: PageSection[] = [
  { id: "summary-cards", title: "Resumo Financeiro", description: "Total que entrou, saiu e diferença" },
  { id: "alerts", title: "Alertas", description: "Pontos de atenção identificados" },
  { id: "month-over-month", title: "Comparativo mensal", description: "Mês atual vs mês anterior" },
  { id: "recurring", title: "Recorrentes", description: "Despesas e receitas que repetem todo mês" },
  { id: "budgets", title: "Orçamentos", description: "Tetos por categoria com progresso" },
  { id: "goals", title: "Metas", description: "Objetivos financeiros com aporte" },
  { id: "insights", title: "Insights", description: "Insights do período" },
  { id: "balance-chart", title: "Padrão Financeiro", description: "Efeito acumulado de receitas vs despesas" },
  { id: "category-breakdown", title: "Despesas por Categoria", description: "Breakdown por categoria" },
  { id: "income-expense-chart", title: "Entrou vs Saiu", description: "O que entrou vs o que saiu, período a período" },
  ...(OPEN_FINANCE_ENABLED
    ? ([
        { id: "credit-cards", title: "Fatura do Cartão", description: "Fatura e limite dos cartões" },
        { id: "bank-connections", title: "Contas Conectadas", description: "Gerenciar bancos via Open Finance" },
        { id: "bank-transactions", title: "Movimentações Bancárias", description: "Transações importadas dos bancos" },
      ] as PageSection[])
    : []),
];

const FINANCE_LEFT_SECTIONS: PageSection[] = [
  { id: "balance-chart", title: "Padrão Financeiro", description: "Efeito acumulado de receitas vs despesas" },
  { id: "income-expense-chart", title: "Entrou vs Saiu", description: "O que entrou vs o que saiu, período a período" },
  ...(OPEN_FINANCE_ENABLED
    ? ([{ id: "bank-connections", title: "Contas Conectadas", description: "Gerenciar bancos via Open Finance" }] as PageSection[])
    : []),
];

const FINANCE_RIGHT_SECTIONS: PageSection[] = [
  { id: "category-breakdown", title: "Despesas por Categoria", description: "Breakdown por categoria" },
  ...(OPEN_FINANCE_ENABLED
    ? ([{ id: "credit-cards", title: "Fatura do Cartão", description: "Fatura e limite dos cartões" }] as PageSection[])
    : []),
];

type PeriodType = "today" | "day" | "week" | "thismonth" | "month" | "year" | "custom";

function getDateRange(period: PeriodType, month: string, cStart: string, cEnd: string): { from: string; to: string } {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  switch (period) {
    case "today":
      return { from: today, to: today };
    case "day": {
      const s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      return { from: s.toISOString().split("T")[0], to: today };
    }
    case "week": {
      const s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      return { from: s.toISOString().split("T")[0], to: today };
    }
    case "thismonth": {
      const [y, m] = month.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      return { from: `${y}-${String(m).padStart(2, "0")}-01`, to: `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}` };
    }
    case "month": {
      const s = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      return { from: s.toISOString().split("T")[0], to: today };
    }
    case "year": {
      const s = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate() + 1);
      return { from: s.toISOString().split("T")[0], to: today };
    }
    case "custom":
      return { from: cStart, to: cEnd };
    default:
      return { from: today, to: today };
  }
}

const HIDDEN_KEY = "lumeon-finance-hidden";

interface PluggyFinanceSummaryData {
  hasData: boolean;
  bankBalance: number;
  totalIncome: number;
  totalExpense: number;
  todayExpense: number;
  accountsCount: number;
  lastSyncAt: string | null;
  creditCards?: Array<{
    accountId: string;
    name: string;
    connectorName: string;
    currentBill: number;
    creditLimit: number;
    creditUsed: number;
    creditAvailable: number;
    billDueDay: number | null;
  }>;
}

export default function FinancePage() {
  const [stats, setStats] = useState<UserStats | null>(null);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
  const [categoryData, setCategoryData] = useState<CategoryData[]>([]);
  const [groupData, setGroupData] = useState<GroupData[]>([]);
  const [pluggyData, setPluggyData] = useState<PluggyFinanceSummaryData | null>(null);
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
  const [isAiAnalysisOpen, setIsAiAnalysisOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [valuesHidden, setValuesHidden] = useState(true);
  const [userName, setUserName] = useState<string | null>(null);
  const [userImage, setUserImage] = useState<string | null>(null);
  const [drillDownCategory, setDrillDownCategory] = useState<{ name: string; emoji: string; color: string; groupId?: string } | null>(null);
  const [detailType, setDetailType] = useState<"income" | "expense" | "result" | null>(null);
  const [syncing, setSyncing] = useState(false);

  const handleCategoryClick = useCallback((name: string, emoji: string, color: string, groupId?: string) => {
    setDrillDownCategory({ name, emoji, color, groupId });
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

  const toggleHidden = () => {
    setValuesHidden((prev) => {
      const next = !prev;
      localStorage.setItem(HIDDEN_KEY, String(next));
      return next;
    });
  };

  // SWR-cached shared endpoints (instant on page navigation)
  const { data: cachedStats } = useCachedFetch<UserStats>("/api/stats");
  const { data: cachedProfile } = useCachedFetch<{name: string; image: string | null} | null>("/api/profile");

  useEffect(() => { if (cachedStats) setStats(cachedStats); }, [cachedStats]);
  useEffect(() => {
    if (cachedProfile) {
      setUserName(cachedProfile.name || null);
      setUserImage(cachedProfile.image || null);
    }
  }, [cachedProfile]);

  // Gera transações recorrentes do mês atual (fire-and-forget, 1x por sessão)
  useEffect(() => {
    if (sessionStorage.getItem("recurring_generated")) return;
    sessionStorage.setItem("recurring_generated", "1");
    fetch("/api/recurring-transactions/generate", { method: "POST" }).catch(() => {});
  }, []);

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
      const dateRange = getDateRange(period, selectedMonth, customStart, customEnd);
      const pluggyUrl = `/api/pluggy/finance-summary?from=${dateRange.from}&to=${dateRange.to}`;

      const [summaryRes, chartRes, pluggyRes] = await Promise.all([
        fetch(summaryUrl),
        fetch(chartUrl),
        fetch(pluggyUrl).catch(() => null),
      ]);

      const [summaryData, chartResData] = await Promise.all([
        summaryRes.json(),
        chartRes.json(),
      ]);

      const pluggySummaryData = pluggyRes && pluggyRes.ok ? await pluggyRes.json() : null;

      setSummary(summaryData);
      setChartData(chartResData.chartData || []);
      setCategoryData(chartResData.categoryBreakdown || []);
      setGroupData(chartResData.groupBreakdown || []);
      setPluggyData(pluggySummaryData);
      setRefreshKey((k) => k + 1);
    } catch (error) {
      console.error("Error loading finance data:", error);
    } finally {
      setLoading(false);
    }
  }, [period, selectedMonth, customStart, customEnd]);

  // Auto-refresh when Pluggy data changes (connect/sync/delete)
  useEffect(() => {
    const handler = () => {
      loadData();
      setRefreshKey((k) => k + 1);
    };
    window.addEventListener("pluggy-data-changed", handler);
    return () => window.removeEventListener("pluggy-data-changed", handler);
  }, [loadData]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSyncAll = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/pluggy/items");
      if (!res.ok) { setSyncing(false); return; }
      const data = await res.json();
      const items = (data.items || []).filter((i: any) => i.status !== "DISCONNECTED");
      if (items.length === 0) { setSyncing(false); return; }
      await Promise.all(
        items.map((item: any) =>
          fetch(`/api/pluggy/items/${item.id}/sync`, { method: "POST" }).catch(() => null)
        )
      );
      // Wait for sync to process, then refresh
      setTimeout(() => {
        loadData();
        window.dispatchEvent(new Event("pluggy-data-changed"));
      }, 5000);
      setTimeout(() => {
        loadData();
        window.dispatchEvent(new Event("pluggy-data-changed"));
        setSyncing(false);
      }, 15000);
    } catch {
      setSyncing(false);
    }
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
        <div className="dot-spinner">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="dot-spinner__dot" style={{ animationDelay: `${i * 0.15}s`, transform: `rotate(${i * 45}deg) translateY(-18px)` }} />
          ))}
        </div>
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
          { value: "month" as const, label: "6 meses" },
          { value: "year" as const, label: "12 meses" },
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
            className="p-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200 min-w-[100px] text-center capitalize">
            {monthLabel}
          </span>
          <button
            onClick={() => navigateMonth(1)}
            disabled={selectedMonth >= currentMonth}
            className="p-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed"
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
            className="h-11 px-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:[color-scheme:dark]"
          />
          <label className="text-xs text-zinc-400">Até</label>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            min={customStart}
            max={new Date().toISOString().split("T")[0]}
            className="h-11 px-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:[color-scheme:dark]"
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
      <Card
        className={`group relative p-4 border-l-4 ${
          cBal >= 0 ? "border-l-green-500" : "border-l-red-500"
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">Saldo Atual</span>
          <DollarSign
            className={`w-4 h-4 ${
              cBal >= 0 ? "text-green-500" : "text-red-500"
            }`}
          />
        </div>
        <p
          className={`text-lg lg:text-xl font-bold ${
            cBal >= 0 ? "text-green-400" : "text-red-400"
          }`}
        >
          {formatCurrency(animCBal)}
        </p>
        <button
          type="button"
          onClick={() => setIsAdjustOpen(true)}
          className="mt-2 text-[11px] text-violet-300 hover:text-violet-200 underline-offset-2 hover:underline"
        >
          Ajustar saldo →
        </button>
      </Card>

      <Card className="p-4 border-l-4 border-l-green-500/50 cursor-pointer hover:bg-zinc-100/50 dark:hover:bg-zinc-800/50 transition-colors" onClick={() => setDetailType("income")}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">Total que entrou</span>
          <ArrowUpRight className="w-4 h-4 text-green-500" />
        </div>
        <p className="text-lg lg:text-xl font-bold text-green-400">
          {formatCurrency(animIncome)}
        </p>
      </Card>

      <Card className="p-4 border-l-4 border-l-red-500/50 cursor-pointer hover:bg-zinc-100/50 dark:hover:bg-zinc-800/50 transition-colors" onClick={() => setDetailType("expense")}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">Total que saiu</span>
          <ArrowDownRight className="w-4 h-4 text-red-500" />
        </div>
        <p className="text-lg lg:text-xl font-bold text-red-400">
          {formatCurrency(animExpense)}
        </p>
      </Card>

      <Card
        className={`p-4 border-l-4 cursor-pointer hover:bg-zinc-100/50 dark:hover:bg-zinc-800/50 transition-colors ${
          pBal >= 0 ? "border-l-blue-500" : "border-l-orange-500"
        }`}
        onClick={() => setDetailType("result")}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">Diferença no período</span>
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
        <p className="text-[10px] mt-1 text-zinc-500 leading-tight">
          {pBal >= 0
            ? `Você ganhou ${formatCurrency(Math.abs(pBal))} a mais do que gastou`
            : `Você gastou ${formatCurrency(Math.abs(pBal))} a mais do que ganhou`}
        </p>
      </Card>
    </div>
  );

  const balanceChart = (
    <Card className="p-6">
      <div className="flex items-center gap-2 mb-1">
        <TrendingUp className="w-5 h-5 text-primary-500" />
        <h2 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
          Evolução do seu padrão financeiro
        </h2>
      </div>
      <p className="text-xs text-zinc-500 mb-4 leading-relaxed">
        Mostra se você está gastando mais ou ganhando mais ao longo do tempo. Valores negativos não são dívidas — apenas indicam que os gastos superaram os ganhos no período.
      </p>
      <BalanceLineChart data={chartData.map((d) => ({ date: d.date, balance: d.balance }))} valuesHidden={valuesHidden} />
      <p className="text-[10px] text-zinc-600 mt-3 text-center">
        Enquanto o gráfico abaixo mostra mês a mês, este mostra o efeito acumulado do seu padrão financeiro.
      </p>
    </Card>
  );

  const incomeExpenseChart = (
    <Card className="p-6">
      <div className="flex items-center gap-2 mb-1">
        <TrendingDown className="w-5 h-5 text-orange-500" />
        <h2 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
          O que entrou vs o que saiu
        </h2>
      </div>
      <p className="text-xs text-zinc-500 mb-4">
        Comparativo período a período entre o que você recebeu e o que gastou.
      </p>
      <IncomeExpenseBarChart data={chartData} valuesHidden={valuesHidden} />
    </Card>
  );

  const categoryBreakdown = (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-4">
        <PieChart className="w-5 h-5 text-purple-500" />
        <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
          Despesas por Categoria
        </h2>
      </div>
      <CategoryDonutChart data={categoryData} groups={groupData} total={totalExpenses} onCategoryClick={handleCategoryClick} valuesHidden={valuesHidden} />
    </Card>
  );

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
                Entrou mais do que saiu neste período. Continue assim!
              </li>
            )}
            {summary && summary.periodBalance < 0 && (
              <li className="text-orange-400">
                Saiu mais do que entrou neste período. Fique atento!
              </li>
            )}
          </ul>
        </div>
      </div>
    </Card>
  );

  const creditCards = <CreditCardSummaryCard refreshKey={refreshKey} valuesHidden={valuesHidden} />;
  const bankConnections = (
    <div className="space-y-3">
      <OpenFinanceSection refreshKey={refreshKey} />
      {!pluggyData?.hasData && (
        <StatementUploadCard onUpload={() => setIsUploadOpen(true)} />
      )}
    </div>
  );
  const txDateRange = getDateRange(period, selectedMonth, customStart, customEnd);
  const bankTransactions = <PluggyTransactionsList refreshKey={refreshKey} valuesHidden={valuesHidden} dateFrom={txDateRange.from} dateTo={txDateRange.to} />;

  const budgetsSection = (
    <BudgetsSection
      monthYear={period === "thismonth" ? selectedMonth : undefined}
      hideValues={valuesHidden}
      limit={4}
      variant="preview"
    />
  );

  const goalsSection = (
    <GoalsSection hideValues={valuesHidden} limit={3} variant="preview" />
  );

  const alertsFeedSection = <AlertsFeed limit={5} />;

  const monthOverMonthSection = <MonthOverMonthCard hideValues={valuesHidden} />;

  const recurringSection = (
    <RecurringSection hideValues={valuesHidden} limit={4} variant="preview" />
  );

  // Section widgets — each is independent and self-hiding when empty
  const sectionWidgets: Record<string, React.ReactNode> = {
    "summary-cards": summaryCards,
    "alerts": alertsFeedSection,
    "month-over-month": monthOverMonthSection,
    "recurring": recurringSection,
    "budgets": budgetsSection,
    "goals": goalsSection,
    "credit-cards": creditCards,
    "balance-chart": balanceChart,
    "income-expense-chart": incomeExpenseChart,
    "category-breakdown": categoryBreakdown,
    "bank-connections": bankConnections,
    "bank-transactions": bankTransactions,
    "insights": insights,
  };

  return (
    <>
      <Header stats={stats} userName={userName} userImage={userImage} />
      <TransactionManagementModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onRefresh={() => loadData()}
      />
      <AiAnalysisModal
        isOpen={isAiAnalysisOpen}
        onClose={() => setIsAiAnalysisOpen(false)}
      />
      <StatementUploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onSuccess={() => loadData()}
      />
      <AdjustBalanceModal
        open={isAdjustOpen}
        currentBalance={cBal}
        onClose={() => setIsAdjustOpen(false)}
        onSaved={() => loadData()}
      />
      <CategoryManagerModal
        open={isCategoryManagerOpen}
        onClose={() => setIsCategoryManagerOpen(false)}
        onChanged={() => loadData()}
      />
      {drillDownCategory && (
        <CategoryTransactionsModal
          isOpen
          onClose={() => setDrillDownCategory(null)}
          onRefresh={() => loadData()}
          categoryName={drillDownCategory.name}
          categoryEmoji={drillDownCategory.emoji}
          categoryColor={drillDownCategory.color}
          groupId={drillDownCategory.groupId}
          month={selectedMonth}
          period={period}
          startDate={period === "custom" ? customStart : undefined}
          endDate={period === "custom" ? customEnd : undefined}
        />
      )}
      {detailType && (
        <IncomeExpenseDetailModal
          isOpen
          onClose={() => setDetailType(null)}
          filterType={detailType}
          period={period}
          month={selectedMonth}
          startDate={period === "custom" ? customStart : undefined}
          endDate={period === "custom" ? customEnd : undefined}
          valuesHidden={valuesHidden}
        />
      )}

      <main className="max-w-md lg:max-w-7xl mx-auto px-5 lg:px-6 py-8 lg:py-6 mb-24 lg:mb-20">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">Finanças</h1>
            <p className="text-sm text-zinc-500">
              {period === "today" ? "Hoje" :
               period === "day" ? "Últimos 7 dias" :
               period === "week" ? "Últimos 30 dias" :
               period === "thismonth" ? format(new Date(selectedMonth + "-15"), "MMMM yyyy", { locale: ptBR }) :
               period === "month" ? "Últimos 6 meses" :
               period === "year" ? "Últimos 12 meses" :
               period === "custom" && customStart && customEnd ? `${customStart.split("-").reverse().join("/")} — ${customEnd.split("-").reverse().join("/")}` :
               "—"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsAiAnalysisOpen(true)}
              className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors group"
              title="Análise por IA"
            >
              <Sparkles className="w-5 h-5 text-primary-400 group-hover:text-primary-300" />
            </button>
            {OPEN_FINANCE_ENABLED && (
              <button
                onClick={handleSyncAll}
                disabled={syncing}
                className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
                title="Sincronizar dados bancários"
              >
                <RefreshCw className={`w-5 h-5 text-zinc-400 ${syncing ? "animate-spin text-primary-400" : ""}`} />
              </button>
            )}
            <ExportButton
              monthYear={period === "thismonth" ? selectedMonth : undefined}
              className="hidden sm:flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/40 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-60"
            />
            <button
              onClick={toggleHidden}
              className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={valuesHidden ? "Mostrar valores" : "Ocultar valores"}
            >
              {valuesHidden ? (
                <EyeOff className="w-5 h-5 text-zinc-400" />
              ) : (
                <Eye className="w-5 h-5 text-zinc-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsCategoryManagerOpen(true)}
              className="hidden sm:flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/40 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-violet-500/40 hover:text-violet-300"
              title="Gerenciar categorias"
            >
              <Tags className="w-3.5 h-3.5" />
              Categorias
            </button>
            <Button onClick={() => setIsFormOpen(true)} className="gap-2">
              <Settings2 className="w-4 h-4" />
              Gerenciar
            </Button>
          </div>
        </div>

        {/* Open Finance pausado — banner informativo dismissible */}
        {!OPEN_FINANCE_ENABLED && (
          <div className="mb-6">
            <OpenFinancePausedBanner />
          </div>
        )}

        {/* Period selector */}
        <div className="mb-6">
          {periodSelector}
        </div>

        {/* Desktop: full-width sections + 2-column grid */}
        <div className="hidden lg:block space-y-4">
          {/* Full-width: Summary Cards */}
          {sectionWidgets["summary-cards"]}

          {/* Full-width: Alerts (auto-hide if empty) */}
          {sectionWidgets["alerts"]}

          {/* Full-width: Month-over-Month */}
          {sectionWidgets["month-over-month"]}

          {/* Full-width: Recurring transactions */}
          {sectionWidgets["recurring"]}

          {/* Full-width: Budgets preview */}
          {sectionWidgets["budgets"]}

          {/* Full-width: Goals preview */}
          {sectionWidgets["goals"]}

          {/* Full-width: Insights */}
          {sectionWidgets["insights"]}

          {/* 2-column grid for analysis cards */}
          <SortablePageGrid
            storageKey="lumeon-finance-grid-v3"
            defaultLeft={FINANCE_LEFT_SECTIONS}
            defaultRight={FINANCE_RIGHT_SECTIONS}
          >
            {sectionWidgets}
          </SortablePageGrid>

          {/* Full-width: Bank Transactions */}
          {OPEN_FINANCE_ENABLED && sectionWidgets["bank-transactions"]}
        </div>

        {/* Mobile: single-column sortable layout */}
        <div className="lg:hidden">
          <SortablePageSections
            storageKey="lumeon-finance-layout-v3"
            sections={FINANCE_SECTIONS}
          >
            {sectionWidgets}
          </SortablePageSections>
        </div>
      </main>
    </>
  );
}
