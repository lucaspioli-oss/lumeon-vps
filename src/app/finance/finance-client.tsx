"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SortablePageSections } from "@/components/ui/sortable-page-sections";
import type { PageSection } from "@/components/ui/sortable-page-sections";
import { SortablePageGrid } from "@/components/ui/sortable-page-grid";
import { TransactionManagementModal } from "@/components/finance/transaction-management-modal";
import { TransactionForm } from "@/components/finance/transaction-form";
import { TransferForm } from "@/components/finance/transfer-form";
import { ScopeToggle, type Scope } from "@/components/finance/scope-toggle";
import { RecentTransactionsCard } from "@/components/finance/recent-transactions-card";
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
  ArrowLeftRight,
  Wallet,
  CreditCard,
  Sliders,
  Plus,
  LayoutGrid,
  Check,
  LineChart,
} from "lucide-react";
import { format } from "date-fns";
import { useDateLocale } from "@/lib/hooks/use-date-locale";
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

type TFn = (key: string) => string;

function buildFinanceSections(t: TFn): PageSection[] {
  return [
    { id: "summary-cards", title: t("sections.summaryTitle"), description: t("sections.summaryDesc") },
    { id: "recent-transactions", title: t("sections.recentTitle"), description: t("sections.recentDesc") },
    { id: "alerts", title: t("sections.alertsTitle"), description: t("sections.alertsDesc") },
    { id: "recurring", title: t("sections.recurringTitle"), description: t("sections.recurringDesc") },
    { id: "budgets", title: t("sections.budgetsTitle"), description: t("sections.budgetsDesc") },
    { id: "goals", title: t("sections.goalsTitle"), description: t("sections.goalsDesc") },
    { id: "month-over-month", title: t("sections.monthOverMonthTitle"), description: t("sections.monthOverMonthDesc") },
    { id: "insights", title: t("sections.insightsTitle"), description: t("sections.insightsDesc") },
    { id: "category-breakdown", title: t("sections.categoryBreakdownTitle"), description: t("sections.categoryBreakdownDesc") },
    { id: "income-category-breakdown", title: t("sections.incomeCategoryBreakdownTitle"), description: t("sections.categoryBreakdownDesc") },
    { id: "income-expense-chart", title: t("sections.incomeExpenseChartTitle"), description: t("sections.incomeExpenseChartDesc") },
    { id: "balance-chart", title: t("sections.balanceChartTitle"), description: t("sections.balanceChartDesc") },
    ...(OPEN_FINANCE_ENABLED
      ? ([
          { id: "credit-cards", title: t("sections.creditCardsTitle"), description: t("sections.creditCardsDesc") },
          { id: "bank-connections", title: t("sections.bankConnectionsTitle"), description: t("sections.bankConnectionsDesc") },
          { id: "bank-transactions", title: t("sections.bankTransactionsTitle"), description: t("sections.bankTransactionsDesc") },
        ] as PageSection[])
      : []),
  ];
}

function buildFinanceLeftSections(t: TFn): PageSection[] {
  return [
    { id: "balance-chart", title: t("sections.balanceChartTitle"), description: t("sections.balanceChartDesc") },
    { id: "income-expense-chart", title: t("sections.incomeExpenseChartTitle"), description: t("sections.incomeExpenseChartDesc") },
    ...(OPEN_FINANCE_ENABLED
      ? ([{ id: "bank-connections", title: t("sections.bankConnectionsTitle"), description: t("sections.bankConnectionsDesc") }] as PageSection[])
      : []),
  ];
}

function buildFinanceRightSections(t: TFn): PageSection[] {
  return [
    { id: "category-breakdown", title: t("sections.categoryBreakdownTitle"), description: t("sections.categoryBreakdownDesc") },
    { id: "income-category-breakdown", title: t("sections.incomeCategoryBreakdownTitle"), description: t("sections.categoryBreakdownDesc") },
    ...(OPEN_FINANCE_ENABLED
      ? ([{ id: "credit-cards", title: t("sections.creditCardsTitle"), description: t("sections.creditCardsDesc") }] as PageSection[])
      : []),
  ];
}

function buildFinanceTopSections(t: TFn): PageSection[] {
  return [
    { id: "summary-cards", title: t("sections.summaryTitle"), description: t("sections.summaryDesc") },
    { id: "recent-transactions", title: t("sections.recentTitle"), description: t("sections.recentDesc") },
    { id: "alerts", title: t("sections.alertsTitle"), description: t("sections.alertsDesc") },
    { id: "recurring", title: t("sections.recurringTitle"), description: t("sections.recurringDesc") },
    { id: "budgets", title: t("sections.budgetsTitle"), description: t("sections.budgetsDesc") },
    { id: "goals", title: t("sections.goalsTitle"), description: t("sections.goalsDesc") },
    { id: "month-over-month", title: t("sections.monthOverMonthTitle"), description: t("sections.monthOverMonthDesc") },
    { id: "insights", title: t("sections.insightsTitle"), description: t("sections.insightsDesc") },
  ];
}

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
  const t = useTranslations("finance");
  const tInv = useTranslations("investments");
  const dfLocale = useDateLocale();
  // Atalho da carteira: restrito a admin (ver `investmentsEnabledFor`). A fonte
  // é `/api/me/access`, o gate canônico do app — não há SessionProvider nesta
  // árvore, então `useSession` não serve aqui. Enquanto não responde, o atalho
  // fica oculto: aparecer e sumir seria pior que aparecer um instante depois.
  const [showCarteira, setShowCarteira] = useState(false);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
  const [categoryData, setCategoryData] = useState<CategoryData[]>([]);
  const [groupData, setGroupData] = useState<GroupData[]>([]);
  const [incomeCategoryData, setIncomeCategoryData] = useState<CategoryData[]>([]);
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
  const [isTxFormOpen, setIsTxFormOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [txFormMode, setTxFormMode] = useState<"single" | "recurring">("single");
  const [showBusinessFinances, setShowBusinessFinances] = useState(false);
  const [scope, setScope] = useState<Scope>("all");
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [customizing, setCustomizing] = useState(false);
  const [valuesHidden, setValuesHidden] = useState(true);
  const [userName, setUserName] = useState<string | null>(null);
  const [userImage, setUserImage] = useState<string | null>(null);
  const [drillDownCategory, setDrillDownCategory] = useState<{ name: string; emoji: string; color: string; groupId?: string; txType?: "income" | "expense" } | null>(null);
  const [detailType, setDetailType] = useState<"income" | "expense" | "result" | null>(null);
  const [syncing, setSyncing] = useState(false);

  const handleCategoryClick = useCallback((name: string, emoji: string, color: string, groupId?: string) => {
    setDrillDownCategory({ name, emoji, color, groupId, txType: "expense" });
  }, []);

  const handleIncomeCategoryClick = useCallback((name: string, emoji: string, color: string, groupId?: string) => {
    setDrillDownCategory({ name, emoji, color, groupId, txType: "income" });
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

  // Atalho da carteira de investimentos. Falha silenciosa de propósito: se o
  // gate não responder, a aba de finanças inteira não pode quebrar por causa de
  // um atalho.
  useEffect(() => {
    let alive = true;
    fetch("/api/me/access")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (alive && j?.user?.isAdmin === true) setShowCarteira(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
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

  // Carrega flag PF/PJ do user; se desligado, força scope = "all"
  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (s && typeof s.showBusinessFinances === "boolean") {
          setShowBusinessFinances(s.showBusinessFinances);
          if (!s.showBusinessFinances) setScope("all");
        }
      })
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    try {
      let params = `period=${period}`;
      if (period === "thismonth") {
        params += `&month=${selectedMonth}`;
      } else if (period === "custom" && customStart && customEnd) {
        params += `&startDate=${customStart}&endDate=${customEnd}`;
      }
      if (scope !== "all") params += `&scope=${scope}`;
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
      setIncomeCategoryData(chartResData.incomeCategoryBreakdown || []);
      setPluggyData(pluggySummaryData);
      setRefreshKey((k) => k + 1);
    } catch (error) {
      console.error("Error loading finance data:", error);
    } finally {
      setLoading(false);
    }
  }, [period, selectedMonth, customStart, customEnd, scope]);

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

  const FINANCE_SECTIONS = buildFinanceSections(t);
  const FINANCE_LEFT_SECTIONS = buildFinanceLeftSections(t);
  const FINANCE_RIGHT_SECTIONS = buildFinanceRightSections(t);
  const FINANCE_TOP_SECTIONS = buildFinanceTopSections(t);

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
  const totalIncomesByCategory = incomeCategoryData.reduce((sum, c) => sum + c.amount, 0);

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
      return format(new Date(selectedMonth + "-15"), "MMM yyyy", { locale: dfLocale });
    } catch { return selectedMonth; }
  })();

  // Period selector (shared between layouts)
  const periodSelector = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { value: "today" as const, label: t("period.today") },
          { value: "day" as const, label: t("period.day") },
          { value: "week" as const, label: t("period.week") },
          { value: "thismonth" as const, label: t("period.thismonth") },
          { value: "month" as const, label: t("period.month") },
          { value: "year" as const, label: t("period.year") },
          { value: "custom" as const, label: t("period.custom") },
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
              {t("period.currentMonth")}
            </button>
          )}
        </div>
      )}

      {/* Custom date range */}
      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-zinc-400">{t("period.from")}</label>
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            max={customEnd || new Date().toISOString().split("T")[0]}
            className="h-11 px-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:[color-scheme:dark]"
          />
          <label className="text-xs text-zinc-400">{t("period.to")}</label>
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

  // Quick-actions bar — atalhos visíveis pra ações financeiras frequentes
  const quickActions = (
    <div className={`grid grid-cols-2 gap-2 ${showCarteira ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
      <button
        type="button"
        onClick={() => setIsTransferOpen(true)}
        className="group flex items-center gap-2.5 rounded-xl border border-violet-500/30 bg-violet-500/5 px-3 py-2.5 text-left transition hover:border-violet-500/60 hover:bg-violet-500/10"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300 transition group-hover:bg-violet-500/25">
          <ArrowLeftRight className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-zinc-100">{t("quickActions.transfer")}</div>
          <div className="truncate text-[10px] text-zinc-500">{t("quickActions.transferHint")}</div>
        </div>
      </button>

      <Link
        href="/finance/contas"
        className="group flex items-center gap-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/5 px-3 py-2.5 text-left transition hover:border-cyan-500/60 hover:bg-cyan-500/10"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 transition group-hover:bg-cyan-500/25">
          <Wallet className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-zinc-100">{t("quickActions.accounts")}</div>
          <div className="truncate text-[10px] text-zinc-500">{t("quickActions.accountsHint")}</div>
        </div>
      </Link>

      <Link
        href="/finance/cartoes"
        className="group flex items-center gap-2.5 rounded-xl border border-pink-500/30 bg-pink-500/5 px-3 py-2.5 text-left transition hover:border-pink-500/60 hover:bg-pink-500/10"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pink-500/15 text-pink-300 transition group-hover:bg-pink-500/25">
          <CreditCard className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-zinc-100">{t("quickActions.cards")}</div>
          <div className="truncate text-[10px] text-zinc-500">{t("quickActions.cardsHint")}</div>
        </div>
      </Link>

      <button
        type="button"
        onClick={() => setIsAdjustOpen(true)}
        className="group flex items-center gap-2.5 rounded-xl border border-zinc-700/60 bg-zinc-800/30 px-3 py-2.5 text-left transition hover:border-zinc-600 hover:bg-zinc-800/60"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-700/40 text-zinc-300 transition group-hover:bg-zinc-700/60">
          <Sliders className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-zinc-100">{t("quickActions.adjustBalance")}</div>
          <div className="truncate text-[10px] text-zinc-500">{t("quickActions.adjustBalanceHint")}</div>
        </div>
      </button>

      {/* Carteira de investimentos: restrita a admin enquanto o parser cobrir
          uma corretora só e o serviço não tiver exclusão de titular (LGPD).
          Ver `investmentsEnabledFor` em lib/feature-flags. */}
      {showCarteira && (
        <Link
          href="/finance/carteira"
          className="group flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5 text-left transition hover:border-emerald-500/60 hover:bg-emerald-500/10"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300 transition group-hover:bg-emerald-500/25">
            <LineChart className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-100">{tInv("page.title")}</div>
            <div className="truncate text-[10px] text-zinc-500">{tInv("totals.patrimony")}</div>
          </div>
        </Link>
      )}
    </div>
  );

  const summaryCards = (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <Card
        className={`group relative p-4 border-l-4 ${
          cBal >= 0 ? "border-l-green-500" : "border-l-red-500"
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">{t("summary.currentBalance")}</span>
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
      </Card>

      <Card
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setDetailType("income")}
        className="group p-4 border-l-4 border-l-green-500/50 cursor-pointer hover:border-l-green-500 hover:bg-zinc-100/50 dark:hover:bg-zinc-800/50 transition-colors"
        onClick={() => setDetailType("income")}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">{t("summary.totalIncome")}</span>
          <ArrowUpRight className="w-4 h-4 text-green-500" />
        </div>
        <p className="text-lg lg:text-xl font-bold text-green-400">
          {formatCurrency(animIncome)}
        </p>
        <p className="mt-1 text-[10px] text-green-400/60 group-hover:text-green-300 flex items-center gap-0.5">
          {t("summary.seeDetails")} <ArrowUpRight className="w-2.5 h-2.5" />
        </p>
      </Card>

      <Card
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setDetailType("expense")}
        className="group p-4 border-l-4 border-l-red-500/50 cursor-pointer hover:border-l-red-500 hover:bg-zinc-100/50 dark:hover:bg-zinc-800/50 transition-colors"
        onClick={() => setDetailType("expense")}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">{t("summary.totalExpense")}</span>
          <ArrowDownRight className="w-4 h-4 text-red-500" />
        </div>
        <p className="text-lg lg:text-xl font-bold text-red-400">
          {formatCurrency(animExpense)}
        </p>
        <p className="mt-1 text-[10px] text-red-400/60 group-hover:text-red-300 flex items-center gap-0.5">
          {t("summary.seeDetails")} <ArrowUpRight className="w-2.5 h-2.5" />
        </p>
      </Card>

      <Card
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setDetailType("result")}
        className={`group p-4 border-l-4 cursor-pointer hover:bg-zinc-100/50 dark:hover:bg-zinc-800/50 transition-colors ${
          pBal >= 0 ? "border-l-blue-500/50 hover:border-l-blue-500" : "border-l-orange-500/50 hover:border-l-orange-500"
        }`}
        onClick={() => setDetailType("result")}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-400">{t("summary.periodDifference")}</span>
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
            ? t("summary.earnedMore", { amount: formatCurrency(Math.abs(pBal)) })
            : t("summary.spentMore", { amount: formatCurrency(Math.abs(pBal)) })}
        </p>
      </Card>
    </div>
  );

  const balanceChart = (
    <Card className="p-6">
      <div className="flex items-center gap-2 mb-1">
        <TrendingUp className="w-5 h-5 text-primary-500" />
        <h2 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
          {t("charts.balanceTitle")}
        </h2>
      </div>
      <p className="text-xs text-zinc-500 mb-4 leading-relaxed">
        {t("charts.balanceDesc")}
      </p>
      <BalanceLineChart data={chartData.map((d) => ({ date: d.date, balance: d.balance }))} valuesHidden={valuesHidden} />
      <p className="text-[10px] text-zinc-600 mt-3 text-center">
        {t("charts.balanceFooter")}
      </p>
    </Card>
  );

  const incomeExpenseChart = (
    <Card className="p-6">
      <div className="flex items-center gap-2 mb-1">
        <TrendingDown className="w-5 h-5 text-orange-500" />
        <h2 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
          {t("charts.incomeExpenseTitle")}
        </h2>
      </div>
      <p className="text-xs text-zinc-500 mb-4">
        {t("charts.incomeExpenseDesc")}
      </p>
      <IncomeExpenseBarChart data={chartData} valuesHidden={valuesHidden} />
    </Card>
  );

  const categoryBreakdown = (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-4">
        <PieChart className="w-5 h-5 text-purple-500" />
        <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
          {t("charts.expensesByCategory")}
        </h2>
      </div>
      <CategoryDonutChart data={categoryData} groups={groupData} total={totalExpenses} onCategoryClick={handleCategoryClick} valuesHidden={valuesHidden} />
    </Card>
  );

  const incomeCategoryBreakdown = (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-4">
        <PieChart className="w-5 h-5 text-green-500" />
        <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
          {t("charts.incomeByCategory")}
        </h2>
      </div>
      <CategoryDonutChart
        data={incomeCategoryData}
        total={totalIncomesByCategory}
        onCategoryClick={handleIncomeCategoryClick}
        valuesHidden={valuesHidden}
        emptyLabel={t("charts.noIncomeRegistered")}
      />
    </Card>
  );

  const insights = (
    <Card className="p-5 border border-primary-800">
      <div className="flex items-start gap-3">
        <Calendar className="w-5 h-5 text-primary-400 mt-0.5" />
        <div>
          <h3 className="font-semibold text-primary-100 mb-1 text-sm">
            {t("insights.title")}
          </h3>
          <ul className="space-y-1 text-sm text-primary-300">
            <li>
              {t("insights.spentToday")} <strong>{formatCurrency(animTodayExpense)}</strong>
            </li>
            {categoryData.length > 0 && (
              <li>
                {t("insights.largestCategory")} <strong>{categoryData[0].emoji} {categoryData[0].name}</strong> (
                {formatCurrency(categoryData[0].amount)})
              </li>
            )}
            {summary && summary.periodBalance >= 0 && (
              <li className="text-green-400">
                {t("insights.positivePeriod")}
              </li>
            )}
            {summary && summary.periodBalance < 0 && (
              <li className="text-orange-400">
                {t("insights.negativePeriod")}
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
      refreshKey={refreshKey}
    />
  );

  const goalsSection = (
    <GoalsSection hideValues={valuesHidden} limit={3} variant="preview" refreshKey={refreshKey} />
  );

  const alertsFeedSection = <AlertsFeed limit={5} refreshKey={refreshKey} />;

  const monthOverMonthSection = <MonthOverMonthCard hideValues={valuesHidden} refreshKey={refreshKey} />;

  const recurringSection = (
    <RecurringSection
      hideValues={valuesHidden}
      limit={4}
      variant="preview"
      refreshKey={refreshKey}
      onCreateRequest={() => {
        setTxFormMode("recurring");
        setIsTxFormOpen(true);
      }}
    />
  );

  const recentTransactionsSection = (
    <RecentTransactionsCard
      hideValues={valuesHidden}
      limit={8}
      refreshKey={refreshKey}
      onSeeAll={() => setIsFormOpen(true)}
      onChanged={() => loadData()}
    />
  );

  // Section widgets — each is independent and self-hiding when empty
  const sectionWidgets: Record<string, React.ReactNode> = {
    "summary-cards": (
      <div className="space-y-3">
        {quickActions}
        {summaryCards}
      </div>
    ),
    "recent-transactions": recentTransactionsSection,
    "alerts": alertsFeedSection,
    "month-over-month": monthOverMonthSection,
    "recurring": recurringSection,
    "budgets": budgetsSection,
    "goals": goalsSection,
    "credit-cards": creditCards,
    "balance-chart": balanceChart,
    "income-expense-chart": incomeExpenseChart,
    "category-breakdown": categoryBreakdown,
    "income-category-breakdown": incomeCategoryBreakdown,
    "bank-connections": bankConnections,
    "bank-transactions": bankTransactions,
    "insights": insights,
  };

  return (
    <>
      <TransactionManagementModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onRefresh={() => {
          loadData();
          setRefreshKey((k) => k + 1);
        }}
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
        onSaved={() => {
          loadData();
          setRefreshKey((k) => k + 1);
        }}
      />
      <CategoryManagerModal
        open={isCategoryManagerOpen}
        onClose={() => setIsCategoryManagerOpen(false)}
        onChanged={() => loadData()}
      />
      <TransactionForm
        isOpen={isTxFormOpen}
        defaultMode={txFormMode}
        onClose={() => setIsTxFormOpen(false)}
        onSuccess={() => {
          setRefreshKey((k) => k + 1);
        }}
        onRefresh={() => {
          loadData();
        }}
      />
      <TransferForm
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        onSuccess={() => {
          loadData();
          setRefreshKey((k) => k + 1);
        }}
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
          txType={drillDownCategory.txType}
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
            <h1 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{t("title")}</h1>
            <p className="text-sm text-zinc-500">
              {period === "today" ? t("period.today") :
               period === "day" ? t("period.rangeLast7") :
               period === "week" ? t("period.rangeLast30") :
               period === "thismonth" ? format(new Date(selectedMonth + "-15"), "MMMM yyyy", { locale: dfLocale }) :
               period === "month" ? t("period.rangeLast6Months") :
               period === "year" ? t("period.rangeLast12Months") :
               period === "custom" && customStart && customEnd ? `${customStart.split("-").reverse().join("/")} — ${customEnd.split("-").reverse().join("/")}` :
               "—"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {showBusinessFinances && (
              <ScopeToggle value={scope} onChange={setScope} className="hidden sm:inline-flex" />
            )}
            <button
              onClick={() => setIsAiAnalysisOpen(true)}
              className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors group"
              title={t("aiAnalysisTitle")}
            >
              <Sparkles className="w-5 h-5 text-primary-400 group-hover:text-primary-300" />
            </button>
            {OPEN_FINANCE_ENABLED && (
              <button
                onClick={handleSyncAll}
                disabled={syncing}
                className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
                title={t("syncBankData")}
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
              title={valuesHidden ? t("showValues") : t("hideValues")}
            >
              {valuesHidden ? (
                <EyeOff className="w-5 h-5 text-zinc-400" />
              ) : (
                <Eye className="w-5 h-5 text-zinc-400" />
              )}
            </button>
            <button
              onClick={() => setCustomizing((v) => !v)}
              className={`p-2 rounded-lg transition-colors ${
                customizing
                  ? "bg-primary-500/20 text-primary-300"
                  : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400"
              }`}
              title={customizing ? t("finishCustomize") : t("customizeSections")}
            >
              {customizing ? <Check className="w-5 h-5" /> : <LayoutGrid className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => setIsCategoryManagerOpen(true)}
              className="hidden sm:flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/40 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-violet-500/40 hover:text-violet-300"
              title={t("manageCategories")}
            >
              <Tags className="w-3.5 h-3.5" />
              {t("manageCategories")}
            </button>
            <button
              type="button"
              onClick={() => setIsFormOpen(true)}
              className="hidden sm:flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/40 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-violet-500/40 hover:text-violet-300"
              title={t("viewEditAllTransactions")}
            >
              <Settings2 className="w-3.5 h-3.5" />
              {t("transactions")}
            </button>
            <Button
              onClick={() => {
                setTxFormMode("single");
                setIsTxFormOpen(true);
              }}
              className="gap-2"
            >
              <Plus className="w-4 h-4" />
              {t("addTransaction")}
            </Button>
          </div>
        </div>

        {/* Banner do modo personalização */}
        {customizing && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-primary-500/30 bg-primary-500/10 px-4 py-2.5">
            <p className="text-xs text-primary-200">
              {t("customizeBanner")}
            </p>
            <button
              onClick={() => setCustomizing(false)}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-primary-500 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-primary-400"
            >
              <Check className="w-3.5 h-3.5" />
              {t("finish")}
            </button>
          </div>
        )}

        {/* Open Finance pausado — banner informativo dismissible */}
        {!OPEN_FINANCE_ENABLED && (
          <div className="mb-6">
            <OpenFinancePausedBanner />
          </div>
        )}

        {/* ScopeToggle mobile (sm:hidden) — desktop fica no header */}
        {showBusinessFinances && (
          <div className="mb-4 flex justify-end sm:hidden">
            <ScopeToggle value={scope} onChange={setScope} compact />
          </div>
        )}

        {/* Period selector */}
        <div className="mb-6">
          {periodSelector}
        </div>

        {/* Desktop: full-width sections (reordenáveis) + 2-column grid.
            O modo "Personalizar" (header) controla os dois blocos de uma vez. */}
        <div className="hidden lg:block space-y-4">
          <SortablePageSections
            storageKey="lumeon-finance-top-v1"
            sections={FINANCE_TOP_SECTIONS}
            externalEditMode={customizing}
            hideToggle
          >
            {sectionWidgets}
          </SortablePageSections>

          {/* 2-column grid for analysis cards */}
          <SortablePageGrid
            storageKey="lumeon-finance-grid-v3"
            defaultLeft={FINANCE_LEFT_SECTIONS}
            defaultRight={FINANCE_RIGHT_SECTIONS}
            externalEditMode={customizing}
            hideToggle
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
            externalEditMode={customizing}
            hideToggle
          >
            {sectionWidgets}
          </SortablePageSections>
        </div>
      </main>
    </>
  );
}
