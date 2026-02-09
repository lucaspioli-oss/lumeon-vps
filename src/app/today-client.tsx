"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Header } from "@/components/layout/header";
import { HabitList } from "@/components/habits/habit-list";
import { WeeklyPulseBanner } from "@/components/habits/weekly-pulse-banner";
import { HabitManagementModal } from "@/components/habits/habit-management-modal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ToastContainer } from "@/components/ui/toast";
import { LevelUpModal } from "@/components/ui/level-up-modal";
import { MissionCard } from "@/components/ui/mission-card";
import { CollapsibleSection } from "@/components/ui/collapsible-section";
import { TransactionForm } from "@/components/finance/transaction-form";
import { FinanceQuickCard } from "@/components/finance/finance-quick-card";
import { CategoryTransactionsModal } from "@/components/finance/category-transactions-modal";
import { MealForm } from "@/components/meals/meal-form";
import { MealQuickCard } from "@/components/meals/meal-quick-card";
import { MacrosQuickCard } from "@/components/dashboard/macros-quick-card";
import { WaterCard } from "@/components/meals/water-card";
import { WaterQuickModal } from "@/components/meals/water-quick-modal";
import { MedicineChecklistCard } from "@/components/meals/medicine-checklist-card";
import { TaskForm } from "@/components/tasks/task-form";
import { TaskQuickCard } from "@/components/tasks/task-quick-card";
import { TaskCard } from "@/components/tasks/task-card-habit-style";
import { ReminderCard } from "@/components/reminders/reminder-card";
import { ReminderForm } from "@/components/reminders/reminder-form";
import { StatsInsightCard } from "@/components/dashboard/stats-insight-card";
import { HabitsInsightCard } from "@/components/dashboard/habits-insight-card";
import { DashboardGrid } from "@/components/dashboard/dashboard-grid";
import type { WidgetId } from "@/components/dashboard/widget-types";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useServerDate } from "@/hooks/use-server-date";
import { useTab } from "@/contexts/tab-context";
import { REWARDS } from "@/lib/constants";
import { Plus, DollarSign, UtensilsCrossed, CheckSquare, Target, Bell } from "lucide-react";
import type { HabitWithProgress, UserStats, Day, Toast } from "@/types";
import { useRewardSound } from "@/lib/hooks/use-reward-sound";

interface Task {
  id: string;
  title: string;
  date: string;
  type: string;
  priority: string;
  time?: string | null;
  completed: boolean;
}

export default function TodayPage() {
  const { playRewardSound } = useRewardSound();
  const { activeTab, setActiveTab } = useTab();
  const [habits, setHabits] = useState<HabitWithProgress[]>([]);
  const [tasksToday, setTasksToday] = useState<Task[]>([]);
  const [tasksYesterday, setTasksYesterday] = useState<Task[]>([]);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [day, setDay] = useState<Day | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [isLevelUpOpen, setIsLevelUpOpen] = useState(false);
  const [newLevel, setNewLevel] = useState(0);
  const [newTitle, setNewTitle] = useState("");

  const [isTransactionFormOpen, setIsTransactionFormOpen] = useState(false);
  const [financeRefreshKey, setFinanceRefreshKey] = useState(0);
  const [financeDrillDown, setFinanceDrillDown] = useState<{ name: string; emoji: string; color: string } | null>(null);

  const [isMealFormOpen, setIsMealFormOpen] = useState(false);
  const [mealRefreshKey, setMealRefreshKey] = useState(0);

  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [taskRefreshKey, setTaskRefreshKey] = useState(0);

  const [habitRefreshKey, setHabitRefreshKey] = useState(0);

  const [isHabitManagementOpen, setIsHabitManagementOpen] = useState(false);

  const [waterRefreshKey, setWaterRefreshKey] = useState(0);
  const [isWaterModalOpen, setIsWaterModalOpen] = useState(false);

  const [isReminderFormOpen, setIsReminderFormOpen] = useState(false);
  const [reminderRefreshKey, setReminderRefreshKey] = useState(0);
  const [macrosRefreshKey, setMacrosRefreshKey] = useState(0);
  const [transactionPrefillAmount, setTransactionPrefillAmount] = useState<number | undefined>();
  const [transactionPrefillNote, setTransactionPrefillNote] = useState<string | undefined>();

  // SEGURANÇA: Usa data do servidor, não do dispositivo
  const { serverDate: today, loading: dateLoading } = useServerDate();
  const todayDisplay = today
    ? format(parseISO(today), "EEEE, MMM d", { locale: ptBR })
    : "";

  const addToast = useCallback((message: string, xp?: number, coins?: number) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type: "success", xp, coins }]);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadData = useCallback(async () => {
    try {
      // Endpoint agregado: reduz de ~15 requests para 1
      // Server usa sua própria data (proteção anti-manipulação)
      const res = await fetch("/api/dashboard");
      const data = await res.json();

      setHabits(data.habits);
      setTasksToday(data.tasksToday || []);
      setTasksYesterday(data.tasksYesterday || []);
      setStats(data.stats);
      setDay(data.day);

      // Aviso de check-out perdido (passou da meia-noite sem fazer check-out)
      if (data.missedCheckoutWarning) {
        addToast(data.missedCheckoutWarning);
      }
    } catch (error) {
      console.error("Error loading data:", error);
    } finally {
      setLoading(false);
    }
  }, [today, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sincroniza quando hábitos são toggleados em outras abas (ex: visão mensal)
  useEffect(() => {
    const handleHabitToggled = () => loadData();
    window.addEventListener("habit-toggled", handleHabitToggled);
    return () => window.removeEventListener("habit-toggled", handleHabitToggled);
  }, [loadData]);

  // Refresca widgets quando volta pra aba home (dados podem ter mudado em outra aba)
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (activeTab === "home") {
      setMealRefreshKey(prev => prev + 1);
      setMacrosRefreshKey(prev => prev + 1);
      setFinanceRefreshKey(prev => prev + 1);
      setTaskRefreshKey(prev => prev + 1);
      setWaterRefreshKey(prev => prev + 1);
      setReminderRefreshKey(prev => prev + 1);
      loadData();
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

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
      const res = await fetch("/api/day/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      playRewardSound();
      addToast(data.timeMessage || "Dia iniciado! Vamos arrasar!");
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
        body: JSON.stringify({}),
      });
      const data = await res.json();

      if (data.leveledUp) {
        setNewLevel(data.newLevel);
        setNewTitle(data.newTitle);
        setIsLevelUpOpen(true);
      }

      playRewardSound();
      if (data.allCompleted) {
        addToast(data.timeMessage || "Dia perfeito! Bônus ganho!", REWARDS.ALL_HABITS_BONUS.xp, REWARDS.ALL_HABITS_BONUS.coins);
      } else {
        addToast(data.timeMessage || `Dia completo! Sequência: ${data.streak}`);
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
        body: JSON.stringify({}),
      });
      addToast("Dia reaberto! Continue suas atividades!");
      loadData();
    } catch (error) {
      console.error("Error undoing checkout:", error);
      loadData(); // Rollback
    }
  };

  const handleCancelCheckIn = async () => {
    // Optimistic update
    setDay((prev) => (prev ? { ...prev, status: "pending", checkInAt: null } : null));

    try {
      const res = await fetch("/api/day/undo-checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        const data = await res.json();
        addToast(data.error || "Erro ao cancelar check-in");
        loadData(); // Rollback
        return;
      }

      addToast("Check-in cancelado!");
    } catch (error) {
      console.error("Error canceling check-in:", error);
      loadData(); // Rollback
    }
  };

  const handleToggleHabit = async (habitId: string, action: "increment" | "undo") => {
    const habit = habits.find((h) => h.id === habitId);
    if (!habit) return;

    const freq = habit.dailyFrequency ?? 1;

    // Optimistic update - uses explicit action + updates monthly progress
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const f = h.dailyFrequency ?? 1;
        const cc = h.completionCountToday ?? 0;

        if (action === "undo") {
          const newCount = Math.max(0, cc - 1);
          const oldContribution = Math.min(cc / f, 1);
          const newContribution = Math.min(newCount / f, 1);
          const delta = newContribution - oldContribution;
          return {
            ...h,
            completionCountToday: newCount,
            completedToday: newCount >= f,
            completedThisMonth: Math.max(0, h.completedThisMonth + delta),
          };
        } else {
          const newCount = cc + 1;
          const oldContribution = Math.min(cc / f, 1);
          const newContribution = Math.min(newCount / f, 1);
          const delta = newContribution - oldContribution;
          return {
            ...h,
            completionCountToday: newCount,
            completedToday: newCount >= f,
            completedThisMonth: h.completedThisMonth + delta,
          };
        }
      })
    );

    try {
      const res = await fetch("/api/completions/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId, action }),
      });
      const data = await res.json();

      if (data.completed) {
        playRewardSound();
        if (freq > 1 && data.count < freq) {
          addToast(`${data.count}/${freq} completado!`, REWARDS.HABIT_COMPLETE.xp, REWARDS.HABIT_COMPLETE.coins);
        } else {
          addToast("Hábito completado!", REWARDS.HABIT_COMPLETE.xp, REWARDS.HABIT_COMPLETE.coins);
        }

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
    setMacrosRefreshKey(prev => prev + 1);
    // Atualiza apenas stats em vez de tudo
    if (xp || coins) {
      const statsRes = await fetch("/api/stats");
      const statsData = await statsRes.json();
      setStats(statsData);
    }
  };

  const handleTaskSuccess = () => {
    setTaskRefreshKey(prev => prev + 1);
    loadData(); // Recarrega para pegar novas tarefas
  };

  const handleHabitSuccess = () => {
    setHabitRefreshKey(prev => prev + 1);
    addToast("Hábito criado com sucesso! 🎯");
    loadData(); // Recarrega para pegar novos hábitos
  };

  const handleReminderSuccess = () => {
    setReminderRefreshKey(prev => prev + 1);
    addToast("Lembrete criado!");
  };

  const handleReminderXpGain = async (xp: number, coins: number, leveledUp: boolean, newLvl: number, newTtl: string) => {
    playRewardSound();
    addToast("Lembrete resolvido!", xp, coins);
    if (leveledUp) {
      setNewLevel(newLvl);
      setNewTitle(newTtl);
      setIsLevelUpOpen(true);
    }
    const statsRes = await fetch("/api/stats");
    const statsData = await statsRes.json();
    setStats(statsData);
  };

  const handleReminderResolveWithAmount = (amount: number, title: string) => {
    setTransactionPrefillAmount(amount);
    setTransactionPrefillNote(title);
    setIsTransactionFormOpen(true);
  };

  const handleToggleTask = async (taskId: string) => {
    const task = tasksToday.find(t => t.id === taskId);
    if (!task) return;

    // Optimistic update
    setTasksToday(prev => prev.map(t =>
      t.id === taskId ? { ...t, completed: !t.completed } : t
    ));

    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...task,
          completed: !task.completed
        }),
      });
      const data = await res.json();

      if (data.xp || data.coins) {
        playRewardSound();
        addToast(task.completed ? "Tarefa desmarcada" : "Tarefa concluída! 🎯", data.xp, data.coins);
        const statsRes = await fetch("/api/stats");
        const statsData = await statsRes.json();
        setStats(statsData);
      }
    } catch (error) {
      console.error("Error toggling task:", error);
      loadData(); // Rollback
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    // Optimistic update
    setTasksToday(prev => prev.filter(t => t.id !== taskId));

    try {
      await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      addToast("Tarefa excluída");
    } catch (error) {
      console.error("Error deleting task:", error);
      loadData(); // Rollback
    }
  };

  const handleAddYesterdayTask = async (task: Task) => {
    try {
      // Cria nova tarefa com a data de hoje
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: task.title,
          type: task.type,
          priority: task.priority,
          time: task.time,
        }),
      });

      if (res.ok) {
        // Deleta a tarefa antiga de ontem do banco
        await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
        addToast("Tarefa adicionada ao dia de hoje! ✅");
        setTasksYesterday(prev => prev.filter(t => t.id !== task.id));
        loadData();
      }
    } catch (error) {
      console.error("Error adding yesterday task:", error);
    }
  };

  const handleDismissYesterdayTask = async (taskId: string) => {
    // Optimistic update
    setTasksYesterday(prev => prev.filter(t => t.id !== taskId));

    try {
      // Deleta a tarefa antiga já que o usuário não quer adicioná-la hoje
      await fetch(`/api/tasks/${taskId}`, {
        method: "DELETE",
      });
    } catch (error) {
      console.error("Error dismissing task:", error);
      loadData(); // Rollback em caso de erro
    }
  };

  const generalHabits = habits.filter((h) => h.category !== "medicine");
  const medicineHabits = habits.filter((h) => h.category === "medicine");

  const completedHabitsCount = habits.filter((h) => h.completedToday).length;
  const completedTasksCount = tasksToday.filter((t) => t.completed).length;
  const completedCount = completedHabitsCount + completedTasksCount;
  const totalCount = habits.length + tasksToday.length;
  const progressPercentage = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  const isDayActive = day?.status === "active";
  const isDayCompleted = day?.status === "completed";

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
        onClose={() => {
          setIsTransactionFormOpen(false);
          setTransactionPrefillAmount(undefined);
          setTransactionPrefillNote(undefined);
        }}
        onSuccess={handleTransactionSuccess}
        onRefresh={() => setFinanceRefreshKey(prev => prev + 1)}
        prefillAmount={transactionPrefillAmount}
        prefillNote={transactionPrefillNote}
      />
      {financeDrillDown && (
        <CategoryTransactionsModal
          isOpen
          onClose={() => setFinanceDrillDown(null)}
          onRefresh={() => setFinanceRefreshKey((k) => k + 1)}
          categoryName={financeDrillDown.name}
          categoryEmoji={financeDrillDown.emoji}
          categoryColor={financeDrillDown.color}
          month={(() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`; })()}
          period="week"
        />
      )}
      <ReminderForm
        isOpen={isReminderFormOpen}
        onClose={() => setIsReminderFormOpen(false)}
        onSuccess={handleReminderSuccess}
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
      <HabitManagementModal
        isOpen={isHabitManagementOpen}
        onClose={() => setIsHabitManagementOpen(false)}
        onSuccess={handleHabitSuccess}
      />
      <WaterQuickModal
        isOpen={isWaterModalOpen}
        onClose={() => setIsWaterModalOpen(false)}
        onSuccess={() => {
          setWaterRefreshKey(prev => prev + 1);
          loadData();
        }}
      />

      <main className="max-w-md lg:max-w-7xl mx-auto px-5 lg:px-4 py-8 lg:py-6 mb-24 lg:mb-20">
        {/* Desktop Grid Layout with Drag & Drop */}
        <div className="hidden lg:block">
          <DashboardGrid
            widgets={{
              "stats-insight": (
                <StatsInsightCard
                  totalXp={stats?.totalXp || 0}
                  totalCoins={stats?.totalCoins || 0}
                  level={stats?.level || 1}
                  title={stats?.title || "Iniciante"}
                />
              ),
              "habits-insight": (
                <HabitsInsightCard
                  completed={completedCount}
                  total={totalCount}
                  streak={stats?.globalStreak || 0}
                  bestStreak={stats?.globalStreak || 0}
                />
              ),
              "mission": (
                <div className="space-y-6">
                  <MissionCard
                    status={day?.status || "pending"}
                    completedHabits={completedCount}
                    totalHabits={totalCount}
                    globalStreak={stats?.globalStreak || 0}
                    onCheckIn={handleCheckIn}
                    onCheckOut={handleCheckOut}
                    onUndoCheckout={handleUndoCheckout}
                    onCancelCheckIn={handleCancelCheckIn}
                    todayDisplay={todayDisplay}
                  />

                  {/* Tasks from Yesterday - Warning */}
                  {tasksYesterday.length > 0 && (
                    <Card className="p-4 border-2 border-orange-500">
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
                          <CheckSquare className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-orange-900 dark:text-orange-100 mb-1">
                            Tarefas Pendentes
                          </h3>
                          <p className="text-sm text-orange-700 dark:text-orange-300 mb-3">
                            Você tem {tasksYesterday.length} tarefa{tasksYesterday.length > 1 ? 's' : ''} não concluída{tasksYesterday.length > 1 ? 's' : ''} de dias anteriores. Deseja adicioná-la{tasksYesterday.length > 1 ? 's' : ''} ao dia de hoje?
                          </p>
                          <div className="space-y-2">
                            {tasksYesterday.map(task => (
                              <div key={task.id} className="flex items-center gap-2 p-2 rounded bg-zinc-100 dark:bg-zinc-800">
                                <div className="flex-1 min-w-0">
                                  <span className="text-sm text-zinc-900 dark:text-zinc-100 truncate block">{task.title}</span>
                                  <span className="text-[10px] text-zinc-500">{task.date.split('-').reverse().slice(0, 2).join('/')}</span>
                                </div>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleAddYesterdayTask(task)}
                                  className="flex-shrink-0 text-xs"
                                >
                                  Adicionar Hoje
                                </Button>
                                <button
                                  onClick={() => handleDismissYesterdayTask(task.id)}
                                  className="flex-shrink-0 p-1 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </Card>
                  )}
                </div>
              ),
              "habits-list": (
                <CollapsibleSection
                  title="Hábitos e Tarefas de Hoje"
                  badge={`${completedCount}/${totalCount}`}
                  defaultOpen={true}
                >
                  <div className="space-y-3">
                    {totalCount === 0 ? (
                      <Card className="p-8 text-center">
                        <Target className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
                        <p className="text-zinc-500 mb-4">Nenhum hábito ou tarefa criado ainda</p>
                        <div className="flex gap-2 justify-center">
                          <Button variant="secondary" size="sm" className="gap-2" onClick={() => setIsHabitManagementOpen(true)}>
                            <Plus className="w-4 h-4" />
                            Criar Hábito
                          </Button>
                          <Button variant="secondary" size="sm" className="gap-2" onClick={() => setIsTaskFormOpen(true)}>
                            <Plus className="w-4 h-4" />
                            Criar Tarefa
                          </Button>
                        </div>
                      </Card>
                    ) : (
                      <>
                        <WeeklyPulseBanner habits={habits} serverDate={today} />
                        {generalHabits.length > 0 && (
                          <HabitList
                            habits={generalHabits}
                            onToggle={handleToggleHabit}
                            disabled={day?.status !== "active"}
                            serverDate={today}
                          />
                        )}
                        {tasksToday.length > 0 && (
                          <div className="space-y-3 mt-3">
                            {tasksToday.map(task => (
                              <TaskCard
                                key={task.id}
                                task={task}
                                onToggle={handleToggleTask}
                                onDelete={handleDeleteTask}
                                disabled={day?.status !== "active"}
                              />
                            ))}
                          </div>
                        )}

                        {/* Medicine Checklist - Desktop */}
                        {medicineHabits.length > 0 && (
                          <div className="mt-3">
                            <MedicineChecklistCard
                              medicines={medicineHabits}
                              onToggle={handleToggleHabit}
                              disabled={day?.status !== "active"}
                            />
                          </div>
                        )}

                        {/* Action Buttons - Desktop */}
                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="w-full gap-2"
                            onClick={() => setIsHabitManagementOpen(true)}
                          >
                            <Target className="w-4 h-4" />
                            Gerenciar Hábitos
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="w-full gap-2"
                            onClick={() => setIsTaskFormOpen(true)}
                          >
                            <CheckSquare className="w-4 h-4" />
                            Tarefas e Eventos
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </CollapsibleSection>
              ),
              "finance-dashboard": (
                <FinanceQuickCard
                  onAddTransaction={() => setIsTransactionFormOpen(true)}
                  refreshKey={financeRefreshKey}
                  onCategoryClick={(name, emoji, color) => setFinanceDrillDown({ name, emoji, color })}
                  onNavigate={() => setActiveTab("finance")}
                />
              ),
              "quick-actions": (
                <Card className="p-4">
                  <h3 className="font-semibold text-zinc-100 mb-3 text-sm">Ações Rápidas</h3>
                  <div className="space-y-2">
                    <button
                      onClick={() => setIsTaskFormOpen(true)}
                      className="w-full p-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors flex items-center gap-3"
                    >
                      <CheckSquare className="w-4 h-4 text-primary-400" />
                      <span className="text-sm text-zinc-100">Tarefas e Eventos</span>
                    </button>
                    <button
                      onClick={() => setIsTransactionFormOpen(true)}
                      className="w-full p-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors flex items-center gap-3"
                    >
                      <DollarSign className="w-4 h-4 text-green-400" />
                      <span className="text-sm text-zinc-100">Adicionar Transação</span>
                    </button>
                    <button
                      onClick={() => setIsMealFormOpen(true)}
                      className="w-full p-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors flex items-center gap-3"
                    >
                      <UtensilsCrossed className="w-4 h-4 text-orange-400" />
                      <span className="text-sm text-zinc-100">Registrar Refeição</span>
                    </button>
                    <button
                      onClick={() => setIsWaterModalOpen(true)}
                      className="w-full p-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors flex items-center gap-3"
                    >
                      <span className="text-lg">💧</span>
                      <span className="text-sm text-zinc-100">Registrar Água</span>
                    </button>
                    <button
                      onClick={() => setIsReminderFormOpen(true)}
                      className="w-full p-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors flex items-center gap-3"
                    >
                      <Bell className="w-4 h-4 text-amber-400" />
                      <span className="text-sm text-zinc-100">Novo Lembrete</span>
                    </button>
                    <button
                      onClick={() => setIsHabitManagementOpen(true)}
                      className="w-full p-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 transition-colors flex items-center gap-3"
                    >
                      <Target className="w-4 h-4 text-purple-400" />
                      <span className="text-sm text-zinc-100">Gerenciar Hábitos</span>
                    </button>
                  </div>
                </Card>
              ),
              "tasks-quick": (
                <TaskQuickCard
                  onAddTask={() => setIsTaskFormOpen(true)}
                  refreshKey={taskRefreshKey}
                />
              ),
              "meals-quick": (
                <MealQuickCard
                  onAddMeal={() => setIsMealFormOpen(true)}
                  refreshKey={mealRefreshKey}
                  onNavigate={() => setActiveTab("meals")}
                />
              ),
              "macros": (
                <MacrosQuickCard
                  refreshKey={macrosRefreshKey}
                  onOpenMealPlan={() => setActiveTab("meals")}
                />
              ),
              "water": (
                <WaterCard
                  onRefresh={() => {
                    loadData();
                    setWaterRefreshKey(prev => prev + 1);
                  }}
                  refreshKey={waterRefreshKey}
                  onNavigate={() => setActiveTab("meals")}
                />
              ),
              "reminders": (
                <ReminderCard
                  onAdd={() => setIsReminderFormOpen(true)}
                  onResolveWithAmount={handleReminderResolveWithAmount}
                  onXpGain={handleReminderXpGain}
                  refreshKey={reminderRefreshKey}
                />
              ),
            }}
          />
        </div>

        {/* Mobile Layout - Mobile-First Design */}
        <div className="lg:hidden space-y-6">
        {/* Mission Card - Hero Section */}
        <MissionCard
          status={day?.status || "pending"}
          completedHabits={completedCount}
          totalHabits={totalCount}
          globalStreak={stats?.globalStreak || 0}
          onCheckIn={handleCheckIn}
          onCheckOut={handleCheckOut}
          onUndoCheckout={handleUndoCheckout}
          onCancelCheckIn={handleCancelCheckIn}
          todayDisplay={todayDisplay}
        />

        {/* Tasks from Yesterday - Warning */}
        {tasksYesterday.length > 0 && (
          <Card className="p-5 border-2 border-orange-500 dark:border-orange-600">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
                <CheckSquare className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-orange-900 dark:text-orange-100 mb-2">
                  Tarefas Pendentes
                </h3>
                <p className="text-sm text-orange-700 dark:text-orange-300 mb-4 leading-relaxed">
                  Você tem {tasksYesterday.length} tarefa{tasksYesterday.length > 1 ? 's' : ''} não concluída{tasksYesterday.length > 1 ? 's' : ''} de dias anteriores. Deseja adicioná-la{tasksYesterday.length > 1 ? 's' : ''} ao dia de hoje?
                </p>
                <div className="space-y-3">
                  {tasksYesterday.map(task => (
                    <div key={task.id} className="flex items-center gap-3 p-3 rounded-lg bg-white dark:bg-zinc-800">
                      <div className="flex-1 min-w-0">
                        <span className="text-sm text-zinc-900 dark:text-zinc-100 truncate block">{task.title}</span>
                        <span className="text-[10px] text-zinc-500">{task.date.split('-').reverse().slice(0, 2).join('/')}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleAddYesterdayTask(task)}
                        className="flex-shrink-0 text-xs px-3"
                      >
                        Adicionar
                      </Button>
                      <button
                        onClick={() => handleDismissYesterdayTask(task.id)}
                        className="flex-shrink-0 p-2 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors"
                        aria-label="Descartar"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Quick Actions - Visual Buttons */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 px-1">
            Ações Rápidas
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <Button
              onClick={() => setIsTaskFormOpen(true)}
              variant="secondary"
              className="h-auto py-6 flex flex-col items-center gap-3 hover:bg-primary-50 dark:hover:bg-primary-900/20 hover:border-primary-500 transition-all min-h-[100px]"
            >
              <CheckSquare className="w-7 h-7 text-primary-600 dark:text-primary-400" />
              <span className="text-base font-medium">Tarefas e Eventos</span>
            </Button>

            <Button
              onClick={() => setIsTransactionFormOpen(true)}
              variant="secondary"
              className="h-auto py-6 flex flex-col items-center gap-3 hover:bg-green-50 dark:hover:bg-green-900/20 hover:border-green-500 transition-all min-h-[100px]"
            >
              <DollarSign className="w-7 h-7 text-green-600 dark:text-green-400" />
              <span className="text-base font-medium">Registrar Gasto</span>
            </Button>

            <Button
              onClick={() => setIsMealFormOpen(true)}
              variant="secondary"
              className="h-auto py-6 flex flex-col items-center gap-3 hover:bg-orange-50 dark:hover:bg-orange-900/20 hover:border-orange-500 transition-all min-h-[100px]"
            >
              <UtensilsCrossed className="w-7 h-7 text-orange-600 dark:text-orange-400" />
              <span className="text-base font-medium">Registrar Refeição</span>
            </Button>

            <Button
              onClick={() => setIsHabitManagementOpen(true)}
              variant="secondary"
              className="w-full h-auto py-6 flex flex-col items-center gap-3 hover:bg-purple-50 dark:hover:bg-purple-900/20 hover:border-purple-500 transition-all min-h-[100px]"
            >
              <Target className="w-7 h-7 text-purple-600 dark:text-purple-400" />
              <span className="text-base font-medium">Gerenciar Hábitos</span>
            </Button>
          </div>
        </div>

        {/* Summary Cards - Vertical Stack */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 px-1">
            Resumo do Dia
          </h2>

          {/* Tarefas Card - Full Width */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4 gap-2">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                  <CheckSquare className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                </div>
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Tarefas</h3>
              </div>
              <button
                onClick={() => setIsTaskFormOpen(true)}
                className="p-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex-shrink-0"
              >
                <Plus className="w-5 h-5 text-zinc-600 dark:text-zinc-400" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-zinc-600 dark:text-zinc-400">Progresso de Hoje</span>
                <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                  {tasksToday.filter(t => t.completed).length} / {tasksToday.length}
                </span>
              </div>

              <Progress
                value={tasksToday.length > 0 ? (tasksToday.filter(t => t.completed).length / tasksToday.length) * 100 : 0}
                className="h-3"
              />

              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="p-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
                  <p className="text-xs text-green-700 dark:text-green-400 font-medium mb-1">Concluídas</p>
                  <p className="text-2xl font-bold text-green-600 dark:text-green-400">
                    {tasksToday.filter(t => t.completed).length}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800">
                  <p className="text-xs text-orange-700 dark:text-orange-400 font-medium mb-1">Pendentes</p>
                  <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                    {tasksToday.filter(t => !t.completed).length}
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* Finanças Card - Full Width */}
          <FinanceQuickCard
            onAddTransaction={() => setIsTransactionFormOpen(true)}
            refreshKey={financeRefreshKey}
            onCategoryClick={(name, emoji, color) => setFinanceDrillDown({ name, emoji, color })}
            onNavigate={() => setActiveTab("finance")}
          />

          {/* Alimentação Card - Full Width */}
          <MealQuickCard
            onAddMeal={() => setIsMealFormOpen(true)}
            refreshKey={mealRefreshKey}
            onNavigate={() => setActiveTab("meals")}
          />

          {/* Macros & Calorias Card - Full Width */}
          <MacrosQuickCard
            refreshKey={macrosRefreshKey}
            onOpenMealPlan={() => setActiveTab("meals")}
          />

          {/* Água Card - Full Width */}
          <WaterCard
            onRefresh={() => {
              loadData();
              setWaterRefreshKey(prev => prev + 1);
            }}
            refreshKey={waterRefreshKey}
            onNavigate={() => setActiveTab("meals")}
          />

          {/* Lembretes Card - Full Width */}
          <ReminderCard
            onAdd={() => setIsReminderFormOpen(true)}
            onResolveWithAmount={handleReminderResolveWithAmount}
            onXpGain={handleReminderXpGain}
            refreshKey={reminderRefreshKey}
          />
        </div>

        {/* Habits Section - Collapsible */}
        <CollapsibleSection
          title="Hábitos e Tarefas"
          badge={`${completedCount}/${totalCount}`}
          defaultOpen={true}
        >
          <div className="space-y-4">
            {totalCount === 0 ? (
              <Card className="p-8 text-center">
                <Target className="w-14 h-14 text-zinc-300 dark:text-zinc-700 mx-auto mb-4" />
                <p className="text-zinc-500 mb-5 text-base">Nenhum hábito criado ainda</p>
                <Button variant="secondary" size="lg" className="gap-2" onClick={() => setIsHabitManagementOpen(true)}>
                  <Plus className="w-5 h-5" />
                  Criar Primeiro Hábito
                </Button>
              </Card>
            ) : (
              <>
                <WeeklyPulseBanner habits={habits} serverDate={today} />
                {generalHabits.length > 0 && (
                  <HabitList
                    habits={generalHabits}
                    onToggle={handleToggleHabit}
                    disabled={!isDayActive}
                    serverDate={today}
                  />
                )}
                {tasksToday.length > 0 && (
                  <div className="space-y-4 mt-4">
                    {tasksToday.map(task => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onToggle={handleToggleTask}
                        onDelete={handleDeleteTask}
                        disabled={day?.status !== "active"}
                      />
                    ))}
                  </div>
                )}

                {/* Medicine Checklist - Mobile */}
                {medicineHabits.length > 0 && (
                  <div className="mt-4">
                    <MedicineChecklistCard
                      medicines={medicineHabits}
                      onToggle={handleToggleHabit}
                      disabled={!isDayActive}
                    />
                  </div>
                )}

                {/* Action Buttons - Mobile */}
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <Button
                    variant="secondary"
                    size="lg"
                    className="w-full gap-2"
                    onClick={() => setIsHabitManagementOpen(true)}
                  >
                    <Target className="w-5 h-5" />
                    Gerenciar Hábitos
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    className="w-full gap-2"
                    onClick={() => setIsTaskFormOpen(true)}
                  >
                    <CheckSquare className="w-5 h-5" />
                    Tarefas e Eventos
                  </Button>
                </div>
              </>
            )}
          </div>
        </CollapsibleSection>
        </div>
      </main>
    </>
  );
}
