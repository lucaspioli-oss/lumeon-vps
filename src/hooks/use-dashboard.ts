"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import useSWR, { mutate as globalMutate } from "swr";
import { useServerDate } from "@/hooks/use-server-date";
import { useTab } from "@/contexts/tab-context";
import { useRewardSound } from "@/lib/hooks/use-reward-sound";
import { REWARDS } from "@/lib/constants";
import { emitBadgeUnlock, emitLevelUp } from "@/lib/badge-events";
import { fbq } from "@/components/analytics/facebook-pixel";
import { format, parseISO } from "date-fns";
import { useDateLocale } from "@/lib/hooks/use-date-locale";
import type { HabitWithProgress, UserStats, Day, Toast, Completion, Task } from "@/types";

// Haptic feedback helper
const vibrate = (ms: number | number[]) => { try { navigator?.vibrate?.(ms); } catch {} };

export interface RoomData {
  templateName: string;
  previewUrl: string;
  thumbnailUrl: string | null;
  rarity: string;
  renderUrl: string | null;
  characterName: string | null;
}

export interface FinanceDrillDown {
  name: string;
  emoji: string;
  color: string;
}

export function useDashboard() {
  const router = useRouter();
  const { playRewardSound } = useRewardSound();
  const { activeTab, setActiveTab } = useTab();
  const [habits, setHabits] = useState<HabitWithProgress[]>([]);
  const [tasksToday, setTasksToday] = useState<Task[]>([]);
  const [tasksYesterday, setTasksYesterday] = useState<Task[]>([]);
  const [taskDateFilter, setTaskDateFilter] = useState<string | null>(null); // null = hoje
  const [stats, setStats] = useState<UserStats | null>(null);
  const [day, setDay] = useState<Day | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [loading, setLoading] = useState(true);

  // Level-up and badge modals are handled globally by GamificationModals

  const [isTransactionFormOpen, setIsTransactionFormOpen] = useState(false);
  const [financeRefreshKey, setFinanceRefreshKey] = useState(0);
  const [financeDrillDown, setFinanceDrillDown] = useState<FinanceDrillDown | null>(null);

  const [isMealFormOpen, setIsMealFormOpen] = useState(false);
  const [mealRefreshKey, setMealRefreshKey] = useState(0);

  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [taskViewMode, setTaskViewMode] = useState<"list" | "timeline">("list");
  const [taskRefreshKey, setTaskRefreshKey] = useState(0);

  const [habitRefreshKey, setHabitRefreshKey] = useState(0);

  const [isHabitManagementOpen, setIsHabitManagementOpen] = useState(false);
  const [isHabitFormOpen, setIsHabitFormOpen] = useState(false);
  const [defaultHabitCategory, setDefaultHabitCategory] = useState<string | undefined>();
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [waterRefreshKey, setWaterRefreshKey] = useState(0);
  const [isWaterModalOpen, setIsWaterModalOpen] = useState(false);

  const [showCheckInPrompt, setShowCheckInPrompt] = useState(false);
  const [isReminderFormOpen, setIsReminderFormOpen] = useState(false);
  const [reminderRefreshKey, setReminderRefreshKey] = useState(0);
  const [eventRefreshKey, setEventRefreshKey] = useState(0);
  const [dashboardAiAnalysis, setDashboardAiAnalysis] = useState<unknown>(null);
  const [isDashboardAiModalOpen, setIsDashboardAiModalOpen] = useState(false);
  const [macrosRefreshKey, setMacrosRefreshKey] = useState(0);
  const [roomData, setRoomData] = useState<RoomData | null>(null);
  const [hasRoom, setHasRoom] = useState(false);
  const [roomLoaded, setRoomLoaded] = useState(false);
  const [transactionPrefillAmount, setTransactionPrefillAmount] = useState<number | undefined>();
  const [transactionPrefillNote, setTransactionPrefillNote] = useState<string | undefined>();
  const [userName, setUserName] = useState<string | null>(null);
  const [userImage, setUserImage] = useState<string | null>(null);
  const [completionsToday, setCompletionsToday] = useState<Completion[]>([]);
  const [whatsappVerified, setWhatsappVerified] = useState<boolean | null>(null);
  const [wppBannerDismissed, setWppBannerDismissed] = useState(true);

  // Check WhatsApp banner dismiss state
  useEffect(() => {
    const dismissed = localStorage.getItem("lumeon:wpp-banner-dismissed");
    if (dismissed) {
      const ts = parseInt(dismissed, 10);
      if (Date.now() - ts < 7 * 24 * 60 * 60 * 1000) {
        setWppBannerDismissed(true);
        return;
      }
    }
    setWppBannerDismissed(false);
  }, []);

  // SEGURANÇA: Usa data do servidor, não do dispositivo
  const { serverDate, loading: dateLoading } = useServerDate();
  const dfLocale = useDateLocale();
  const [logicalDate, setLogicalDate] = useState<string>("");
  const today = logicalDate || serverDate;
  const todayDisplay = today
    ? format(parseISO(today), "EEEE, MMM d", { locale: dfLocale })
    : "";

  const addToast = useCallback((message: string, xp?: number, coins?: number, duration?: number) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type: "success", xp, coins, duration }]);
  }, []);

  const addErrorToast = useCallback((message: string) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type: "error" }]);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const lastLoadRef = useRef<number>(Date.now());

  // SWR: cache dashboard & room data — instant on revisit, revalidates in background
  const { data: dashData, mutate: mutateDash } = useSWR("/api/dashboard", {
    revalidateOnMount: true,
    dedupingInterval: 10000,
  });
  const { data: roomSwr, mutate: mutateRoom } = useSWR("/api/room", {
    revalidateOnMount: true,
    dedupingInterval: 30000,
  });

  // Propagate SWR data to existing states (keeps all downstream logic working)
  const processedDashRef = useRef<string>("");
  useEffect(() => {
    if (!dashData) return;

    // Em "Hoje" (sem filtro de data) as tarefas vêm sempre do dashboard.
    // Precisa rodar ANTES do guard de deduplicação abaixo: ao voltar de
    // Ontem/Amanhã o dashData não mudou, então o guard daria early-return e
    // as tarefas de hoje nunca seriam restauradas (lista ficava em branco).
    if (!taskDateFilter) setTasksToday(dashData.tasksToday ?? []);

    // Avoid re-processing same data
    const sig = JSON.stringify({ h: dashData.habits?.length, t: dashData.tasksToday?.length, s: dashData.stats?.totalXp, d: dashData.day?.id });
    if (sig === processedDashRef.current) return;
    processedDashRef.current = sig;

    setHabits(dashData.habits ?? []);
    setTasksYesterday(dashData.tasksYesterday ?? []);
    setStats(dashData.stats ?? null);
    setDay(dashData.day ?? null);
    if (dashData.completionsToday) setCompletionsToday(dashData.completionsToday);
    if (dashData.logicalDate) setLogicalDate(dashData.logicalDate);
    if (dashData.userName !== undefined) setUserName(dashData.userName);
    if (dashData.userImage !== undefined) setUserImage(dashData.userImage);
    if (dashData.whatsappVerified !== undefined) setWhatsappVerified(dashData.whatsappVerified);
    setLoading(false);
    lastLoadRef.current = Date.now();
  }, [dashData, taskDateFilter]);

  // Fetch tarefas de outra data quando taskDateFilter muda
  useEffect(() => {
    if (!taskDateFilter) return;
    let cancelled = false;
    fetch(`/api/tasks?date=${taskDateFilter}`)
      .then(r => r.json())
      .then(tasks => { if (!cancelled && Array.isArray(tasks)) setTasksToday(tasks); })
      .catch(() => {});
    // Evita que uma resposta lenta sobrescreva a lista depois que o usuário
    // já trocou de filtro (ex.: voltou para "Hoje") — race condition.
    return () => { cancelled = true; };
  }, [taskDateFilter]);

  // Process room data from SWR
  useEffect(() => {
    if (roomSwr === undefined) return;
    if (roomSwr) {
      setHasRoom(roomSwr.hasRoom);
      if (roomSwr.room) {
        setRoomData({
          templateName: roomSwr.room.templateName,
          previewUrl: roomSwr.room.previewUrl,
          thumbnailUrl: roomSwr.room.thumbnailUrl,
          rarity: roomSwr.room.rarity,
          renderUrl: roomSwr.room.renderUrl || null,
          characterName: roomSwr.room.characterName || null,
        });
      } else {
        setRoomData(null);
      }
    }
    setRoomLoaded(true);
  }, [roomSwr]);

  // Show one-time toasts from dashboard response
  const shownToastsRef = useRef(false);
  useEffect(() => {
    if (!dashData || shownToastsRef.current) return;
    shownToastsRef.current = true;
    if (dashData.missedCheckoutWarning) {
      addToast(dashData.missedCheckoutWarning);
    }
    if (dashData.shieldsUsed > 0) {
      const s = dashData.shieldsUsed > 1 ? "s" : "";
      addToast(`🛡️ ${dashData.shieldsUsed} escudo${s} usado${s}! Seu streak foi protegido.`, undefined, undefined, 6000);
    }
  }, [dashData, addToast]);

  const loadData = useCallback(async () => {
    shownToastsRef.current = false;
    await Promise.all([
      mutateDash(),
      mutateRoom(),
    ]);
  }, [mutateDash, mutateRoom]);

  // Sincroniza quando hábitos são toggleados em outras abas
  useEffect(() => {
    const handleHabitToggled = () => loadData();
    window.addEventListener("habit-toggled", handleHabitToggled);
    return () => window.removeEventListener("habit-toggled", handleHabitToggled);
  }, [loadData]);

  // Poll para detectar mudanças externas (WhatsApp bot)
  useEffect(() => {
    let lastVersion = -1;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const poll = async () => {
      try {
        const res = await fetch("/api/sync/version");
        if (!res.ok) return;
        const { version } = await res.json();
        if (lastVersion >= 0 && version !== lastVersion) {
          loadData();
        }
        lastVersion = version;
      } catch {}
    };

    const startPolling = () => {
      if (!intervalId) {
        poll();
        intervalId = setInterval(poll, 60_000);
      }
    };

    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        startPolling();
      } else {
        stopPolling();
      }
    };

    startPolling();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [loadData]);

  // Sincroniza quando ação por voz é completada
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const t = detail?.type;
      if (t === "habit" || t === "toggle_habit" || t === "edit_habit" || t === "delete_habit" || t === "undo_habit") setHabitRefreshKey((k) => k + 1);
      if (t === "task" || t === "complete_task" || t === "edit_task" || t === "delete_task" || t === "undo_task") setTaskRefreshKey((k) => k + 1);
      if (t === "meal" || t === "delete_meal") { setMealRefreshKey((k) => k + 1); setMacrosRefreshKey((k) => k + 1); }
      if (t === "expense" || t === "income" || t === "delete_transaction" || t === "edit_transaction") setFinanceRefreshKey((k) => k + 1);
      if (t === "water" || t === "undo_water") setWaterRefreshKey((k) => k + 1);
      if (t === "reminder" || t === "edit_reminder" || t === "delete_reminder" || t === "resolve_reminder") setReminderRefreshKey((k) => k + 1);
      if (t === "event" || t === "edit_event" || t === "delete_event") setEventRefreshKey((k) => k + 1);
      loadData();
    };
    window.addEventListener("voice-action-complete", handler);
    // Also listen for bulk refresh after all voice actions complete
    const bulkHandler = () => {
      setMealRefreshKey((k) => k + 1);
      setWaterRefreshKey((k) => k + 1);
      setReminderRefreshKey((k) => k + 1);
      setEventRefreshKey((k) => k + 1);
      setFinanceRefreshKey((k) => k + 1);
      setMacrosRefreshKey((k) => k + 1);
      loadData();
    };
    window.addEventListener("voice-action-complete-all", bulkHandler);
    return () => {
      window.removeEventListener("voice-action-complete", handler);
      window.removeEventListener("voice-action-complete-all", bulkHandler);
    };
  }, [loadData]);

  // Refresca quando volta pra aba home — só se dados estiverem stale (>5 min)
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (activeTab === "home") {
      const elapsed = Date.now() - lastLoadRef.current;
      if (elapsed > 5 * 60 * 1000) {
        loadData();
      }
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Handlers ──────────────────────────────────────────────

  const handleCheckIn = async () => {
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
      vibrate([40, 30, 40]);
      addToast(data.timeMessage || "Dia iniciado! Vamos arrasar!", undefined, undefined, 6000);
      if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);
    } catch (error) {
      console.error("Error checking in:", error);
      loadData();
    }
  };

  const handleCheckOut = async () => {
    setDay((prev) => (prev ? { ...prev, status: "completed" } : null));

    try {
      const res = await fetch("/api/day/check-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();

      if (data.leveledUp) emitLevelUp(data.newLevel, data.newTitle);
      if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);

      playRewardSound();
      vibrate([40, 30, 40]);
      // Meta: sinal de engagement — dia completo
      fbq("trackCustom", "DayComplete", { all_habits: data.allCompleted, streak: data.streak });
      if (data.allCompleted) {
        const mult = data.multiplier > 1 ? ` (${data.multiplier}x)` : "";
        addToast(data.timeMessage || `Dia perfeito! Bônus ganho!${mult}`, data.bonusXp ?? REWARDS.ALL_HABITS_BONUS.xp, data.bonusCoins ?? REWARDS.ALL_HABITS_BONUS.coins, 6000);
      } else {
        addToast(data.timeMessage || `Dia completo! Sequência: ${data.streak}`, undefined, undefined, 6000);
      }

      const statsRes = await fetch("/api/stats");
      const statsData = await statsRes.json();
      setStats(statsData);
    } catch (error) {
      console.error("Error checking out:", error);
      loadData();
    }
  };

  const handleUndoCheckout = async () => {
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
      loadData();
    }
  };

  const handleCancelCheckIn = async () => {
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
        loadData();
        return;
      }

      addToast("Check-in cancelado!");
    } catch (error) {
      console.error("Error canceling check-in:", error);
      loadData();
    }
  };

  const handleCheckInFromPrompt = async () => {
    setShowCheckInPrompt(false);
    await handleCheckIn();
  };

  // Ajusta o contador de um hábito em ±1 no estado local. Usado tanto pro update
  // otimista quanto pro rollback (delta inverso) — cirúrgico por hábito, não
  // clobbera updates otimistas de outros hábitos em voo.
  const shiftHabitCount = (
    prev: HabitWithProgress[],
    habitId: string,
    delta: 1 | -1,
  ): HabitWithProgress[] =>
    prev.map((h) => {
      if (h.id !== habitId) return h;
      const f = h.dailyFrequency ?? 1;
      const cc = h.completionCountToday ?? 0;
      const newCount = Math.max(0, cc + delta);
      const contribution = Math.min(newCount / f, 1) - Math.min(cc / f, 1);
      return {
        ...h,
        completionCountToday: newCount,
        completedToday: newCount >= f,
        completedThisMonth: Math.max(0, h.completedThisMonth + contribution),
      };
    });

  const handleToggleHabit = async (habitId: string, action: "increment" | "undo") => {
    const habit = habits.find((h) => h.id === habitId);
    if (!habit) return;

    const freq = habit.dailyFrequency ?? 1;
    const countBefore = habit.completionCountToday ?? 0;
    const delta: 1 | -1 = action === "undo" ? -1 : 1;
    // Undo com contador já em 0 não muda nada na tela — não reverter nesse caso
    const optimisticChanged = !(action === "undo" && countBefore <= 0);

    setHabits((prev) => shiftHabitCount(prev, habitId, delta));

    // Reverte o update otimista — a tela NUNCA pode ficar verde sem o servidor
    // ter confirmado (usuários perdiam streak achando que tinham preenchido).
    const rollback = () => {
      if (optimisticChanged) {
        setHabits((prev) => shiftHabitCount(prev, habitId, delta === 1 ? -1 : 1));
      }
    };

    try {
      const res = await fetch("/api/completions/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId, action }),
        keepalive: true, // completa o envio mesmo se o usuário fechar a aba logo após marcar
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data) {
        rollback();
        if (data?.error === "CHECK_IN_REQUIRED") {
          setShowCheckInPrompt(true);
        } else {
          addErrorToast("Não foi salvo — verifique sua conexão e marque de novo.");
        }
        return;
      }

      if (data.completed) {
        const xpGained = data.xp || REWARDS.HABIT_COMPLETE.xp;
        const coinsGained = data.coins || REWARDS.HABIT_COMPLETE.coins;
        const mult = data.multiplier > 1 ? ` (${data.multiplier}x)` : "";
        if (freq > 1 && data.count < freq) {
          addToast(`${data.count}/${freq} completado!${mult}`, xpGained, coinsGained);
        } else {
          addToast(`Hábito completado!${mult}`, xpGained, coinsGained);
        }
        // Play sound after toast is queued — wait for DOM render
        requestAnimationFrame(() => {
          playRewardSound();
          vibrate(40);
        });

        if (data.leveledUp) emitLevelUp(data.newLevel, data.newTitle);
      }
      if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);

      if (data.xp && stats) {
        setStats((prev) => prev ? {
          ...prev,
          totalXp: prev.totalXp + data.xp,
          totalCoins: prev.totalCoins + (data.coins || 0),
          ...(data.leveledUp && { level: data.newLevel, title: data.newTitle }),
        } : prev);
      }

      fetch("/api/stats").then((r) => r.json()).then(setStats).catch(() => {});
    } catch (error) {
      // Rede caiu no meio — reverter direto (loadData falharia offline e o SWR
      // manteria o estado otimista na tela, enganando o usuário).
      console.error("Error toggling habit:", error);
      rollback();
      addErrorToast("Sem conexão — o hábito não foi salvo. Marque de novo.");
    }
  };

  // handleCloseLevelUp removed — GamificationModals handles this globally

  // Badge/level-up modals are now handled globally by GamificationModals
  // via emitBadgeUnlock/emitLevelUp — no local state needed

  const handleTransactionSuccess = async (message: string, xp?: number, coins?: number) => {
    if (xp || coins) {
      playRewardSound();
    }
    addToast(message, xp, coins);
    setFinanceRefreshKey(prev => prev + 1);
    if (xp || coins) {
      try {
        const statsRes = await fetch("/api/stats");
        if (statsRes.ok) setStats(await statsRes.json());
      } catch { /* non-critical */ }
    }
  };

  const handleMealSuccess = async (message: string, xp?: number, coins?: number) => {
    if (xp || coins) {
      playRewardSound();
    }
    addToast(message, xp, coins);
    setMealRefreshKey(prev => prev + 1);
    setMacrosRefreshKey(prev => prev + 1);
    if (xp || coins) {
      try {
        const statsRes = await fetch("/api/stats");
        if (statsRes.ok) setStats(await statsRes.json());
      } catch { /* non-critical */ }
    }
  };

  const handleTaskSuccess = () => {
    setTaskRefreshKey(prev => prev + 1);
    loadData();
  };

  const handleHabitSuccess = () => {
    setHabitRefreshKey(prev => prev + 1);
    addToast("Hábito criado com sucesso! 🎯");
    loadData();
  };

  const handleReminderSuccess = () => {
    setReminderRefreshKey(prev => prev + 1);
    addToast("Lembrete criado!");
  };

  const handleReminderXpGain = async (xp: number, coins: number, leveledUp: boolean, newLvl: number, newTtl: string) => {
    playRewardSound();
    addToast("Lembrete resolvido!", xp, coins);
    if (leveledUp) emitLevelUp(newLvl, newTtl);
    try {
      const statsRes = await fetch("/api/stats");
      if (statsRes.ok) setStats(await statsRes.json());
    } catch { /* non-critical */ }
  };

  const handleReminderResolveWithAmount = (amount: number, title: string) => {
    setTransactionPrefillAmount(amount);
    setTransactionPrefillNote(title);
    setIsTransactionFormOpen(true);
  };

  const handleToggleTask = async (taskId: string) => {
    const task = tasksToday.find(t => t.id === taskId);
    if (!task) return;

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
        vibrate(40);
        addToast(task.completed ? "Tarefa desmarcada" : "Tarefa concluída!", data.xp, data.coins);
        if (data.leveledUp) emitLevelUp(data.newLevel, data.newTitle);
        if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);
        const statsRes = await fetch("/api/stats");
        const statsData = await statsRes.json();
        setStats(statsData);
      }
    } catch (error) {
      console.error("Error toggling task:", error);
      loadData();
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    setTasksToday(prev => prev.filter(t => t.id !== taskId));

    try {
      await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      addToast("Tarefa excluída");
    } catch (error) {
      console.error("Error deleting task:", error);
      loadData();
    }
  };

  const handleEditTask = (task: Task) => {
    setEditingTask(task);
    setIsTaskFormOpen(true);
  };

  const handleSubtaskToggle = async (taskId: string, subtaskId: string) => {
    // Optimistic update
    setTasksToday(prev =>
      prev.map(t => {
        if (t.id !== taskId) return t;
        return {
          ...t,
          subtasks: t.subtasks?.map(s =>
            s.id === subtaskId ? { ...s, completed: !s.completed } : s
          ),
        };
      })
    );

    try {
      await fetch(`/api/tasks/${taskId}/subtasks/${subtaskId}`, { method: "PUT" });
    } catch (error) {
      console.error("Error toggling subtask:", error);
      loadData();
    }
  };

  const handleReorderHabits = useCallback((reordered: HabitWithProgress[]) => {
    const medicineIds = new Set(habits.filter(h => h.category === "medicine").map(h => h.id));
    const reorderedGeneral = reordered;
    const medicines = habits.filter(h => medicineIds.has(h.id));
    setHabits([...reorderedGeneral, ...medicines]);

    const items = reordered.map((h, i) => ({ id: h.id, position: i }));
    medicines.forEach((m, i) => items.push({ id: m.id, position: reordered.length + i }));
    fetch("/api/habits/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    }).catch(console.error);
  }, [habits]);

  const handleReorderTasks = useCallback((reordered: Task[]) => {
    setTasksToday(reordered);
    const items = reordered.map((t, i) => ({ id: t.id, position: i }));
    fetch("/api/tasks/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    }).catch(console.error);
  }, []);

  const [addingTaskIds, setAddingTaskIds] = useState<Set<string>>(new Set());

  const handleAddYesterdayTask = async (task: Task) => {
    if (addingTaskIds.has(task.id)) return;
    setAddingTaskIds(prev => new Set(prev).add(task.id));
    try {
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
        await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
        addToast("Tarefa adicionada ao dia de hoje! ✅");
        setTasksYesterday(prev => prev.filter(t => t.id !== task.id));
        loadData();
      }
    } catch (error) {
      console.error("Error adding yesterday task:", error);
    } finally {
      setAddingTaskIds(prev => { const s = new Set(prev); s.delete(task.id); return s; });
    }
  };

  const handleAddAllYesterdayTasks = async () => {
    const tasks = tasksYesterday.filter(t => !addingTaskIds.has(t.id));
    if (tasks.length === 0) return;
    setAddingTaskIds(prev => {
      const s = new Set(prev);
      tasks.forEach(t => s.add(t.id));
      return s;
    });
    let added = 0;
    try {
      for (const task of tasks) {
        try {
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
            await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
            added++;
            setTasksYesterday(prev => prev.filter(t => t.id !== task.id));
          }
        } catch (error) {
          console.error("Error adding yesterday task:", error);
        }
      }
    } finally {
      setAddingTaskIds(prev => {
        const s = new Set(prev);
        tasks.forEach(t => s.delete(t.id));
        return s;
      });
    }
    if (added > 0) {
      addToast(added === 1 ? "Tarefa adicionada ao dia de hoje! ✅" : `${added} tarefas adicionadas ao dia de hoje! ✅`);
      loadData();
    }
  };

  const handleDismissYesterdayTask = async (taskId: string) => {
    setTasksYesterday(prev => prev.filter(t => t.id !== taskId));

    try {
      await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
    } catch (error) {
      console.error("Error dismissing task:", error);
      loadData();
    }
  };

  // Always show reconnect banner if WA was disconnected (ignore dismiss)
  // Only show after data loaded (whatsappVerified !== null)
  const showWppBanner = whatsappVerified === false;
  const dismissWppBanner = () => {
    localStorage.setItem("lumeon:wpp-banner-dismissed", String(Date.now()));
    setWppBannerDismissed(true);
  };

  const handleShieldBought = (newShields: number, newCoins: number) => {
    setStats(prev => prev ? { ...prev, streakShields: newShields, totalCoins: newCoins } : prev);
  };

  const handleWaterRefresh = () => {
    loadData();
    setWaterRefreshKey(prev => prev + 1);
  };

  // ── Computed values ────────────────────────────────────────

  // Hábitos e remédios unificados em uma única lista, ordenada por horário:
  // com horário → ordem cronológica; sem horário → ao final (preserva a ordem de posição).
  const dashboardHabits = [...habits].sort((a, b) => {
    const ta = a.time || null;
    const tb = b.time || null;
    if (ta && tb) return ta.localeCompare(tb);
    if (ta) return -1;
    if (tb) return 1;
    return 0;
  });

  const completedHabitsCount = habits.filter((h) => h.completedToday).length;
  const completedTasksCount = tasksToday.filter((t) => t.completed).length;
  const completedCount = completedHabitsCount + completedTasksCount;
  const totalCount = habits.length + tasksToday.length;
  const progressPercentage = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  const todayHasFullCompletion = habits.some((h) => h.completedToday);
  const streakAtRisk = (stats?.globalStreak ?? 0) > 0 && !todayHasFullCompletion;

  const isDayActive = day?.status === "active";
  const isDayCompleted = day?.status === "completed";
  const isDayPending = !day || day.status === "pending";

  const totalIncrements = habits.reduce((sum, h) => sum + (h.completionCountToday ?? 0), 0);
  const xpToday = totalIncrements * REWARDS.HABIT_COMPLETE.xp + completedTasksCount * REWARDS.TASK_COMPLETE.xp;
  const coinsToday = totalIncrements * REWARDS.HABIT_COMPLETE.coins;

  const strugglingHabitsCount = habits.filter(h => {
    if (h.monthlyGoal <= 0) return false;
    const d = today ? new Date(today + "T12:00:00") : new Date();
    const dayOfMonth = d.getDate();
    const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const expectedByNow = (h.monthlyGoal / daysInMonth) * dayOfMonth;
    return expectedByNow > 0 && (h.completedThisMonth / expectedByNow) < 0.7;
  }).length;

  return {
    // State
    habits, tasksToday, tasksYesterday, stats, day, toasts, loading, today, todayDisplay,
    taskDateFilter, setTaskDateFilter,
    isTransactionFormOpen, financeRefreshKey, financeDrillDown,
    isMealFormOpen, mealRefreshKey,
    isTaskFormOpen, taskViewMode, taskRefreshKey,
    habitRefreshKey, isHabitManagementOpen, isHabitFormOpen, defaultHabitCategory,
    editingTask,
    waterRefreshKey, isWaterModalOpen,
    showCheckInPrompt, isReminderFormOpen, reminderRefreshKey, eventRefreshKey,
    dashboardAiAnalysis, isDashboardAiModalOpen, macrosRefreshKey,
    roomData, hasRoom, roomLoaded,
    transactionPrefillAmount, transactionPrefillNote,
    userName, userImage, completionsToday,

    // Computed
    dashboardHabits,
    completedCount, totalCount, progressPercentage,
    streakAtRisk, isDayActive, isDayCompleted, isDayPending,
    xpToday, coinsToday, todayHasFullCompletion, strugglingHabitsCount,
    showWppBanner,

    // Handlers
    handleCheckIn, handleCheckOut, handleUndoCheckout, handleCancelCheckIn, handleCheckInFromPrompt,
    handleToggleHabit,
    handleTransactionSuccess, handleMealSuccess, handleTaskSuccess, handleHabitSuccess,
    handleReminderSuccess, handleReminderXpGain, handleReminderResolveWithAmount,
    handleToggleTask, handleDeleteTask, handleEditTask, handleSubtaskToggle,
    handleReorderHabits, handleReorderTasks,
    handleAddYesterdayTask, handleAddAllYesterdayTasks, handleDismissYesterdayTask,
    handleShieldBought, handleWaterRefresh,
    dismissWppBanner, addToast, removeToast, loadData,

    // Setters
    setIsTransactionFormOpen, setFinanceDrillDown, setFinanceRefreshKey,
    setIsMealFormOpen, setMealRefreshKey, setIsTaskFormOpen, setTaskViewMode,
    setIsHabitManagementOpen, setIsHabitFormOpen, setDefaultHabitCategory,
    setEditingTask, setIsWaterModalOpen,
    setShowCheckInPrompt, setIsReminderFormOpen,
    setDashboardAiAnalysis, setIsDashboardAiModalOpen,
    setTransactionPrefillAmount, setTransactionPrefillNote,
    setActiveTab,

    // External
    router, playRewardSound,
  };
}

export type DashboardState = ReturnType<typeof useDashboard>;
