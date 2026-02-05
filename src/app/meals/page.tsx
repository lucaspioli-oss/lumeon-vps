"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/layout";
import { Card, Button } from "@/components/ui";
import { MealForm } from "@/components/meals";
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

export default function MealsPage() {
  const [stats, setStats] = useState<UserStats | null>(null);
  const [analytics, setAnalytics] = useState<MealAnalytics | null>(null);
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      const [statsRes, analyticsRes] = await Promise.all([
        fetch("/api/stats"),
        fetch(`/api/meals/analytics?period=${period}`),
      ]);

      const [statsData, analyticsData] = await Promise.all([
        statsRes.json(),
        analyticsRes.json(),
      ]);

      setStats(statsData);
      setAnalytics(analyticsData);
    } catch (error) {
      console.error("Error loading meals data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [period]);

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
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  const totalQuality = (analytics?.qualityBreakdown.healthy || 0) +
    (analytics?.qualityBreakdown.ok || 0) +
    (analytics?.qualityBreakdown.heavy || 0);

  return (
    <>
      <Header stats={stats} />
      <MealForm
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSuccess={() => loadData()}
        onRefresh={() => loadData()}
      />

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-6 mb-20">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">Alimentação</h1>
            <p className="text-sm text-zinc-500">
              {format(new Date(), "MMMM yyyy", { locale: ptBR })}
            </p>
          </div>
          <Button onClick={() => setIsFormOpen(true)} className="gap-2">
            <Plus className="w-4 h-4" />
            Nova Refeição
          </Button>
        </div>

        {/* Stats Cards */}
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

        {/* Period Selector */}
        <div className="flex gap-2">
          {[
            { value: "week", label: "Última Semana" },
            { value: "month", label: "Último Mês" },
          ].map((p) => (
            <Button
              key={p.value}
              variant={period === p.value ? "default" : "outline"}
              size="sm"
              onClick={() => setPeriod(p.value as typeof period)}
            >
              {p.label}
            </Button>
          ))}
        </div>

        {/* Daily Meal Calendar */}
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
                      {day.healthy > 0 && (
                        <div className="flex-1 h-1.5 bg-green-500 rounded" />
                      )}
                      {day.ok > 0 && (
                        <div className="flex-1 h-1.5 bg-yellow-500 rounded" />
                      )}
                      {day.heavy > 0 && (
                        <div className="flex-1 h-1.5 bg-orange-500 rounded" />
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Meal Type Distribution */}
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <UtensilsCrossed className="w-5 h-5 text-blue-500" />
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Distribuição por Tipo
            </h2>
          </div>

          {analytics?.totalMeals === 0 ? (
            <div className="py-12 text-center text-zinc-500">
              Nenhuma refeição registrada
            </div>
          ) : (
            <div className="space-y-3">
              {Object.entries(analytics?.typeBreakdown || {}).map(([type, count]) => {
                const Icon = mealTypeIcons[type as keyof typeof mealTypeIcons];
                const percentage = analytics?.totalMeals
                  ? (count / analytics.totalMeals) * 100
                  : 0;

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
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {count}
                        </span>
                        <span className="text-xs text-zinc-500 ml-2">
                          {percentage.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    <div className="relative h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 bg-primary-500 rounded-full"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Quality Analysis */}
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-5 h-5 text-green-500" />
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Análise de Qualidade
            </h2>
          </div>

          {analytics?.totalMeals === 0 ? (
            <div className="py-12 text-center text-zinc-500">
              Nenhuma refeição registrada
            </div>
          ) : (
            <div className="space-y-3">
              {Object.entries(analytics?.qualityBreakdown || {}).map(([quality, count]) => {
                const color = qualityColors[quality as keyof typeof qualityColors];
                const bgColorClasses: Record<string, string> = {
                  green: "bg-green-500",
                  yellow: "bg-yellow-500",
                  orange: "bg-orange-500",
                };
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
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {count}
                        </span>
                        <span className="text-xs text-zinc-500 ml-2">
                          {percentage.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    <div className="relative h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={`absolute inset-y-0 left-0 ${bgColor} rounded-full`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Insights */}
        <Card className="p-6 bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800">
          <div className="flex items-start gap-3">
            <Award className="w-5 h-5 text-green-600 dark:text-green-400 mt-0.5" />
            <div>
              <h3 className="font-semibold text-green-900 dark:text-green-100 mb-1">
                Insights sobre sua Alimentação
              </h3>
              <ul className="space-y-1 text-sm text-green-700 dark:text-green-300">
                {analytics && analytics.currentStreak > 0 && (
                  <li>
                    Você está há <strong>{analytics.currentStreak} dias</strong> registrando suas
                    refeições! 🔥
                  </li>
                )}
                {analytics && analytics.avgMealsPerDay >= 3 && (
                  <li>Excelente! Você está registrando uma boa quantidade de refeições por dia.</li>
                )}
                {analytics &&
                  totalQuality > 0 &&
                  (analytics.qualityBreakdown.healthy / totalQuality) * 100 >= 60 && (
                    <li className="text-green-600 dark:text-green-400">
                      Parabéns! Mais de 60% das suas refeições são saudáveis! 🎉
                    </li>
                  )}
                {analytics && analytics.typeBreakdown.breakfast === 0 && (
                  <li className="text-orange-600 dark:text-orange-400">
                    Tente registrar mais cafés da manhã. É a refeição mais importante do dia!
                  </li>
                )}
              </ul>
            </div>
          </div>
        </Card>
      </main>
    </>
  );
}
