"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import { Header } from "@/components/layout/header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SortablePageSections } from "@/components/ui/sortable-page-sections";
import type { PageSection } from "@/components/ui/sortable-page-sections";
import { SortablePageGrid } from "@/components/ui/sortable-page-grid";
import { MealForm } from "@/components/meals/meal-form";
import { WaterCard } from "@/components/meals/water-card";
import { WaterAnalyticsCard } from "@/components/meals/water-analytics-card";
import { MealPlanCard } from "@/components/meals/meal-plan-card";
import { AiInsightCard } from "@/components/ui/ai-insight-card";
import { MealsAiAnalysisModal } from "@/components/meals/meals-ai-analysis-modal";
import { MealPlanWizardModal } from "@/components/meals/meal-plan-wizard-modal";
import { MealPlanAdjustModal } from "@/components/meals/meal-plan-adjust-modal";
import { MealOptionDetailModal } from "@/components/meals/meal-option-detail-modal";
import { MacrosSummaryCard } from "@/components/meals/macros-summary-card";
import { TodayMealsList } from "@/components/meals/today-meals-list";
import { useMealPlan } from "@/hooks/useMealPlan";
import { useCachedFetch } from "@/hooks/use-cached-fetch";
import {
  UtensilsCrossed,
  Plus,
  Coffee,
  Utensils,
  Moon,
  Apple,
  TrendingUp,
  Award,
  Flame,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { format } from "date-fns";
import type { UserStats } from "@/types";
import { useDateLocale } from "@/lib/hooks/use-date-locale";
import type { MealPlanOnboarding, MealPlanMeal, MealPlanOption } from "@/types/meal-plan";

interface DailyMealData {
  date: string;
  breakfast: boolean;
  lunch: boolean;
  dinner: boolean;
  snack: boolean;
  total: number;
  healthy: number;
  ok: number;
  heavy: number;
}

interface MealAnalytics {
  chartData: DailyMealData[];
  typeBreakdown: {
    breakfast: number;
    lunch: number;
    dinner: number;
    snack: number;
  };
  qualityBreakdown: {
    healthy: number;
    ok: number;
    heavy: number;
  };
  currentStreak: number;
  avgMealsPerDay: number;
  totalMeals: number;
}

interface TodayMealItem {
  id: string;
  name: string;
  portion?: string | null;
  caloriesKcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
}

interface TodayMeal {
  id: string;
  type: string;
  quality: string;
  time?: string | null;
  note?: string | null;
  caloriesKcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  estimateSource?: string | null;
  items?: TodayMealItem[];
}

export default function MealsPage() {
  const t = useTranslations("meals");
  const dfLocale = useDateLocale();

  const TODAY_SECTIONS: PageSection[] = [
    { id: "today-meals", title: t("sections.todayMeals"), description: t("sections.todayMealsDesc") },
    { id: "ai-insights", title: t("sections.aiInsights"), description: t("sections.aiInsightsDesc") },
    { id: "macros", title: t("sections.macros"), description: t("sections.macrosDesc") },
    { id: "water", title: t("sections.water"), description: t("sections.waterDesc") },
    { id: "meal-plan", title: t("sections.mealPlan"), description: t("sections.mealPlanDesc") },
  ];

  const ANALYTICS_SECTIONS: PageSection[] = [
    { id: "ai-insights", title: t("sections.aiInsights"), description: t("sections.aiInsightsDesc") },
    { id: "meal-plan", title: t("sections.mealPlan"), description: t("sections.mealPlanDesc") },
    { id: "stats-cards", title: t("sections.stats"), description: t("sections.statsDesc") },
    { id: "water", title: t("sections.water"), description: t("sections.waterDesc") },
    { id: "macros", title: t("sections.macros"), description: t("sections.macrosDesc") },
    { id: "calendar", title: t("sections.calendar"), description: t("sections.calendarDesc") },
    { id: "type-distribution", title: t("sections.typeDistribution"), description: t("sections.typeDistributionDesc") },
    { id: "quality-analysis", title: t("sections.qualityAnalysis"), description: t("sections.qualityAnalysisDesc") },
    { id: "insights", title: t("sections.insights"), description: t("sections.insightsDesc") },
  ];

  // Desktop column sections – Today view
  const TODAY_LEFT: PageSection[] = [
    { id: "today-meals", title: t("sections.todayMeals"), description: t("sections.todayMealsDesc") },
    { id: "meal-plan", title: t("sections.mealPlan"), description: t("sections.mealPlanDesc") },
  ];
  const TODAY_RIGHT: PageSection[] = [
    { id: "ai-insights", title: t("sections.aiInsights"), description: t("sections.aiInsightsDesc") },
    { id: "macros", title: t("sections.macros"), description: t("sections.macrosDesc") },
    { id: "water", title: t("sections.water"), description: t("sections.waterDesc") },
  ];

  // Desktop column sections – Analytics view
  const ANALYTICS_LEFT: PageSection[] = [
    { id: "stats-cards", title: t("sections.stats"), description: t("sections.statsDesc") },
    { id: "calendar", title: t("sections.calendar"), description: t("sections.calendarDesc") },
    { id: "meal-plan", title: t("sections.mealPlan"), description: t("sections.mealPlanDesc") },
  ];
  const ANALYTICS_RIGHT: PageSection[] = [
    { id: "ai-insights", title: t("sections.aiInsights"), description: t("sections.aiInsightsDesc") },
    { id: "macros", title: t("sections.macros"), description: t("sections.macrosDesc") },
    { id: "water", title: t("sections.water"), description: t("sections.waterDesc") },
    { id: "type-distribution", title: t("sections.typeDistribution"), description: t("sections.typeDistributionDesc") },
    { id: "quality-analysis", title: t("sections.qualityAnalysis"), description: t("sections.qualityAnalysisDesc") },
    { id: "insights", title: t("sections.insights"), description: t("sections.insightsDesc") },
  ];

  const [stats, setStats] = useState<UserStats | null>(null);
  const [analytics, setAnalytics] = useState<MealAnalytics | null>(null);
  const [todayMeals, setTodayMeals] = useState<TodayMeal[]>([]);
  const [period, setPeriod] = useState<"today" | "day" | "week" | "month">("today");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [macrosRefreshKey, setMacrosRefreshKey] = useState(0);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [quickAddLoading, setQuickAddLoading] = useState<string | null>(null);
  const [editingMeal, setEditingMeal] = useState<TodayMeal | null>(null);
  const [swappingKey, setSwappingKey] = useState<string | null>(null);
  const [detailModal, setDetailModal] = useState<{
    meal: MealPlanMeal;
    option: MealPlanOption;
    idx: number;
  } | null>(null);

  const [mealPlanDismissed, setMealPlanDismissed] = useState(false);
  const [macrosDismissed, setMacrosDismissed] = useState(false);
  const [userName, setUserName] = useState<string | null>(null);
  const [userImage, setUserImage] = useState<string | null>(null);
  const [settingsMacroGoals, setSettingsMacroGoals] = useState<{
    calories?: number | null;
    protein?: number | null;
    carbs?: number | null;
    fat?: number | null;
  } | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<unknown>(null);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  const mealPlan = useMealPlan();

  // SWR cached hooks for shared endpoints
  const { data: cachedStats } = useCachedFetch<UserStats>("/api/stats");
  const { data: cachedProfile } = useCachedFetch<{name: string; image: string | null} | null>("/api/profile");
  const { data: cachedSettings } = useCachedFetch<Record<string, any>>("/api/settings");

  useEffect(() => {
    if (cachedSettings) {
      setMealPlanDismissed(!!cachedSettings.mealPlanDismissed);
      setMacrosDismissed(!!cachedSettings.macrosDismissed);
      if (cachedSettings.macroGoals) setSettingsMacroGoals(cachedSettings.macroGoals);
    }
  }, [cachedSettings]);

  const handleDismissMealPlan = useCallback(() => {
    setMealPlanDismissed(true);
    setToastMsg(t("toast.dismissedHint"));
    setTimeout(() => setToastMsg(null), 4000);
    fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mealPlanDismissed: true }) });
  }, [t]);

  const handleDismissMacros = useCallback(() => {
    setMacrosDismissed(true);
    setToastMsg(t("toast.dismissedHint"));
    setTimeout(() => setToastMsg(null), 4000);
    fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ macrosDismissed: true }) });
  }, [t]);

  const showToast = useCallback((msg: string, duration = 3000) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), duration);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const fetches: Promise<Response>[] = [];

      // Fetch meals for target date (today or selected day)
      const mealsDateParam = period === "day" ? `?date=${selectedDate}` : "";
      fetches.push(fetch(`/api/meals${mealsDateParam}`));

      // Fetch analytics for week/month views
      if (period === "week" || period === "month") {
        fetches.push(fetch(`/api/meals/analytics?period=${period}`));
      }

      const responses = await Promise.all(fetches);

      const todayRes = responses[0];
      const analyticsRes = (period === "week" || period === "month") ? responses[1] : null;

      if (todayRes.ok) {
        const todayData = await todayRes.json();
        setTodayMeals(todayData);
      }

      if (analyticsRes && analyticsRes.ok) {
        const analyticsData = await analyticsRes.json();
        setAnalytics(analyticsData);
      }
    } catch (error) {
      console.error("Error loading meals data:", error);
    } finally {
      setLoading(false);
      setMacrosRefreshKey((k) => k + 1);
    }
  }, [period, selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sync SWR cached data to local state
  useEffect(() => { if (cachedStats) setStats(cachedStats); }, [cachedStats]);
  useEffect(() => {
    if (cachedProfile) {
      setUserName(cachedProfile.name || null);
      setUserImage(cachedProfile.image || null);
    }
  }, [cachedProfile]);

  const handleGenerate = async (payload: MealPlanOnboarding) => {
    try {
      await mealPlan.generatePlan(payload);
      setIsWizardOpen(false);
      showToast(t("toast.planGenerated"));
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : t("toast.planGenerateError");
      showToast(msg, 6000);
    }
  };

  const handleDelete = async (keepGoals?: boolean) => {
    const ok = await mealPlan.deletePlan(keepGoals);
    if (ok) {
      showToast(keepGoals ? t("toast.planDeletedKeepGoals") : t("toast.planDeletedAll"));
    }
  };

  const handleAdjust = async (text: string) => {
    try {
      await mealPlan.adjustPlan(text);
      setIsAdjustOpen(false);
      showToast(t("toast.planAdjusted"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("toast.planAdjustError");
      showToast(msg, 4000);
    }
  };

  const handleQuickAdd = async (payload: {
    mealType: string;
    optionTitle: string;
    items: string[];
    macros: {
      caloriesKcal?: number;
      proteinG?: number;
      carbsG?: number;
      fatG?: number;
    };
  }) => {
    const key = `${payload.mealType}-${payload.items.length}`;
    setQuickAddLoading(key);
    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: payload.mealType,
          quality: "healthy",
          note: `${payload.optionTitle}: ${payload.items.join(", ")}`,
          caloriesKcal: payload.macros.caloriesKcal ?? null,
          proteinG: payload.macros.proteinG ?? null,
          carbsG: payload.macros.carbsG ?? null,
          fatG: payload.macros.fatG ?? null,
          estimateSource: "meal_plan",
          items: payload.items.map((name) => ({ name })),
        }),
      });

      if (res.status === 409) {
        showToast(t("toast.mealAlreadyLogged"), 4000);
        return;
      }

      if (!res.ok) {
        throw new Error(t("toast.logError"));
      }

      const data = await res.json();
      showToast(t("toast.mealLoggedXp", { xp: data.xp }));
      loadData();
    } catch {
      showToast(t("toast.mealLogError"), 4000);
    } finally {
      setQuickAddLoading(null);
    }
  };

  const handleSwapOption = useCallback(async (mealType: string, optionIndex: number) => {
    const key = `${mealType}-${optionIndex}`;
    setSwappingKey(key);
    try {
      await mealPlan.swapOption(mealType, optionIndex);
      showToast(t("toast.optionSwapped"));
    } catch {
      showToast(t("toast.optionSwapError"), 4000);
    } finally {
      setSwappingKey(null);
    }
  }, [mealPlan, showToast, t]);

  const handleOptionClick = useCallback((meal: MealPlanMeal, option: MealPlanOption, idx: number) => {
    setDetailModal({ meal, option, idx });
  }, []);

  const handleEditMeal = useCallback((meal: TodayMeal) => {
    setEditingMeal(meal);
    setIsFormOpen(true);
  }, []);

  const handleDeleteMeal = useCallback(async (mealId: string) => {
    if (!confirm(t("confirmRemoveMeal"))) return;
    try {
      const res = await fetch(`/api/meals/${mealId}`, { method: "DELETE" });
      if (res.ok) {
        showToast(t("toast.mealRemoved"));
        loadData();
      } else {
        showToast(t("toast.mealRemoveError"), 4000);
      }
    } catch {
      showToast(t("toast.mealRemoveError"), 4000);
    }
  }, [showToast, loadData, t]);

  const remainingAdjustments = mealPlan.data.monthlyRemaining ?? 3;

  const mealTypeIcons = {
    breakfast: Coffee,
    lunch: Utensils,
    dinner: Moon,
    snack: Apple,
  };

  const mealTypeLabels = {
    breakfast: t("mealTypes.breakfastShort"),
    lunch: t("mealTypes.lunch"),
    dinner: t("mealTypes.dinner"),
    snack: t("mealTypes.snack"),
  };

  const qualityColors = {
    healthy: "green",
    ok: "yellow",
    heavy: "orange",
  };

  const qualityLabels = {
    healthy: t("quality.healthy"),
    ok: t("quality.ok"),
    heavy: t("quality.heavy"),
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

  const totalQuality = (analytics?.qualityBreakdown.healthy || 0) +
    (analytics?.qualityBreakdown.ok || 0) +
    (analytics?.qualityBreakdown.heavy || 0);

  const mealPlanWidget = (
    <MealPlanCard
      loading={mealPlan.loading}
      hasPlan={mealPlan.data.hasPlan}
      plan={mealPlan.data.plan}
      onCreatePlan={() => setIsWizardOpen(true)}
      onAdjust={() => setIsAdjustOpen(true)}
      onRegenerate={() => setIsWizardOpen(true)}
      onDelete={handleDelete}
      onQuickAdd={handleQuickAdd}
      onSwapOption={handleSwapOption}
      onOptionClick={handleOptionClick}
      monthlyUsed={mealPlan.data.monthlyUsed}
      monthlyLimit={mealPlan.data.monthlyLimit}
      monthlyRemaining={mealPlan.data.monthlyRemaining}
      swapRemaining={mealPlan.data.swapRemaining}
      dailyCalories={mealPlan.data.dailyCalories}
      dailyProteinG={mealPlan.data.dailyProteinG}
      dailyCarbsG={mealPlan.data.dailyCarbsG}
      dailyFatG={mealPlan.data.dailyFatG}
      quickAddLoading={quickAddLoading}
      swappingKey={swappingKey}
      onDismiss={!mealPlan.data.hasPlan ? handleDismissMealPlan : undefined}
    />
  );

  const macrosWidget = (
    <MacrosSummaryCard
      refreshKey={macrosRefreshKey}
      date={period === "day" ? selectedDate : undefined}
      dailyCalorieGoal={mealPlan.data.dailyCalories || settingsMacroGoals?.calories || undefined}
      dailyProteinGoal={mealPlan.data.dailyProteinG || settingsMacroGoals?.protein || undefined}
      dailyCarbsGoal={mealPlan.data.dailyCarbsG || settingsMacroGoals?.carbs || undefined}
      dailyFatGoal={mealPlan.data.dailyFatG || settingsMacroGoals?.fat || undefined}
      onDismiss={handleDismissMacros}
    />
  );

  const waterWidget = (period === "week" || period === "month")
    ? <WaterAnalyticsCard period={period} />
    : <WaterCard onRefresh={loadData} date={period === "day" ? selectedDate : undefined} />;

  const shouldShowMealPlan = !mealPlanDismissed || mealPlan.data.hasPlan;

  const sectionWidgets: Record<string, React.ReactNode> = {
    "ai-insights": (
      <AiInsightCard
        title={t("aiInsightCard.title")}
        apiEndpoint="/api/meals/ai-analysis"
        accentColor="green"
        onViewDetails={(analysis) => {
          setAiAnalysis(analysis);
          setIsAiModalOpen(true);
        }}
      />
    ),
    "today-meals": (
      <TodayMealsList
        meals={todayMeals}
        onAddMeal={() => setIsFormOpen(true)}
        onEdit={handleEditMeal}
        onDelete={handleDeleteMeal}
      />
    ),
    ...(shouldShowMealPlan ? { "meal-plan": mealPlanWidget } : {}),
    "stats-cards": (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <UtensilsCrossed className="w-5 h-5 text-primary-500" />
          </div>
          <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {analytics?.totalMeals || 0}
          </p>
          <p className="text-xs text-zinc-500">{t("stats.totalMeals")}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="w-5 h-5 text-green-500" />
          </div>
          <p className="text-2xl font-bold text-green-600 dark:text-green-400">
            {analytics?.avgMealsPerDay || 0}
          </p>
          <p className="text-xs text-zinc-500">{t("stats.avgPerDay")}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <Flame className="w-5 h-5 text-orange-500" />
          </div>
          <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">
            {analytics?.currentStreak || 0}
          </p>
          <p className="text-xs text-zinc-500">{t("stats.streakDays")}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <Award className="w-5 h-5 text-purple-500" />
          </div>
          <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">
            {analytics?.qualityBreakdown.healthy || 0}
          </p>
          <p className="text-xs text-zinc-500">{t("stats.healthyMeals")}</p>
        </Card>
      </div>
    ),
    "water": waterWidget,
    ...(!macrosDismissed ? { "macros": macrosWidget } : {}),
    "calendar": (
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <Clock className="w-5 h-5 text-primary-500" />
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            {t("sections.calendar")}
          </h2>
        </div>
        {!analytics?.chartData || analytics.chartData.length === 0 ? (
          <div className="py-12 text-center text-zinc-500">
            {t("calendar.empty")}
          </div>
        ) : (
          <div className="space-y-2">
            {analytics.chartData.map((day, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg bg-zinc-50 dark:bg-surface-card border border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {format(new Date(day.date + "T00:00:00"), "EEE, dd/MM", { locale: dfLocale })}
                  </span>
                  <span className="text-xs text-zinc-500">{t("calendar.mealsCount", { count: day.total })}</span>
                </div>
                <div className="flex gap-2">
                  {Object.entries(mealTypeIcons).map(([type, Icon]) => (
                    <div
                      key={type}
                      className={`flex-1 p-2 rounded text-center ${
                        day[type as keyof typeof mealTypeIcons]
                          ? "bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      <Icon className="w-4 h-4 mx-auto mb-1" />
                      <p className="text-xs font-medium">
                        {mealTypeLabels[type as keyof typeof mealTypeLabels]}
                      </p>
                      {day[type as keyof typeof mealTypeIcons] && (
                        <CheckCircle2 className="w-3 h-3 mx-auto mt-1" />
                      )}
                    </div>
                  ))}
                </div>
                {day.total > 0 && (
                  <div className="mt-2 flex gap-1">
                    {day.healthy > 0 && <div className="flex-1 h-1.5 bg-green-500 rounded" />}
                    {day.ok > 0 && <div className="flex-1 h-1.5 bg-yellow-500 rounded" />}
                    {day.heavy > 0 && <div className="flex-1 h-1.5 bg-orange-500 rounded" />}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    ),
    "type-distribution": (
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <UtensilsCrossed className="w-5 h-5 text-blue-500" />
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            {t("sections.typeDistribution")}
          </h2>
        </div>
        {analytics?.totalMeals === 0 ? (
          <div className="py-12 text-center text-zinc-500">{t("distribution.empty")}</div>
        ) : (
          <div className="space-y-3">
            {Object.entries(analytics?.typeBreakdown || {}).map(([type, count]) => {
              const Icon = mealTypeIcons[type as keyof typeof mealTypeIcons];
              const percentage = analytics?.totalMeals ? (count / analytics.totalMeals) * 100 : 0;
              return (
                <div key={type} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-primary-500" />
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        {mealTypeLabels[type as keyof typeof mealTypeLabels]}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{count}</span>
                      <span className="text-xs text-zinc-500 ml-2">{percentage.toFixed(0)}%</span>
                    </div>
                  </div>
                  <div className="relative h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div className="absolute inset-y-0 left-0 bg-primary-500 rounded-full" style={{ width: `${percentage}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    ),
    "quality-analysis": (
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <Award className="w-5 h-5 text-green-500" />
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">{t("sections.qualityAnalysis")}</h2>
        </div>
        {analytics?.totalMeals === 0 ? (
          <div className="py-12 text-center text-zinc-500">{t("distribution.empty")}</div>
        ) : (
          <div className="space-y-3">
            {Object.entries(analytics?.qualityBreakdown || {}).map(([quality, count]) => {
              const color = qualityColors[quality as keyof typeof qualityColors];
              const bgColorClasses: Record<string, string> = { green: "bg-green-500", yellow: "bg-yellow-500", orange: "bg-orange-500" };
              const bgColor = bgColorClasses[color] || "bg-zinc-500";
              const percentage = totalQuality > 0 ? (count / totalQuality) * 100 : 0;
              return (
                <div key={quality} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className={`w-3 h-3 rounded-full ${bgColor}`} />
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        {qualityLabels[quality as keyof typeof qualityLabels]}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{count}</span>
                      <span className="text-xs text-zinc-500 ml-2">{percentage.toFixed(0)}%</span>
                    </div>
                  </div>
                  <div className="relative h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div className={`absolute inset-y-0 left-0 ${bgColor} rounded-full`} style={{ width: `${percentage}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    ),
    "insights": (
      <Card className="p-6 border-2 border-green-200 dark:border-green-800">
        <div className="flex items-start gap-3">
          <Award className="w-5 h-5 text-green-600 dark:text-green-400 mt-0.5" />
          <div>
            <h3 className="font-semibold text-green-900 dark:text-green-100 mb-1">{t("insights.title")}</h3>
            <ul className="space-y-1 text-sm text-green-700 dark:text-green-300">
              {analytics && analytics.currentStreak > 0 && (
                <li>{t.rich("insights.streak", { days: analytics.currentStreak, strong: (chunks) => <strong>{chunks}</strong> })}</li>
              )}
              {analytics && analytics.avgMealsPerDay >= 3 && (
                <li>{t("insights.goodAmount")}</li>
              )}
              {analytics && totalQuality > 0 && (analytics.qualityBreakdown.healthy / totalQuality) * 100 >= 60 && (
                <li className="text-green-600 dark:text-green-400">{t("insights.healthyMajority")}</li>
              )}
              {analytics && analytics.typeBreakdown.breakfast === 0 && (
                <li className="text-orange-600 dark:text-orange-400">{t("insights.moreBreakfasts")}</li>
              )}
            </ul>
          </div>
        </div>
      </Card>
    ),
  };

  const filterSections = (sections: PageSection[]) => {
    let filtered = sections;
    if (!shouldShowMealPlan) filtered = filtered.filter((s) => s.id !== "meal-plan");
    if (macrosDismissed) filtered = filtered.filter((s) => s.id !== "macros");
    return filtered;
  };

  const isDayView = period === "today" || period === "day";
  const activeSections = filterSections(isDayView ? TODAY_SECTIONS : ANALYTICS_SECTIONS);
  const storageKey = isDayView ? "lumeon-meals-today-layout" : "lumeon-meals-layout";

  // Desktop column sections (filtered)
  const desktopLeft = filterSections(isDayView ? TODAY_LEFT : ANALYTICS_LEFT);
  const desktopRight = filterSections(isDayView ? TODAY_RIGHT : ANALYTICS_RIGHT);
  const desktopGridKey = isDayView ? "lumeon-meals-today-grid" : "lumeon-meals-grid";

  return (
    <>
      <Header stats={stats} userName={userName} userImage={userImage} />
      <MealForm
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingMeal(null);
        }}
        onSuccess={(message) => {
          showToast(message);
          loadData();
        }}
        onRefresh={() => loadData()}
        editMeal={editingMeal}
        defaultDate={period === "day" ? selectedDate : undefined}
      />
      <MealPlanWizardModal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        onGenerate={handleGenerate}
        generating={mealPlan.generating}
        initialData={mealPlan.data.onboarding}
      />
      <MealPlanAdjustModal
        isOpen={isAdjustOpen}
        onClose={() => setIsAdjustOpen(false)}
        onAdjust={handleAdjust}
        adjusting={mealPlan.adjusting}
        remainingAdjustments={remainingAdjustments}
      />
      <MealOptionDetailModal
        isOpen={!!detailModal}
        onClose={() => setDetailModal(null)}
        meal={detailModal?.meal ?? null}
        option={detailModal?.option ?? null}
        optionIndex={detailModal?.idx ?? 0}
        onQuickAdd={
          detailModal
            ? () => {
                const { meal, option } = detailModal;
                handleQuickAdd({
                  mealType: meal.type,
                  optionTitle: option.title,
                  items: option.items,
                  macros: {
                    caloriesKcal: option.estimatedCalories,
                    proteinG: option.estimatedProteinG,
                    carbsG: option.estimatedCarbsG,
                    fatG: option.estimatedFatG,
                  },
                });
                setDetailModal(null);
              }
            : undefined
        }
        onSwap={
          detailModal && (mealPlan.data.swapRemaining ?? 0) > 0
            ? () => {
                handleSwapOption(detailModal.meal.type, detailModal.idx);
                setDetailModal(null);
              }
            : undefined
        }
        swapping={mealPlan.swapping}
      />

      {isAiModalOpen && aiAnalysis && (
        <MealsAiAnalysisModal
          analysis={aiAnalysis as Parameters<typeof MealsAiAnalysisModal>[0]["analysis"]}
          onClose={() => setIsAiModalOpen(false)}
        />
      )}

      {toastMsg && (
        <div className="fixed top-4 left-4 right-4 sm:left-auto sm:right-4 z-50 max-w-sm sm:mx-0 mx-auto">
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg backdrop-blur-sm bg-surface-card/95 text-white border border-zinc-700 animate-in slide-in-from-top-2 fade-in duration-300">
            <p className="text-sm font-medium">{toastMsg}</p>
          </div>
        </div>
      )}

      <main className="max-w-md lg:max-w-7xl mx-auto px-5 lg:px-6 py-8 lg:py-6 mb-24 lg:mb-20">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{t("pageTitle")}</h1>
            <p className="text-sm text-zinc-500">
              {period === "day"
                ? format(new Date(selectedDate + "T12:00:00"), "EEEE, dd 'de' MMMM", { locale: dfLocale })
                : format(new Date(), "EEEE, dd 'de' MMMM", { locale: dfLocale })}
            </p>
          </div>
          <Button onClick={() => { setEditingMeal(null); setIsFormOpen(true); }} className="gap-2">
            <Plus className="w-4 h-4" />
            {t("newMeal")}
          </Button>
        </div>

        {/* Period Selector */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {[
            { value: "today" as const, label: t("period.today") },
            { value: "yesterday" as const, label: t("period.yesterday") },
            { value: "day" as const, label: t("period.day") },
            { value: "week" as const, label: t("period.week") },
            { value: "month" as const, label: t("period.month") },
          ].map((p) => {
            const isYesterday = p.value === "yesterday";
            const isActive = isYesterday
              ? period === "day" && selectedDate === new Date(Date.now() - 86400000).toISOString().split("T")[0]
              : period === p.value && !(p.value === "day" && selectedDate === new Date(Date.now() - 86400000).toISOString().split("T")[0]);
            return (
              <Button
                key={p.value}
                variant={isActive ? "primary" : "secondary"}
                size="sm"
                onClick={() => {
                  if (isYesterday) {
                    const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
                    setPeriod("day");
                    setSelectedDate(yesterday);
                  } else {
                    setPeriod(p.value as typeof period);
                  }
                }}
              >
                {p.label}
              </Button>
            );
          })}
          {period === "day" && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              max={new Date().toISOString().split("T")[0]}
              className="h-11 px-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          )}
        </div>

        {/* Desktop: multi-column with cross-column drag-and-drop */}
        <div className="hidden lg:block">
          <SortablePageGrid
            storageKey={desktopGridKey}
            defaultLeft={desktopLeft}
            defaultRight={desktopRight}
          >
            {sectionWidgets}
          </SortablePageGrid>
        </div>

        {/* Mobile: single-column sortable layout */}
        <div className="lg:hidden">
          <SortablePageSections
            storageKey={storageKey}
            sections={activeSections}
          >
            {sectionWidgets}
          </SortablePageSections>
        </div>
      </main>
    </>
  );
}
