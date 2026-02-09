"use client";

import { useEffect, useState, useCallback, useMemo, useTransition, useRef, Fragment } from "react";
import { Header } from "@/components/layout/header";
import { Card } from "@/components/ui/card";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { ToastContainer } from "@/components/ui/toast";
import { LevelUpModal } from "@/components/ui/level-up-modal";
import { HabitManagementModal } from "@/components/habits/habit-management-modal";
import { cn } from "@/lib/utils";
import { MONTHS, REWARDS } from "@/lib/constants";
import { useRewardSound } from "@/lib/hooks/use-reward-sound";
import { ChevronLeft, ChevronRight, Target, Plus, Check } from "lucide-react";
import type { Habit, Completion, Toast, UserStats } from "@/types";

// ═══════════════════════════════════════════
// PERFORMANCE CHART
// ═══════════════════════════════════════════
function PerformanceChart({
  completionsMap, habits, daysInMonth, daysElapsed, year, month,
}: {
  completionsMap: Map<string, number>; habits: Habit[]; daysInMonth: number;
  daysElapsed: number; year: number; month: number;
}) {
  if (habits.length === 0) return null;
  const maxHabits = habits.length;
  // SVG fills flex-1 area — PL=0, PR=0 so points align with table circles
  const W = 1000, H = 130, PT = 10, PB = 2;
  const cH = H - PT - PB;

  const dailyCounts: (number | null)[] = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    if (day > daysElapsed) return null;
    const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    let c = 0;
    habits.forEach((h) => {
      const count = completionsMap.get(`${h.id}-${date}`) ?? 0;
      const freq = h.dailyFrequency ?? 1;
      c += Math.min(count / freq, 1);
    });
    return c;
  });

  const pts: { x: number; y: number; val: number }[] = [];
  dailyCounts.forEach((v, i) => {
    if (v === null) return;
    pts.push({ x: (i / Math.max(daysInMonth - 1, 1)) * W, y: PT + cH - (v / maxHabits) * cH, val: v });
  });
  if (pts.length === 0) return null;

  // Straight line through all points (dots sit exactly on the line)
  const lp = pts.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(" ");
  const baseline = PT + cH;
  const ap = `${lp} L ${pts[pts.length - 1].x} ${baseline} L ${pts[0].x} ${baseline} Z`;
  const yG = maxHabits <= 4 ? Array.from({ length: maxHabits + 1 }, (_, i) => i) : [0, Math.floor(maxHabits / 2), maxHabits];
  const vLines = Array.from({ length: daysInMonth }, (_, i) => i + 1).filter(d => d === 1 || d % 5 === 0 || d === daysInMonth);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF2E2E" stopOpacity="0.3" />
          <stop offset="70%" stopColor="#FF2E2E" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#FF2E2E" stopOpacity="0" />
        </linearGradient>
        <filter id="lg" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="pg" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="2.5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {/* Horizontal grid */}
      {yG.map((v) => { const y = PT + cH - (v / maxHabits) * cH; return (
        <g key={`h${v}`}>
          <line x1={0} y1={y} x2={W} y2={y} stroke="#1A1B20" strokeWidth="0.8" />
          <text x={-10} y={y + 4} fill="#3A3D45" fontSize="11" fontFamily="system-ui" textAnchor="end">{v}</text>
        </g>
      ); })}
      {/* Vertical grid */}
      {vLines.map(d => {
        const x = ((d - 1) / Math.max(daysInMonth - 1, 1)) * W;
        return <line key={`v${d}`} x1={x} y1={PT} x2={x} y2={baseline} stroke="#1A1B20" strokeWidth="0.5" strokeDasharray="4 4" />;
      })}
      <path d={ap} fill="url(#ag)" />
      <path d={lp} fill="none" stroke="#FF2E2E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" filter="url(#lg)" />
      {/* Dot on every day */}
      {pts.map((p, i) => {
        const isLast = i === pts.length - 1;
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={isLast ? 4.5 : 3} fill="#FF2E2E" filter="url(#pg)" />
            {isLast && <circle cx={p.x} cy={p.y} r="7" fill="none" stroke="#FF2E2E" strokeWidth="1" opacity="0.4" />}
          </g>
        );
      })}
      {pts.length > 0 && <text x={Math.min(pts[pts.length - 1].x, W - 25)} y={Math.max(pts[pts.length - 1].y - 12, PT)} fill="#FF2E2E" fontSize="13" fontWeight="bold" textAnchor="middle" fontFamily="system-ui">{Number.isInteger(pts[pts.length - 1].val) ? pts[pts.length - 1].val : pts[pts.length - 1].val.toFixed(1)}/{maxHabits}</text>}
    </svg>
  );
}

// ═══════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════
function getWeeks(dim: number): number[][] {
  const w: number[][] = [];
  for (let d = 1; d <= dim; d += 7) {
    const wk: number[] = [];
    for (let i = d; i < d + 7 && i <= dim; i++) wk.push(i);
    w.push(wk);
  }
  return w;
}

const WEEK_BG = [
  "bg-transparent",
  "bg-[#13141a]",
  "bg-transparent",
  "bg-[#13141a]",
  "bg-transparent",
];

// ═══════════════════════════════════════════
// Main
// ═══════════════════════════════════════════
export default function MonthPage() {
  const { playRewardSound } = useRewardSound();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<Completion[]>([]);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isLevelUpOpen, setIsLevelUpOpen] = useState(false);
  const [newLevel, setNewLevel] = useState(0);
  const [newTitle, setNewTitle] = useState("");

  const addToast = useCallback((message: string, xp?: number, coins?: number) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type: "success", xp, coins }]);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

  const loadData = useCallback(async () => {
    try {
      const [hR, cR, sR] = await Promise.all([
        fetch("/api/habits"),
        fetch(`/api/completions?year=${year}&month=${month}`),
        fetch("/api/stats"),
      ]);
      const habitsData = await hR.json();
      const completionsData = await cR.json();
      setHabits(habitsData);
      setCompletions(completionsData);
      setStats(await sR.json());

      // Initialize descending directions from loaded data (only on real data load, not optimistic updates)
      const next = new Set<string>();
      completionsData.forEach((c: Completion) => {
        const habit = habitsData.find((h: Habit) => h.id === c.habitId);
        const freq = habit?.dailyFrequency ?? 1;
        if ((c.count ?? 1) >= freq) {
          next.add(`${c.habitId}-${c.date}`);
        }
      });
      descendingRef.current = next;
    } catch (e) { console.error(e); } finally { setLoading(false); }
  }, [year, month]);

  useEffect(() => { loadData(); }, [loadData]);

  const completionsMap = useMemo(() => {
    const m = new Map<string, number>();
    completions.forEach((c) => m.set(`${c.habitId}-${c.date}`, c.count ?? 1));
    return m;
  }, [completions]);

  const weeks = useMemo(() => getWeeks(daysInMonth), [daysInMonth]);

  // Track direction for ping-pong: keys in the set are "descending" (will undo on next click)
  // Initialized in loadData, managed by handleToggle during interactions
  const descendingRef = useRef<Set<string>>(new Set());

  const handlePrev = useCallback(() => { startTransition(() => setCurrentDate(new Date(year, month - 1, 1))); }, [year, month]);
  const handleNext = useCallback(() => { startTransition(() => setCurrentDate(new Date(year, month + 1, 1))); }, [year, month]);

  const handleToggle = useCallback(async (habitId: string, day: number) => {
    const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const key = `${habitId}-${date}`;
    const habit = habits.find(h => h.id === habitId);
    const freq = habit?.dailyFrequency ?? 1;
    const currentCount = completionsMap.get(key) ?? 0;

    // Ping-pong: use tracked direction for multi-freq, simple toggle for freq=1
    const isDescending = freq > 1 ? descendingRef.current.has(key) : currentCount >= freq;
    const action: "increment" | "undo" = isDescending ? "undo" : "increment";

    // Compute new count
    const newCount = action === "undo" ? currentCount - 1 : currentCount + 1;

    // Update direction for next click
    if (freq > 1) {
      if (newCount >= freq) {
        descendingRef.current.add(key);
      } else if (newCount <= 0) {
        descendingRef.current.delete(key);
      }
    }

    // Optimistic update
    if (action === "undo") {
      if (newCount <= 0) {
        setCompletions(prev => prev.filter(c => !(c.habitId === habitId && c.date === date)));
      } else {
        setCompletions(prev => prev.map(c =>
          c.habitId === habitId && c.date === date ? { ...c, count: newCount } : c
        ));
      }
    } else {
      const existing = completionsMap.has(key);
      if (existing) {
        setCompletions(prev => prev.map(c =>
          c.habitId === habitId && c.date === date ? { ...c, count: newCount } : c
        ));
      } else {
        setCompletions(prev => [...prev, { id: `t-${Date.now()}`, habitId, date, count: 1, createdAt: new Date() }]);
      }
    }

    try {
      const res = await fetch("/api/completions/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId, date, action }),
      });
      const data = await res.json();

      if (data.completed) {
        if (data.xp > 0) {
          playRewardSound();
          addToast("Hábito completado!", data.xp, data.coins);
        }

        if (data.leveledUp) {
          setNewLevel(data.newLevel);
          setNewTitle(data.newTitle);
          setIsLevelUpOpen(true);
        }
      }

      // Atualiza stats se houve mudança de XP
      if (data.xp !== 0) {
        const statsRes = await fetch("/api/stats");
        setStats(await statsRes.json());
      }

      // Notifica o dashboard para sincronizar
      window.dispatchEvent(new CustomEvent("habit-toggled"));
    } catch {
      loadData();
    }
  }, [year, month, habits, completionsMap, loadData, playRewardSound, addToast]);

  const isDone = useCallback((hid: string, day: number) => {
    const key = `${hid}-${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const count = completionsMap.get(key) ?? 0;
    const habit = habits.find(h => h.id === hid);
    const freq = habit?.dailyFrequency ?? 1;
    return count >= freq;
  }, [year, month, completionsMap, habits]);

  const isPartial = useCallback((hid: string, day: number) => {
    const key = `${hid}-${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const count = completionsMap.get(key) ?? 0;
    const habit = habits.find(h => h.id === hid);
    const freq = habit?.dailyFrequency ?? 1;
    return count > 0 && count < freq;
  }, [year, month, completionsMap, habits]);

  const getCount = useCallback((hid: string, day: number) => {
    const key = `${hid}-${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return completionsMap.get(key) ?? 0;
  }, [year, month, completionsMap]);

  const habitCounts = useMemo(() => {
    const m = new Map<string, number>();
    completions.forEach((c) => {
      const habit = habits.find(h => h.id === c.habitId);
      const freq = habit?.dailyFrequency ?? 1;
      const count = c.count ?? 1;
      const contribution = Math.min(count / freq, 1);
      m.set(c.habitId, (m.get(c.habitId) || 0) + contribution);
    });
    return m;
  }, [completions, habits]);

  // Weekly summary — based on each habit's monthly goal (pro-rated per week)
  const weeklySummary = useMemo(() => {
    if (habits.length === 0) return [];
    return weeks.map((week) => {
      const activeDays = week.filter(d => !isCurrentMonth || d <= today.getDate());
      if (activeDays.length === 0) return { done: 0, possible: 0, pct: 0 };

      let totalTarget = 0;
      let totalDone = 0;

      habits.forEach(h => {
        // Pro-rate the monthly goal to this week's size
        const goal = h.monthlyGoal > 0 ? h.monthlyGoal : daysInMonth;
        const weekTarget = goal * (week.length / daysInMonth);
        const freq = h.dailyFrequency ?? 1;

        let actual = 0;
        activeDays.forEach(day => {
          const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const count = completionsMap.get(`${h.id}-${date}`) ?? 0;
          actual += Math.min(count / freq, 1);
        });

        totalTarget += weekTarget;
        totalDone += actual;
      });

      if (totalTarget === 0) return { done: 0, possible: 0, pct: 0 };
      return { done: totalDone, possible: totalTarget, pct: Math.round((totalDone / totalTarget) * 100) };
    });
  }, [weeks, habits, completionsMap, year, month, daysInMonth, isCurrentMonth]);

  const daysElapsed = isCurrentMonth ? today.getDate() : daysInMonth;

  // Monthly total progress
  const monthlyProgress = useMemo(() => {
    if (habits.length === 0) return { actual: 0, goal: 0, pct: 0 };
    let totalActual = 0;
    let totalGoal = 0;
    habits.forEach(h => {
      totalActual += habitCounts.get(h.id) || 0;
      totalGoal += h.monthlyGoal;
    });
    const pct = totalGoal > 0 ? Math.round((totalActual / totalGoal) * 100) : 0;
    return { actual: totalActual, goal: totalGoal, pct };
  }, [habits, habitCounts]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="dot-spinner">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="dot-spinner__dot" style={{ animationDelay: `${i * 0.15}s`, transform: `rotate(${i * 45}deg) translateY(-18px)` }} />
        ))}
      </div>
    </div>
  );

  return (
    <>
      <Header stats={stats} />
      <ToastContainer toasts={toasts} onClose={removeToast} />
      <LevelUpModal
        isOpen={isLevelUpOpen}
        level={newLevel}
        title={newTitle}
        onClose={() => setIsLevelUpOpen(false)}
      />

      <main className={cn(
        "max-w-7xl mx-auto px-3 py-6 space-y-5 mb-20 transition-opacity duration-300",
        isPending && "opacity-50"
      )}>
        {/* NAV */}
        <div className="flex items-center justify-between">
          <button onClick={handlePrev} className="p-2.5 rounded-xl border border-zinc-800/60 hover:bg-zinc-800/50 transition-all">
            <ChevronLeft className="w-5 h-5 text-zinc-500" />
          </button>
          <div className="text-center">
            <h2 className="text-3xl font-black tracking-tight text-[#EDEDED]">{MONTHS[month]}</h2>
            <p className="text-xs text-[#8A8F98] font-medium tracking-widest uppercase">{year}</p>
          </div>
          <button onClick={handleNext} className="p-2.5 rounded-xl border border-zinc-800/60 hover:bg-zinc-800/50 transition-all">
            <ChevronRight className="w-5 h-5 text-zinc-500" />
          </button>
        </div>

        {/* ═══════════════════════════════════════════
            MOBILE LAYOUT — Cards empilhados
        ═══════════════════════════════════════════ */}
        <div className="lg:hidden space-y-4">
          {habits.length > 0 ? (
            <>
              {/* Chart + Progress */}
              <Card className="border-zinc-800/60 bg-[#111217] overflow-hidden">
                <div className="flex items-center justify-between px-4 pt-3 pb-1">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#8A8F98]">Performance</p>
                  <p className="text-[11px] text-[#8A8F98] tabular-nums">Dia {daysElapsed} de {daysInMonth}</p>
                </div>
                <div className="px-2">
                  <PerformanceChart completionsMap={completionsMap} habits={habits} daysInMonth={daysInMonth} daysElapsed={daysElapsed} year={year} month={month} />
                </div>
                {/* Monthly Progress */}
                <div className="px-4 py-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-[#8A8F98] uppercase tracking-wider">Progresso do Mês</span>
                    <span className={cn(
                      "text-[12px] font-bold tabular-nums",
                      monthlyProgress.pct >= 100 ? "text-green-400" : monthlyProgress.pct >= 60 ? "text-primary-400" : "text-[#8A8F98]"
                    )}>
                      {Number.isInteger(monthlyProgress.actual) ? monthlyProgress.actual : monthlyProgress.actual.toFixed(1)}/{monthlyProgress.goal} · {monthlyProgress.pct}%
                    </span>
                  </div>
                  <div className="w-full h-[6px] rounded-full bg-[#1A1B21] overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        monthlyProgress.pct >= 100 ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.3)]" : "bg-primary-500 shadow-[0_0_8px_var(--glow-primary)]"
                      )}
                      style={{ width: `${Math.min(monthlyProgress.pct, 100)}%` }}
                    />
                  </div>
                </div>
                {/* Weekly Summary compact */}
                <div className="px-4 pb-3 flex gap-2">
                  {weeks.map((week, wi) => (
                    <div key={wi} className={cn(
                      "flex-1 text-center py-1.5 rounded-lg",
                      WEEK_BG[wi] === "bg-transparent" ? "bg-[#16171C]" : WEEK_BG[wi]
                    )}>
                      <span className="text-[9px] font-bold text-[#3A3E48] uppercase block">S{wi + 1}</span>
                      {weeklySummary[wi] && weeklySummary[wi].possible > 0 ? (
                        <span className={cn(
                          "text-[12px] font-bold tabular-nums",
                          weeklySummary[wi].pct >= 80 ? "text-primary-400" : weeklySummary[wi].pct >= 50 ? "text-[#8A8F98]" : "text-[#4A4E57]"
                        )}>
                          {weeklySummary[wi].pct}%
                        </span>
                      ) : (
                        <span className="text-[12px] text-[#2A2D36]">—</span>
                      )}
                    </div>
                  ))}
                </div>
              </Card>

              {/* Habit Cards */}
              {habits.map((habit) => {
                const count = habitCounts.get(habit.id) || 0;
                const pct = habit.monthlyGoal > 0 ? Math.round((count / habit.monthlyGoal) * 100) : 0;

                return (
                  <Card key={habit.id} className="border-zinc-800/60 bg-[#111217] overflow-hidden">
                    {/* Habit header */}
                    <div className="flex items-center justify-between px-4 py-3">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-base flex-shrink-0">{habit.icon}</span>
                        <span className="text-[13px] font-semibold text-[#EDEDED] truncate">{habit.name}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className={cn(
                          "text-[12px] font-bold tabular-nums",
                          pct >= 100 ? "text-green-400" : pct >= 60 ? "text-primary-400" : "text-[#8A8F98]"
                        )}>
                          {pct}%
                        </span>
                        <div className="w-12 h-[4px] rounded-full bg-[#1A1B21] overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-500",
                              pct >= 100 ? "bg-green-500" : "bg-primary-500"
                            )}
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Days grid — 7 columns like a calendar */}
                    <div className="px-3 pb-3">
                      {weeks.map((week, wi) => (
                        <div key={wi} className={cn(
                          "grid grid-cols-7 gap-1",
                          wi > 0 && "mt-1"
                        )}>
                          {week.map((day) => {
                            const done = isDone(habit.id, day);
                            const partial = isPartial(habit.id, day);
                            const dayCount = getCount(habit.id, day);
                            const freq = habit.dailyFrequency ?? 1;
                            const isToday = isCurrentMonth && day === today.getDate();
                            const isFuture = isCurrentMonth && day > today.getDate();

                            return (
                              <button
                                key={day}
                                onClick={() => !isFuture && handleToggle(habit.id, day)}
                                disabled={isFuture}
                                className={cn(
                                  "w-full aspect-square rounded-lg flex flex-col items-center justify-center transition-all duration-200 relative",
                                  done && !isToday && "bg-gradient-to-br from-primary-400 to-primary-600 ring-1 ring-primary-400/30 shadow-[0_0_6px_var(--neon-red-soft)]",
                                  done && isToday && "bg-gradient-to-br from-primary-400 to-primary-600 ring-[1.5px] ring-primary-300/60 shadow-[0_0_10px_var(--neon-red)]",
                                  partial && !isToday && "bg-primary-500/20 ring-1 ring-primary-500/40",
                                  partial && isToday && "bg-primary-500/20 ring-[1.5px] ring-primary-400/60",
                                  !done && !partial && isToday && "bg-primary-950/20 ring-[1.5px] ring-primary-500/50",
                                  !done && !partial && !isToday && !isFuture && "bg-[#17181E] ring-1 ring-[#2A2D36] active:ring-[#3A3E48] active:bg-[#1E1F26]",
                                  isFuture && "bg-[#111217] ring-1 ring-[#1A1D24] opacity-40",
                                )}
                              >
                                <span className={cn(
                                  "text-[10px] tabular-nums font-semibold leading-none",
                                  done ? "text-white/80" : isToday ? "text-primary-400" : "text-[#4A4E57]"
                                )}>
                                  {day}
                                </span>
                                {done && (
                                  <Check className="w-3.5 h-3.5 text-white mt-0.5" strokeWidth={3} />
                                )}
                                {partial && (
                                  <span className="text-[9px] font-bold text-primary-300 mt-0.5">{dayCount}/{freq}</span>
                                )}
                              </button>
                            );
                          })}
                          {/* Fill empty cells for incomplete last week */}
                          {week.length < 7 && Array.from({ length: 7 - week.length }).map((_, i) => (
                            <div key={`empty-${i}`} />
                          ))}
                        </div>
                      ))}
                    </div>
                  </Card>
                );
              })}

              {/* Manage habits button */}
              <button
                onClick={() => setHabitModalOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-zinc-800/60 bg-[#111217] text-[13px] font-semibold text-[#8A8F98] hover:text-primary-400 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Gerenciar Hábitos
              </button>
            </>
          ) : (
            <Card className="border-zinc-800/60 bg-[#111217] overflow-hidden">
              <div className="p-10 text-center">
                <Target className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
                <p className="text-[#8A8F98] mb-1 font-medium">Nenhum hábito ainda.</p>
                <p className="text-zinc-600 text-sm">Adicione hábitos para começar a acompanhar!</p>
              </div>
              <div className="px-4 py-3 border-t border-zinc-800/30">
                <button
                  onClick={() => setHabitModalOpen(true)}
                  className="flex items-center gap-2 text-[12px] font-semibold text-[#8A8F98] hover:text-primary-400 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Gerenciar Hábitos
                </button>
              </div>
            </Card>
          )}
        </div>

        {/* ═══════════════════════════════════════════
            DESKTOP LAYOUT — Tabela horizontal
        ═══════════════════════════════════════════ */}
        <Card className="hidden lg:block border-zinc-800/60 bg-[#111217] overflow-hidden">
          {habits.length > 0 ? (
            <div className="overflow-x-auto scrollbar-hide">
              <div style={{ minWidth: "720px" }}>

                {/* ── CHART (aligned with table columns) ── */}
                <div className="flex items-center justify-between px-4 pt-3 pb-1">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#8A8F98]">Performance</p>
                  <p className="text-[11px] text-[#8A8F98] tabular-nums">Dia {daysElapsed} de {daysInMonth}</p>
                </div>
                <div className="flex">
                  <div className="w-[160px] flex-shrink-0" />
                  <div className="flex-1 overflow-visible">
                    <PerformanceChart completionsMap={completionsMap} habits={habits} daysInMonth={daysInMonth} daysElapsed={daysElapsed} year={year} month={month} />
                  </div>
                  <div className="w-[56px] flex-shrink-0" />
                </div>
                {/* ── MONTHLY PROGRESS BAR ── */}
                <div className="px-4 py-3 border-b border-zinc-800/30">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-[#8A8F98] uppercase tracking-wider">Progresso do Mês</span>
                    <span className={cn(
                      "text-[12px] font-bold tabular-nums",
                      monthlyProgress.pct >= 100 ? "text-green-400" : monthlyProgress.pct >= 60 ? "text-primary-400" : "text-[#8A8F98]"
                    )}>
                      {Number.isInteger(monthlyProgress.actual) ? monthlyProgress.actual : monthlyProgress.actual.toFixed(1)}/{monthlyProgress.goal} · {monthlyProgress.pct}%
                    </span>
                  </div>
                  <div className="w-full h-[6px] rounded-full bg-[#1A1B21] overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        monthlyProgress.pct >= 100 ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.3)]" : "bg-primary-500 shadow-[0_0_8px_var(--glow-primary)]"
                      )}
                      style={{ width: `${Math.min(monthlyProgress.pct, 100)}%` }}
                    />
                  </div>
                </div>

                {/* ── ROW 1: Week labels ── */}
                <div className="flex border-b border-zinc-800/30">
                  <div className="w-[160px] flex-shrink-0" />
                  <div className="flex-1 flex">
                    {weeks.map((week, wi) => (
                      <div
                        key={wi}
                        className={cn("py-1.5 text-center", WEEK_BG[wi])}
                        style={{ flex: week.length }}
                      >
                        <span className="text-[9px] font-bold text-[#3A3E48] uppercase tracking-wider">
                          Semana {wi + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="w-[56px] flex-shrink-0" />
                </div>

                {/* ── ROW 2: Day numbers ── */}
                <div className="flex border-b border-zinc-800/40">
                  <div className="w-[160px] flex-shrink-0 px-3 flex items-center">
                    <span className="text-[9px] font-semibold text-[#3A3E48] uppercase">Hábito</span>
                  </div>
                  <div className="flex-1 flex">
                    {weeks.map((week, wi) => (
                      <div
                        key={wi}
                        className={cn("flex items-center py-1.5", WEEK_BG[wi])}
                        style={{ flex: week.length }}
                      >
                        {week.map((day) => (
                          <div key={day} className="flex-1 flex justify-center">
                            <span
                              className={cn(
                                "text-[8px] tabular-nums font-semibold",
                                isCurrentMonth && day === today.getDate() ? "text-primary-400" : "text-[#3A3E48]"
                              )}
                            >
                              {day}
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="w-[56px] flex-shrink-0 flex items-center justify-center">
                    <span className="text-[9px] font-semibold text-[#3A3E48] uppercase">%</span>
                  </div>
                </div>

                {/* ── HABIT ROWS ── */}
                {habits.map((habit, hi) => {
                  const count = habitCounts.get(habit.id) || 0;
                  const pct = habit.monthlyGoal > 0 ? Math.round((count / habit.monthlyGoal) * 100) : 0;

                  return (
                    <div
                      key={habit.id}
                      className={cn(
                        "flex items-center",
                        hi < habits.length - 1 && "border-b border-zinc-800/20"
                      )}
                    >
                      {/* Habit name */}
                      <div className="w-[160px] flex-shrink-0 px-3 py-2 flex items-center gap-1.5 min-w-0">
                        <span className="text-sm flex-shrink-0">{habit.icon}</span>
                        <span className="text-[11px] font-medium text-[#EDEDED] truncate">{habit.name}</span>
                      </div>

                      {/* Circles — same gap everywhere */}
                      <div className="flex-1 flex">
                        {weeks.map((week, wi) => (
                          <div
                            key={wi}
                            className={cn("flex items-center py-1.5", WEEK_BG[wi])}
                            style={{ flex: week.length }}
                          >
                            {week.map((day) => {
                              const done = isDone(habit.id, day);
                              const partial = isPartial(habit.id, day);
                              const dayCount = getCount(habit.id, day);
                              const freq = habit.dailyFrequency ?? 1;
                              const isToday = isCurrentMonth && day === today.getDate();
                              const isFuture = isCurrentMonth && day > today.getDate();

                              return (
                                <div key={day} className="flex-1 flex justify-center">
                                  <button
                                    onClick={() => !isFuture && handleToggle(habit.id, day)}
                                    disabled={isFuture}
                                    title={freq > 1 ? `Dia ${day} (${dayCount}/${freq})` : `Dia ${day}`}
                                    className={cn(
                                      "w-[18px] h-[18px] rounded-full flex items-center justify-center transition-all duration-200",
                                      done && !isToday && "bg-gradient-to-br from-primary-400 to-primary-600 ring-[1px] ring-primary-400/30 shadow-[0_0_6px_var(--neon-red-soft)]",
                                      done && isToday && "bg-gradient-to-br from-primary-400 to-primary-600 ring-[1.5px] ring-primary-300/60 shadow-[0_0_10px_var(--neon-red)]",
                                      partial && !isToday && "bg-primary-500/30 ring-[1px] ring-primary-500/40",
                                      partial && isToday && "bg-primary-500/30 ring-[1.5px] ring-primary-400/60",
                                      !done && !partial && isToday && "bg-primary-950/20 ring-[1.5px] ring-primary-500/50",
                                      !done && !partial && !isToday && !isFuture && "bg-[#17181E] ring-[1px] ring-[#2A2D36] hover:ring-[#3A3E48] hover:bg-[#1E1F26]",
                                      isFuture && "bg-[#111217] ring-[1px] ring-[#1A1D24] cursor-not-allowed",
                                    )}
                                  >
                                    {done && (
                                      <Check className="w-[9px] h-[9px] text-white" strokeWidth={3} />
                                    )}
                                    {partial && (
                                      <span className="text-[7px] font-bold text-primary-300">{dayCount}</span>
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>

                      {/* Progress */}
                      <div className="w-[56px] flex-shrink-0 px-2 py-2 flex flex-col items-center gap-1">
                        <span className={cn(
                          "text-[10px] font-bold tabular-nums",
                          pct >= 100 ? "text-green-400" : pct >= 60 ? "text-primary-400" : "text-[#8A8F98]"
                        )}>
                          {pct}%
                        </span>
                        <div className="w-full h-[3px] rounded-full bg-[#1A1B21] overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all duration-500",
                              pct >= 100 ? "bg-green-500" : "bg-primary-500"
                            )}
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* ── WEEKLY SUMMARY ── */}
                <div className="flex items-center border-t border-zinc-800/40">
                  <div className="w-[160px] flex-shrink-0 px-3 py-2.5">
                    <span className="text-[9px] font-bold text-[#3A3E48] uppercase tracking-wider">Resumo</span>
                  </div>
                  <div className="flex-1 flex">
                    {weeks.map((week, wi) => (
                      <div
                        key={wi}
                        className={cn("py-2.5 text-center", WEEK_BG[wi])}
                        style={{ flex: week.length }}
                      >
                        {weeklySummary[wi] && weeklySummary[wi].possible > 0 ? (
                          <span className={cn(
                            "text-[11px] font-bold tabular-nums",
                            weeklySummary[wi].pct >= 80 ? "text-primary-400" : weeklySummary[wi].pct >= 50 ? "text-[#8A8F98]" : "text-[#4A4E57]"
                          )}>
                            {weeklySummary[wi].pct}%
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#2A2D36]">—</span>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="w-[56px] flex-shrink-0" />
                </div>
              </div>
            </div>
          ) : (
            <div className="p-10 text-center">
              <Target className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
              <p className="text-[#8A8F98] mb-1 font-medium">Nenhum hábito ainda.</p>
              <p className="text-zinc-600 text-sm">Adicione hábitos para começar a acompanhar!</p>
            </div>
          )}

          {/* Add habit button */}
          <div className="px-4 py-3 border-t border-zinc-800/30">
            <button
              onClick={() => setHabitModalOpen(true)}
              className="flex items-center gap-2 text-[12px] font-semibold text-[#8A8F98] hover:text-primary-400 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Gerenciar Hábitos
            </button>
          </div>
        </Card>
      </main>

      {/* Habit modal */}
      <HabitManagementModal
        isOpen={habitModalOpen}
        onClose={() => setHabitModalOpen(false)}
        onSuccess={loadData}
      />
    </>
  );
}
