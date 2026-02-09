"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { Header } from "@/components/layout/header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SortablePageSections } from "@/components/ui/sortable-page-sections";
import type { PageSection } from "@/components/ui/sortable-page-sections";
import { SortablePageGrid } from "@/components/ui/sortable-page-grid";
import { MealForm } from "@/components/meals/meal-form";
import { WaterCard } from "@/components/meals/water-card";
import { MealPlanCard } from "@/components/meals/meal-plan-card";
import { MealPlanWizardModal } from "@/components/meals/meal-plan-wizard-modal";
import { MealPlanAdjustModal } from "@/components/meals/meal-plan-adjust-modal";
import { MacrosSummaryCard } from "@/components/meals/macros-summary-card";
import { TodayMealsList } from "@/components/meals/today-meals-list";
import { useMealPlan } from "@/hooks/useMealPlan";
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
import { ptBR } from "date-fns/locale";
import type { UserStats } from "@/types";
import type { MealPlanOnboarding } from "@/types/meal-plan";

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

const TODAY_SECTIONS: PageSection[] = [
  { id: "today-meals", title: "Refeições de Hoje", description: "O que você comeu hoje" },
  { id: "macros", title: "Macros & Calorias", description: "Resumo de macronutrientes" },
  { id: "water", title: "Hidratação", description: "Meta de consumo de água" },
  { id: "meal-plan", title: "Plano Alimentar", description: "Planejamento alimentar inteligente" },
];

const ANALYTICS_SECTIONS: PageSection[] = [
  { id: "meal-plan", title: "Plano Alimentar", description: "Planejamento alimentar inteligente" },
  { id: "stats-cards", title: "Estatísticas", description: "Cards de resumo do período" },
  { id: "water", title: "Hidratação", description: "Meta de consumo de água" },
  { id: "macros", title: "Macros & Calorias", description: "Resumo de macronutrientes" },
  { id: "calendar", title: "Calendário de Refeições", description: "Histórico diário de refeições" },
  { id: "type-distribution", title: "Distribuição por Tipo", description: "Breakdown por tipo de refeição" },
  { id: "quality-analysis", title: "Análise de Qualidade", description: "Breakdown de qualidade" },
  { id: "insights", title: "Insights", description: "Dicas sobre alimentação" },
];

// Desktop column sections – Today view
const TODAY_LEFT: PageSection[] = [
  { id: "today-meals", title: "Refeições de Hoje", description: "O que você comeu hoje" },
  { id: "meal-plan", title: "Plano Alimentar", description: "Planejamento alimentar inteligente" },
];
const TODAY_RIGHT: PageSection[] = [
  { id: "macros", title: "Macros & Calorias", description: "Resumo de macronutrientes" },
  { id: "water", title: "Hidratação", description: "Meta de consumo de água" },
];

// Desktop column sections – Analytics view
const ANALYTICS_LEFT: PageSection[] = [
  { id: "stats-cards", title: "Estatísticas", description: "Cards de resumo do período" },
  { id: "calendar", title: "Calendário de Refeições", description: "Histórico diário de refeições" },
  { id: "meal-plan", title: "Plano Alimentar", description: "Planejamento alimentar inteligente" },
];
const ANALYTICS_RIGHT: PageSection[] = [
  { id: "macros", title: "Macros & Calorias", description: "Resumo de macronutrientes" },
  { id: "water", title: "Hidratação", description: "Meta de consumo de água" },
  { id: "type-distribution", title: "Distribuição por Tipo", description: "Breakdown por tipo de refeição" },
  { id: "quality-analysis", title: "Análise de Qualidade", description: "Breakdown de qualidade" },
  { id: "insights", title: "Insights", description: "Dicas sobre alimentação" },
];

export default function MealsPage() {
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

  const [mealPlanDismissed, setMealPlanDismissed] = useState(false);
  const [macrosDismissed, setMacrosDismissed] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then(r => r.json()).then(s => {
      setMealPlanDismissed(!!s.mealPlanDismissed);
      setMacrosDismissed(!!s.macrosDismissed);
    }).catch(() => {});
  }, []);

  const handleDismissMealPlan = useCallback(() => {
    setMealPlanDismissed(true);
    setToastMsg("Caso queira ativar novamente, acesse a aba de Configurações");
    setTimeout(() => setToastMsg(null), 4000);
    fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mealPlanDismissed: true }) });
  }, []);

  const handleDismissMacros = useCallback(() => {
    setMacrosDismissed(true);
    setToastMsg("Caso queira ativar novamente, acesse a aba de Configurações");
    setTimeout(() => setToastMsg(null), 4000);
    fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ macrosDismissed: true }) });
  }, []);

  const mealPlan = useMealPlan();

  const showToast = useCallback((msg: string, duration = 3000) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), duration);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const fetches: Promise<Response>[] = [
        fetch("/api/stats"),
      ];

      // Fetch meals for target date (today or selected day)
      const mealsDateParam = period === "day" ? `?date=${selectedDate}` : "";
      fetches.push(fetch(`/api/meals${mealsDateParam}`));

      // Fetch analytics for week/month views
      if (period === "week" || period === "month") {
        fetches.push(fetch(`/api/meals/analytics?period=${period}`));
      }

      const responses = await Promise.all(fetches);

      const statsRes = responses[0];
      const todayRes = responses[1];
      const analyticsRes = (period === "week" || period === "month") ? responses[2] : null;

      if (!statsRes.ok) {
        console.error("Error fetching stats");
        return;
      }

      const statsData = await statsRes.json();
      setStats(statsData);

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

  const handleGenerate = async (payload: MealPlanOnboarding) => {
    try {
      await mealPlan.generatePlan(payload);
      setIsWizardOpen(false);
      showToast("Plano alimentar gerado com sucesso!");
    } catch {
      showToast("Erro ao gerar plano. Tente novamente.", 4000);
    }
  };

  const handleDelete = async (keepGoals?: boolean) => {
    const ok = await mealPlan.deletePlan(keepGoals);
    if (ok) {
      showToast(keepGoals ? "Plano excluído. Metas mantidas." : "Plano e metas excluídos.");
    }
  };

  const handleAdjust = async (text: string) => {
    try {
      await mealPlan.adjustPlan(text);
      setIsAdjustOpen(false);
      showToast("Plano ajustado com sucesso!");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao ajustar plano.";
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
        showToast("Essa refeição já foi registrada hoje.", 4000);
        return;
      }

      if (!res.ok) {
        throw new Error("Erro ao registrar");
      }

      const data = await res.json();
      showToast(`Refeição registrada! +${data.xp} XP`);
      loadData();
    } catch {
      showToast("Erro ao registrar refeição.", 4000);
    } finally {
      setQuickAddLoading(null);
    }
  };

  const handleEditMeal = useCallback((meal: TodayMeal) => {
    setEditingMeal(meal);
    setIsFormOpen(true);
  }, []);

  const handleDeleteMeal = useCallback(async (mealId: string) => {
    if (!confirm("Tem certeza que deseja remover esta refeição?")) return;
    try {
      const res = await fetch(`/api/meals/${mealId}`, { method: "DELETE" });
      if (res.ok) {
        showToast("Refeição removida.");
        loadData();
      } else {
        showToast("Erro ao remover refeição.", 4000);
      }
    } catch {
      showToast("Erro ao remover refeição.", 4000);
    }
  }, [showToast, loadData]);

  const remainingAdjustments = Math.max(
    0,
    (mealPlan.data.maxAdjustments ?? 3) - (mealPlan.data.adjustmentCount ?? 0)
  );

  const mealTypeIcons = {
    breakfast: Coffee,
    lunch: Utensils,
    dinner: Moon,
    snack: Apple,
  };

  const mealTypeLabels = {
    breakfast: "Café",
    lunch: "Almoço",
    dinner: "Jantar",
    snack: "Lanche",
  };

  const qualityColors = {
    healthy: "green",
    ok: "yellow",
    heavy: "orange",
  };

  const qualityLabels = {
    healthy: "Saudável",
    ok: "Normal",
    heavy: "Pesado",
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
      monthlyUsed={mealPlan.data.monthlyUsed}
      monthlyLimit={mealPlan.data.monthlyLimit}
      monthlyRemaining={mealPlan.data.monthlyRemaining}
      dailyCalories={mealPlan.data.dailyCalories}
      dailyProteinG={mealPlan.data.dailyProteinG}
      dailyCarbsG={mealPlan.data.dailyCarbsG}
      dailyFatG={mealPlan.data.dailyFatG}
      quickAddLoading={quickAddLoading}
      onDismiss={!mealPlan.data.hasPlan ? handleDismissMealPlan : undefined}
    />
  );

  const macrosWidget = (
    <MacrosSummaryCard
      refreshKey={macrosRefreshKey}
      date={period === "day" ? selectedDate : undefined}
      dailyCalorieGoal={mealPlan.data.dailyCalories}
      dailyProteinGoal={mealPlan.data.dailyProteinG}
      dailyCarbsGoal={mealPlan.data.dailyCarbsG}
      dailyFatGoal={mealPlan.data.dailyFatG}
      onDismiss={handleDismissMacros}
    />
  );

  const waterWidget = <WaterCard onRefresh={loadData} />;

  const shouldShowMealPlan = !mealPlanDismissed || mealPlan.data.hasPlan;

  const sectionWidgets: Record<string, React.ReactNode> = {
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
          <p className="text-xs text-zinc-500">Total de Refeições</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="w-5 h-5 text-green-500" />
          </div>
          <p className="text-2xl font-bold text-green-600 dark:text-green-400">
            {analytics?.avgMealsPerDay || 0}
          </p>
          <p className="text-xs text-zinc-500">Média por Dia</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <Flame className="w-5 h-5 text-orange-500" />
          </div>
          <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">
            {analytics?.currentStreak || 0}
          </p>
          <p className="text-xs text-zinc-500">Sequência (dias)</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <Award className="w-5 h-5 text-purple-500" />
          </div>
          <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">
            {analytics?.qualityBreakdown.healthy || 0}
          </p>
          <p className="text-xs text-zinc-500">Refeições Saudáveis</p>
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
            Calendário de Refeições
          </h2>
        </div>
        {!analytics?.chartData || analytics.chartData.length === 0 ? (
          <div className="py-12 text-center text-zinc-500">
            Nenhuma refeição registrada neste período
          </div>
        ) : (
          <div className="space-y-2">
            {analytics.chartData.map((day, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {format(new Date(day.date + "T00:00:00"), "EEE, dd/MM", { locale: ptBR })}
                  </span>
                  <span className="text-xs text-zinc-500">{day.total} refeições</span>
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
            Distribuição por Tipo
          </h2>
        </div>
        {analytics?.totalMeals === 0 ? (
          <div className="py-12 text-center text-zinc-500">Nenhuma refeição registrada</div>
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
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Análise de Qualidade</h2>
        </div>
        {analytics?.totalMeals === 0 ? (
          <div className="py-12 text-center text-zinc-500">Nenhuma refeição registrada</div>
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
            <h3 className="font-semibold text-green-900 dark:text-green-100 mb-1">Insights sobre sua Alimentação</h3>
            <ul className="space-y-1 text-sm text-green-700 dark:text-green-300">
              {analytics && analytics.currentStreak > 0 && (
                <li>Você está há <strong>{analytics.currentStreak} dias</strong> registrando suas refeições!</li>
              )}
              {analytics && analytics.avgMealsPerDay >= 3 && (
                <li>Excelente! Você está registrando uma boa quantidade de refeições por dia.</li>
              )}
              {analytics && totalQuality > 0 && (analytics.qualityBreakdown.healthy / totalQuality) * 100 >= 60 && (
                <li className="text-green-600 dark:text-green-400">Mais de 60% das suas refeições são saudáveis!</li>
              )}
              {analytics && analytics.typeBreakdown.breakfast === 0 && (
                <li className="text-orange-600 dark:text-orange-400">Tente registrar mais cafés da manhã.</li>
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
  const storageKey = isDayView ? "lifequest-meals-today-layout" : "lifequest-meals-layout";

  // Desktop column sections (filtered)
  const desktopLeft = filterSections(isDayView ? TODAY_LEFT : ANALYTICS_LEFT);
  const desktopRight = filterSections(isDayView ? TODAY_RIGHT : ANALYTICS_RIGHT);
  const desktopGridKey = isDayView ? "lifequest-meals-today-grid" : "lifequest-meals-grid";

  return (
    <>
      <Header stats={stats} />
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

      {toastMsg && (
        <div className="fixed top-4 left-4 right-4 sm:left-auto sm:right-4 z-50 max-w-sm sm:mx-0 mx-auto">
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg backdrop-blur-sm bg-zinc-900/95 text-white border border-zinc-700 animate-in slide-in-from-top-2 fade-in duration-300">
            <p className="text-sm font-medium">{toastMsg}</p>
          </div>
        </div>
      )}

      <main className="max-w-md lg:max-w-7xl mx-auto px-5 lg:px-6 py-8 lg:py-6 mb-24 lg:mb-20">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-zinc-100">Alimentação</h1>
            <p className="text-sm text-zinc-500">
              {period === "day"
                ? format(new Date(selectedDate + "T12:00:00"), "EEEE, dd 'de' MMMM", { locale: ptBR })
                : format(new Date(), "EEEE, dd 'de' MMMM", { locale: ptBR })}
            </p>
          </div>
          <Button onClick={() => { setEditingMeal(null); setIsFormOpen(true); }} className="gap-2">
            <Plus className="w-4 h-4" />
            Nova Refeição
          </Button>
        </div>

        {/* Period Selector */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {[
            { value: "today" as const, label: "Hoje" },
            { value: "day" as const, label: "Dia" },
            { value: "week" as const, label: "Semana" },
            { value: "month" as const, label: "Mês" },
          ].map((p) => (
            <Button
              key={p.value}
              variant={period === p.value ? "primary" : "secondary"}
              size="sm"
              onClick={() => setPeriod(p.value)}
            >
              {p.label}
            </Button>
          ))}
          {period === "day" && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              max={new Date().toISOString().split("T")[0]}
              className="h-8 px-2 text-sm rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary-500"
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
