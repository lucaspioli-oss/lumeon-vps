"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout";
import { HabitList } from "@/components/habits";
import { Button, Card, Progress, ToastContainer, LevelUpModal, MissionCard, CollapsibleSection } from "@/components/ui";
import { TransactionForm, FinanceQuickCard } from "@/components/finance";
import { MealForm, MealQuickCard } from "@/components/meals";
import { TaskForm, TaskQuickCard } from "@/components/tasks";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { getTodayString, formatDate } from "@/lib/utils";
import { REWARDS } from "@/lib/constants";
import { Plus, DollarSign, UtensilsCrossed, CheckSquare, Target } from "lucide-react";
import Link from "next/link";
import type { HabitWithProgress, UserStats, Day, Toast } from "@/types";
import { useRewardSound } from "@/lib/hooks/use-reward-sound";

export default function TodayPage() {
  const { playRewardSound } = useRewardSound();
  const [habits, setHabits] = useState<HabitWithProgress[]>([]);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [day, setDay] = useState<Day | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [isLevelUpOpen, setIsLevelUpOpen] = useState(false);
  const [newLevel, setNewLevel] = useState(0);
  const [newTitle, setNewTitle] = useState("");

  const [isTransactionFormOpen, setIsTransactionFormOpen] = useState(false);
  const [financeRefreshKey, setFinanceRefreshKey] = useState(0);

  const [isMealFormOpen, setIsMealFormOpen] = useState(false);
  const [mealRefreshKey, setMealRefreshKey] = useState(0);

  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [taskRefreshKey, setTaskRefreshKey] = useState(0);

  const today = getTodayString();
  const todayDisplay = format(new Date(), "EEEE, MMM d", { locale: ptBR });

  const addToast = useCallback((message: string, xp?: number, coins?: number) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type: "success", xp, coins }]);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadData = useCallback(async () => {
    try {
      // Endpoint agregado: reduz de ~15 requests para 1!
      const res = await fetch(`/api/dashboard?date=${today}`);
      const data = await res.json();

      setHabits(data.habits);
      setStats(data.stats);
      setDay(data.day);
    } catch (error) {
      console.error("Error loading data:", error);
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCheckIn = async () => {
    // Optimistic update
    setDay((prev) => (prev ? { ...prev, status: "active" } : {
      id: `temp-${Date.now()}`,
      date: today,
      status: "active",
      checkInAt: new Date(),
      checkOutAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    }));

    try {
      await fetch("/api/day/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: today }),
      });
      playRewardSound();
      addToast("Dia iniciado! Vamos arrasar!");
    } catch (error) {
      console.error("Error checking in:", error);
      loadData(); // Rollback
    }
  };

  const handleCheckOut = async () => {
    // Optimistic update
    setDay((prev) => (prev ? { ...prev, status: "completed" } : null));

    try {
      const res = await fetch("/api/day/check-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: today }),
      });
      const data = await res.json();

      if (data.leveledUp) {
        setNewLevel(data.newLevel);
        setNewTitle(data.newTitle);
        setIsLevelUpOpen(true);
      }

      playRewardSound();
      if (data.allCompleted) {
        addToast("Dia perfeito! Bônus ganho!", REWARDS.ALL_HABITS_BONUS.xp, REWARDS.ALL_HABITS_BONUS.coins);
      } else {
        addToast(`Dia completo! Sequência: ${data.streak}`);
      }

      // Recarrega apenas stats
      const statsRes = await fetch("/api/stats");
      const statsData = await statsRes.json();
      setStats(statsData);
    } catch (error) {
      console.error("Error checking out:", error);
      loadData(); // Rollback
    }
  };

  const handleUndoCheckout = async () => {
    // Optimistic update
    setDay((prev) => (prev ? { ...prev, status: "active", checkOutAt: null } : null));

    try {
      await fetch("/api/day/undo-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: today }),
      });
      addToast("Dia reaberto! Continue suas atividades!");
      loadData();
    } catch (error) {
      console.error("Error undoing checkout:", error);
      loadData(); // Rollback
    }
  };

  const handleToggleHabit = async (habitId: string) => {
    // Optimistic update - resposta instantânea
    setHabits((prev) =>
      prev.map((h) =>
        h.id === habitId ? { ...h, completedToday: !h.completedToday } : h
      )
    );

    try {
      const res = await fetch("/api/completions/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId, date: today }),
      });
      const data = await res.json();

      if (data.completed) {
        playRewardSound();
        addToast("Hábito completado!", REWARDS.HABIT_COMPLETE.xp, REWARDS.HABIT_COMPLETE.coins);

        if (data.leveledUp) {
          setNewLevel(data.newLevel);
          setNewTitle(data.newTitle);
          setIsLevelUpOpen(true);
        }
      }

      // Recarrega apenas stats (XP, coins, level) - não o resto
      const statsRes = await fetch("/api/stats");
      const statsData = await statsRes.json();
      setStats(statsData);
    } catch (error) {
      console.error("Error toggling habit:", error);
      // Rollback em caso de erro
      loadData();
    }
  };

  const handleCloseLevelUp = () => {
    setIsLevelUpOpen(false);
    // Não precisa recarregar - stats já foram atualizados
  };

  const handleTransactionSuccess = async (message: string, xp?: number, coins?: number) => {
    if (xp || coins) {
      playRewardSound();
    }
    addToast(message, xp, coins);
    setFinanceRefreshKey(prev => prev + 1);
    // Atualiza apenas stats em vez de tudo
    if (xp || coins) {
      const statsRes = await fetch("/api/stats");
      const statsData = await statsRes.json();
      setStats(statsData);
    }
  };

  const handleMealSuccess = async (message: string, xp?: number, coins?: number) => {
    if (xp || coins) {
      playRewardSound();
    }
    addToast(message, xp, coins);
    setMealRefreshKey(prev => prev + 1);
    // Atualiza apenas stats em vez de tudo
    if (xp || coins) {
      const statsRes = await fetch("/api/stats");
      const statsData = await statsRes.json();
      setStats(statsData);
    }
  };

  const handleTaskSuccess = () => {
    setTaskRefreshKey(prev => prev + 1);
  };

  const completedCount = habits.filter((h) => h.completedToday).length;
  const totalCount = habits.length;
  const progressPercentage = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  const isDayActive = day?.status === "active";
  const isDayCompleted = day?.status === "completed";

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <>
      <Header stats={stats} />
      <ToastContainer toasts={toasts} onClose={removeToast} />
      <LevelUpModal 
        isOpen={isLevelUpOpen} 
        level={newLevel} 
        title={newTitle} 
        onClose={handleCloseLevelUp} 
      />
      <TransactionForm
        isOpen={isTransactionFormOpen}
        onClose={() => setIsTransactionFormOpen(false)}
        onSuccess={handleTransactionSuccess}
        onRefresh={() => setFinanceRefreshKey(prev => prev + 1)}
      />
      <MealForm
        isOpen={isMealFormOpen}
        onClose={() => setIsMealFormOpen(false)}
        onSuccess={handleMealSuccess}
        onRefresh={() => setMealRefreshKey(prev => prev + 1)}
      />
      <TaskForm
        isOpen={isTaskFormOpen}
        onClose={() => setIsTaskFormOpen(false)}
        onSuccess={handleTaskSuccess}
        defaultDate={today}
      />

      <main className="max-w-md mx-auto px-4 py-6 space-y-6 mb-20">
        {/* Mission Card - Hero Section */}
        <MissionCard
          status={day?.status || "pending"}
          completedHabits={completedCount}
          totalHabits={totalCount}
          globalStreak={stats?.globalStreak || 0}
          onCheckIn={handleCheckIn}
          onCheckOut={handleCheckOut}
          onUndoCheckout={handleUndoCheckout}
          todayDisplay={todayDisplay}
        />

        {/* Quick Actions - Visual Buttons */}
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Ações Rápidas
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <Button
              onClick={() => setIsTaskFormOpen(true)}
              variant="secondary"
              className="h-auto py-4 flex flex-col items-center gap-2 hover:bg-primary-50 dark:hover:bg-primary-900/20 hover:border-primary-500 transition-all"
            >
              <CheckSquare className="w-6 h-6 text-primary-600" />
              <span className="text-sm font-medium">Nova Tarefa</span>
            </Button>

            <Button
              onClick={() => setIsTransactionFormOpen(true)}
              variant="secondary"
              className="h-auto py-4 flex flex-col items-center gap-2 hover:bg-green-50 dark:hover:bg-green-900/20 hover:border-green-500 transition-all"
            >
              <DollarSign className="w-6 h-6 text-green-600" />
              <span className="text-sm font-medium">Registrar Gasto</span>
            </Button>

            <Button
              onClick={() => setIsMealFormOpen(true)}
              variant="secondary"
              className="h-auto py-4 flex flex-col items-center gap-2 hover:bg-orange-50 dark:hover:bg-orange-900/20 hover:border-orange-500 transition-all"
            >
              <UtensilsCrossed className="w-6 h-6 text-orange-600" />
              <span className="text-sm font-medium">Registrar Refeição</span>
            </Button>

            <Button
              onClick={() => setIsTaskFormOpen(true)}
              variant="secondary"
              className="h-auto py-4 flex flex-col items-center gap-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:border-blue-500 transition-all"
            >
              <Plus className="w-6 h-6 text-blue-600" />
              <span className="text-sm font-medium">Ver Mais</span>
            </Button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-2">
          <TaskQuickCard
            onAddTask={() => setIsTaskFormOpen(true)}
            refreshKey={taskRefreshKey}
          />
          <FinanceQuickCard
            onAddTransaction={() => setIsTransactionFormOpen(true)}
            refreshKey={financeRefreshKey}
          />
          <MealQuickCard
            onAddMeal={() => setIsMealFormOpen(true)}
            refreshKey={mealRefreshKey}
          />
        </div>

        {/* Habits Section - Collapsible */}
        <CollapsibleSection
          title="Hábitos de Hoje"
          badge={`${completedCount}/${totalCount}`}
          defaultOpen={true}
        >
          <div className="space-y-3">
            {totalCount === 0 ? (
              <Card className="p-8 text-center">
                <Target className="w-12 h-12 text-zinc-300 dark:text-zinc-700 mx-auto mb-3" />
                <p className="text-zinc-500 mb-4">Nenhum hábito criado ainda</p>
                <Link href="/habits">
                  <Button variant="secondary" size="sm" className="gap-2">
                    <Plus className="w-4 h-4" />
                    Criar Primeiro Hábito
                  </Button>
                </Link>
              </Card>
            ) : (
              <>
                <HabitList
                  habits={habits}
                  onToggle={handleToggleHabit}
                  disabled={!isDayActive}
                />
                <Link href="/habits">
                  <Button variant="ghost" size="sm" className="w-full gap-1">
                    <Plus className="w-4 h-4" />
                    Gerenciar Hábitos
                  </Button>
                </Link>
              </>
            )}
          </div>
        </CollapsibleSection>
      </main>
    </>
  );
}
