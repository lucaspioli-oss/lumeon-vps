"use client";

import { useEffect, useState, useCallback, useMemo, useTransition, useRef, useId, Fragment, memo } from "react";
import { useTranslations } from "next-intl";
import { Header } from "@/components/layout/header";
import { Card } from "@/components/ui/card";
import { ToastContainer } from "@/components/ui/toast";
import { CheckInPromptModal } from "@/components/ui/check-in-prompt-modal";
import { HabitManagementModal } from "@/components/habits/habit-management-modal";
import { cn } from "@/lib/utils";
import { REWARDS } from "@/lib/constants";
import { emitLevelUp, emitBadgeUnlock } from "@/lib/badge-events";
import { useRewardSound } from "@/lib/hooks/use-reward-sound";
import { useCachedFetch } from "@/hooks/use-cached-fetch";
import { ChevronLeft, ChevronRight, Target, Plus, Check, Trophy, Zap, Activity, GripVertical, Sparkles, Star, TrendingUp, TrendingDown } from "lucide-react";
import { SortableList } from "@/components/ui/sortable-list";
import { AiInsightCard } from "@/components/ui/ai-insight-card";
import { MonthAiModal } from "@/components/habits/month-ai-modal";
import type { Habit, Completion, Toast, UserStats } from "@/types";

// ═══════════════════════════════════════════
// PERFORMANCE CHART (Futuristic Neon)
// ═══════════════════════════════════════════
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return pts.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(" ");
  const tension = 0.3;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, pts.length - 1)];
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

const PerformanceChart = memo(function PerformanceChart({
  completionsMap, habits, daysInMonth, daysElapsed, year, month,
  prevDailyCounts, todayDay, todayLabel, formatTooltip,
}: {
  completionsMap: Map<string, number>; habits: Habit[]; daysInMonth: number;
  daysElapsed: number; year: number; month: number;
  prevDailyCounts?: number[];
  todayDay?: number;
  todayLabel: string;
  formatTooltip: (day: number, value: string, total: number, pct: number) => string;
}) {
  const uid = useId().replace(/:/g, "");
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (habits.length === 0) return null;
  const maxHabits = habits.length;
  const PL = 30;
  const W = 1000;
  const PT = 14, PB = 22;
  const H = PT + 132 + PB;
  const cH = H - PT - PB;
  const DRAW_DUR = "1.8s";
  const pathLen = 1500;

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

  const pts: { x: number; y: number; val: number; day: number }[] = [];
  dailyCounts.forEach((v, i) => {
    if (v === null) return;
    pts.push({
      x: PL + (i / Math.max(daysInMonth - 1, 1)) * (W - PL),
      y: PT + cH - (v / maxHabits) * cH,
      val: v,
      day: i + 1,
    });
  });
  if (pts.length === 0) return null;

  // Ghost line from previous month
  const ghostPts: { x: number; y: number }[] = [];
  if (prevDailyCounts && prevDailyCounts.length > 0) {
    const len = Math.min(prevDailyCounts.length, daysInMonth);
    for (let i = 0; i < len; i++) {
      ghostPts.push({
        x: PL + (i / Math.max(daysInMonth - 1, 1)) * (W - PL),
        y: PT + cH - (prevDailyCounts[i] / maxHabits) * cH,
      });
    }
  }
  const ghostPath = ghostPts.length >= 2 ? smoothPath(ghostPts) : null;

  const curvePath = smoothPath(pts);
  const baseline = PT + cH;
  const areaPath = `${curvePath} L ${pts[pts.length - 1].x} ${baseline} L ${pts[0].x} ${baseline} Z`;
  const yG = maxHabits <= 4 ? Array.from({ length: maxHabits + 1 }, (_, i) => i) : [0, Math.floor(maxHabits / 2), maxHabits];
  const vLines = Array.from({ length: daysInMonth }, (_, i) => i + 1).filter(d => d === 1 || d % 7 === 0 || d === daysInMonth);
  const dayToX = (d: number) => PL + ((d - 1) / Math.max(daysInMonth - 1, 1)) * (W - PL);
  const todayX = todayDay ? dayToX(todayDay) : null;
  const id = (name: string) => `${uid}${name}`;

  const handlePointer = (clientX: number, svg: SVGSVGElement) => {
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * W;
    let nearest = 0;
    let minDist = Infinity;
    pts.forEach((p, i) => {
      const dist = Math.abs(p.x - svgX);
      if (dist < minDist) { minDist = dist; nearest = i; }
    });
    setActiveIdx(nearest);
  };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto"
      preserveAspectRatio="xMidYMid meet"
      onMouseMove={(e) => handlePointer(e.clientX, e.currentTarget)}
      onMouseLeave={() => setActiveIdx(null)}
      onTouchStart={(e) => handlePointer(e.touches[0].clientX, e.currentTarget)}
      onTouchEnd={() => setTimeout(() => setActiveIdx(null), 1500)}
    >
      <defs>
        <linearGradient id={id("lg")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="rgb(var(--neon-blue))" />
          <stop offset="50%" stopColor="rgb(var(--primary-500))" />
          <stop offset="100%" stopColor="rgb(var(--neon-magenta))" />
        </linearGradient>
        <linearGradient id={id("glg")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="rgb(var(--neon-blue))" />
          <stop offset="40%" stopColor="rgb(var(--primary-500))" />
          <stop offset="100%" stopColor="rgb(var(--neon-magenta))" />
        </linearGradient>
        <linearGradient id={id("ag")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgb(var(--primary-500))" stopOpacity="0.30" />
          <stop offset="50%" stopColor="rgb(var(--neon-blue))" stopOpacity="0.10" />
          <stop offset="100%" stopColor="rgb(var(--surface-base))" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id("as")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="rgb(var(--neon-blue))" stopOpacity="0.15" />
          <stop offset="50%" stopColor="rgb(var(--primary-500))" stopOpacity="0.22" />
          <stop offset="100%" stopColor="rgb(var(--neon-magenta))" stopOpacity="0.10" />
        </linearGradient>
        <filter id={id("gf")} x="-10%" y="-30%" width="120%" height="160%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id={id("df")} x="-150%" y="-150%" width="400%" height="400%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <radialGradient id={id("pg")}>
          <stop offset="0%" stopColor="rgb(var(--neon-blue))" stopOpacity="0.6" />
          <stop offset="100%" stopColor="rgb(var(--neon-blue))" stopOpacity="0" />
        </radialGradient>
        <clipPath id={id("ac")}>
          <rect x={PL} y="0" width={W} height={H}>
            <animate attributeName="width" from="0" to={W} dur={DRAW_DUR} fill="freeze" calcMode="spline" keySplines="0.4 0 0.2 1" keyTimes="0;1" />
          </rect>
        </clipPath>
      </defs>

      {/* Grid */}
      {yG.map((v) => { const y = PT + cH - (v / maxHabits) * cH; return (
        <g key={`h${v}`}>
          <line x1={PL} y1={y} x2={W} y2={y} stroke="#1E293B" strokeWidth="0.6" opacity="0.5" />
          <text x={PL - 6} y={y + 4} fill="#475569" fontSize="10" fontFamily="system-ui" textAnchor="end">{v}</text>
        </g>
      ); })}
      {vLines.map(d => {
        const x = dayToX(d);
        return (
          <g key={`v${d}`}>
            <line x1={x} y1={PT} x2={x} y2={baseline} stroke="#1E293B" strokeWidth="0.4" strokeDasharray="3 6" opacity="0.35" />
            <text x={x} y={baseline + 14} fill="#475569" fontSize="9" fontFamily="system-ui" textAnchor="middle">{d}</text>
          </g>
        );
      })}

      {/* ── Ghost line (previous month) ── */}
      {ghostPath && (
        <path d={ghostPath} fill="none" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="6 4" opacity="0.45" strokeLinecap="round" />
      )}

      {/* ── Today marker ── */}
      {todayX !== null && (
        <g>
          <line x1={todayX} y1={PT - 2} x2={todayX} y2={baseline} stroke="rgb(var(--primary-500))" strokeWidth="1" opacity="0.35" strokeDasharray="4 3" />
          <rect x={todayX - 16} y={PT - 12} width={32} height={11} rx={3} fill="rgb(var(--primary-500))" fillOpacity="0.15" stroke="rgb(var(--primary-500))" strokeWidth="0.5" strokeOpacity="0.3" />
          <text x={todayX} y={PT - 4} fill="rgb(var(--primary-500))" fontSize="7" fontWeight="bold" textAnchor="middle" fontFamily="system-ui" opacity="0.7">{todayLabel}</text>
        </g>
      )}

      {/* ── Area fill (revealed left→right) ── */}
      <g clipPath={`url(#${id("ac")})`}>
        <path d={areaPath} fill={`url(#${id("ag")})`} />
        <path d={areaPath} fill={`url(#${id("as")})`} opacity="0.5" />
      </g>

      {/* ── Glow layer ── */}
      <path d={curvePath} fill="none" stroke={`url(#${id("glg")})`} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" opacity="0.25" filter={`url(#${id("gf")})`} strokeDasharray={pathLen} strokeDashoffset={pathLen}>
        <animate attributeName="stroke-dashoffset" from={pathLen} to="0" dur={DRAW_DUR} fill="freeze" calcMode="spline" keySplines="0.4 0 0.2 1" keyTimes="0;1" />
      </path>

      {/* ── Main curve line ── */}
      <path d={curvePath} fill="none" stroke={`url(#${id("lg")})`} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={pathLen} strokeDashoffset={pathLen}>
        <animate attributeName="stroke-dashoffset" from={pathLen} to="0" dur={DRAW_DUR} fill="freeze" calcMode="spline" keySplines="0.4 0 0.2 1" keyTimes="0;1" />
      </path>

      {/* ── Data points (sequential) ── */}
      {pts.map((p, i) => {
        const isLast = i === pts.length - 1;
        const t = pts.length > 1 ? i / (pts.length - 1) : 0;
        const dotDelay = (t * 1.8).toFixed(2);
        const dotColor = t < 0.5
          ? `rgb(${Math.round(t * 2 * 139)}, ${Math.round(229 - t * 2 * 137)}, ${Math.round(255 - t * 2 * 9)})`
          : `rgb(${Math.round(139 + (t - 0.5) * 2 * 116)}, ${Math.round(92 - (t - 0.5) * 2 * 46)}, ${Math.round(246 - (t - 0.5) * 2 * 87)})`;
        return (
          <g key={i} opacity="0">
            <animate attributeName="opacity" from="0" to="1" dur="0.3s" begin={`${dotDelay}s`} fill="freeze" />
            {isLast && (
              <circle cx={p.x} cy={p.y} r="14" fill={`url(#${id("pg")})`} opacity="0.5">
                <animate attributeName="r" values="10;18;10" dur="2.5s" begin={`${dotDelay}s`} repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.5;0.15;0.5" dur="2.5s" begin={`${dotDelay}s`} repeatCount="indefinite" />
              </circle>
            )}
            <circle cx={p.x} cy={p.y} r={isLast ? 5 : 3} fill={dotColor} filter={isLast ? `url(#${id("df")})` : undefined} />
            {isLast && <circle cx={p.x} cy={p.y} r="8" fill="none" stroke="rgb(var(--neon-blue))" strokeWidth="1" opacity="0.35" />}
          </g>
        );
      })}

      {/* ── Tooltip (on hover/touch) ── */}
      {activeIdx !== null && (() => {
        const p = pts[activeIdx];
        const pct = Math.round((p.val / maxHabits) * 100);
        const txt = formatTooltip(p.day, Number.isInteger(p.val) ? String(p.val) : p.val.toFixed(1), maxHabits, pct);
        const tw = 140;
        const tx = Math.max(PL, Math.min(p.x - tw / 2, W - tw));
        const above = p.y > PT + 50;
        const ty = above ? p.y - 40 : p.y + 18;
        return (
          <g>
            <line x1={p.x} y1={PT} x2={p.x} y2={baseline} stroke="rgb(var(--primary-500))" strokeWidth="0.8" opacity="0.4" strokeDasharray="3 3" />
            <circle cx={p.x} cy={p.y} r="6" fill="none" stroke="rgb(var(--neon-blue))" strokeWidth="1.2" opacity="0.6" />
            <rect x={tx} y={ty} width={tw} height={24} rx={6} fill="#0F172A" fillOpacity="0.95" stroke="rgb(var(--primary-500))" strokeWidth="0.7" strokeOpacity="0.5" />
            <text x={tx + tw / 2} y={ty + 16} fill="#EDEDED" fontSize="10" fontWeight="600" textAnchor="middle" fontFamily="system-ui">{txt}</text>
          </g>
        );
      })()}

      {/* ── Last value label ── */}
      {activeIdx === null && pts.length > 0 && (() => {
        const last = pts[pts.length - 1];
        const label = Number.isInteger(last.val) ? `${last.val}/${maxHabits}` : `${last.val.toFixed(1)}/${maxHabits}`;
        const lx = Math.max(PL + 24, Math.min(last.x, W - 30));
        const lastDelay = ((pts.length > 1 ? 1 : 0) * 1.8 + 0.1).toFixed(2);
        return (
          <g opacity="0">
            <animate attributeName="opacity" from="0" to="1" dur="0.4s" begin={`${lastDelay}s`} fill="freeze" />
            <rect x={lx - 26} y={Math.max(last.y - 28, PT - 6)} width={52} height={18} rx={5} fill="#0F172A" fillOpacity="0.9" stroke="rgb(var(--primary-500))" strokeWidth="0.6" strokeOpacity="0.5" />
            <text x={lx} y={Math.max(last.y - 15, PT + 7)} fill="rgb(var(--neon-blue))" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="system-ui">{label}</text>
          </g>
        );
      })()}
    </svg>
  );
});

// ═══════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════
// Day-of-week labels are localized inside the component (see dowLabels).
// getDay() indexing: 0=Sun,1=Mon,...,6=Sat

function getWeeks(year: number, month: number): number[][] {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDow = new Date(year, month, 1).getDay(); // 0=Sun
  const startOffset = firstDow === 0 ? 6 : firstDow - 1; // Mon=0

  const weeks: number[][] = [];
  let day = 1;

  // First week: from first day of month to Sunday
  const firstWeekSize = 7 - startOffset;
  const w1: number[] = [];
  for (let i = 0; i < firstWeekSize && day <= daysInMonth; i++) w1.push(day++);
  weeks.push(w1);

  // Remaining weeks (Mon-Sun)
  while (day <= daysInMonth) {
    const w: number[] = [];
    for (let i = 0; i < 7 && day <= daysInMonth; i++) w.push(day++);
    weeks.push(w);
  }

  return weeks;
}

const WEEK_BG = [
  "bg-transparent",
  "bg-zinc-50/50 dark:bg-[#13141a]",
  "bg-transparent",
  "bg-zinc-50/50 dark:bg-[#13141a]",
  "bg-transparent",
];

// ═══════════════════════════════════════════
// Main
// ═══════════════════════════════════════════
export default function MonthPage() {
  const t = useTranslations("dashboard");
  const tData = useTranslations("data");
  const dowLabels = useMemo(
    () => [
      t("month.dowSun"),
      t("month.dowMon"),
      t("month.dowTue"),
      t("month.dowWed"),
      t("month.dowThu"),
      t("month.dowFri"),
      t("month.dowSat"),
    ],
    [t]
  );
  const { playRewardSound } = useRewardSound();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<Completion[]>([]);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [userImage, setUserImage] = useState<string | null>(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dayStatus, setDayStatus] = useState<string>("pending");
  const [showCheckInPrompt, setShowCheckInPrompt] = useState(false);
  const [prevCompletions, setPrevCompletions] = useState<Completion[]>([]);
  const [aiAnalysis, setAiAnalysis] = useState<unknown>(null);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  // Refs para estabilizar handleToggle (evita re-render em cascata de todos os habit cards)
  const completionsMapRef = useRef<Map<string, number>>(new Map());
  const habitFreqMapRef = useRef<Map<string, number>>(new Map());
  const isCurrentMonthRef = useRef(false);
  const dayStatusRef = useRef("pending");
  const todayRef = useRef(new Date());

  // SWR cached fetches for shared endpoints
  const { data: cachedStats } = useCachedFetch<UserStats>("/api/stats");
  const { data: cachedProfile } = useCachedFetch<{name: string; image: string | null} | null>("/api/profile");
  const { data: cachedHabits } = useCachedFetch<Habit[]>("/api/habits");

  const addToast = useCallback((message: string, xp?: number, coins?: number) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type: "success", xp, coins }]);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addErrorToast = useCallback((message: string) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type: "error" }]);
  }, []);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

  const loadData = useCallback(async () => {
    try {
      const prevM = month === 0 ? 11 : month - 1;
      const prevY = month === 0 ? year - 1 : year;
      const [cR, dR, prevR] = await Promise.all([
        fetch(`/api/completions?year=${year}&month=${month}`),
        fetch("/api/day"),
        fetch(`/api/completions?year=${prevY}&month=${prevM}`),
      ]);
      const completionsData = await cR.json();
      setCompletions(completionsData);
      const dayData = await dR.json();
      setDayStatus(dayData.status || "pending");
      setPrevCompletions(await prevR.json());

      const next = new Set<string>();
      completionsData.forEach((c: Completion) => {
        const freq = habitFreqMapRef.current.get(c.habitId) ?? 1;
        if ((c.count ?? 1) >= freq) {
          next.add(`${c.habitId}-${c.date}`);
        }
      });
      descendingRef.current = next;
    } catch (e) { console.error(e); } finally { setLoading(false); }
  }, [year, month]);

  useEffect(() => { loadData(); }, [loadData]);

  // Sync SWR cached data into local state
  useEffect(() => { if (cachedStats) setStats(cachedStats); }, [cachedStats]);
  useEffect(() => {
    if (cachedProfile) {
      setUserName(cachedProfile.name || null);
      setUserImage(cachedProfile.image || null);
    }
  }, [cachedProfile]);
  useEffect(() => { if (cachedHabits) setHabits(cachedHabits); }, [cachedHabits]);

  const completionsMap = useMemo(() => {
    const m = new Map<string, number>();
    completions.forEach((c) => m.set(`${c.habitId}-${c.date}`, c.count ?? 1));
    return m;
  }, [completions]);

  // Map id→freq para evitar habits.find() linear (chamado centenas de vezes)
  const habitFreqMap = useMemo(() => {
    const m = new Map<string, number>();
    habits.forEach(h => m.set(h.id, h.dailyFrequency ?? 1));
    return m;
  }, [habits]);

  // Prefixo de data memoizado (reconstruído só quando mês muda)
  const datePrefix = useMemo(() => `${year}-${String(month + 1).padStart(2, "0")}`, [year, month]);

  // Sincronizar refs com valores atuais
  completionsMapRef.current = completionsMap;
  habitFreqMapRef.current = habitFreqMap;
  isCurrentMonthRef.current = isCurrentMonth;
  dayStatusRef.current = dayStatus;
  todayRef.current = today;

  const weeks = useMemo(() => getWeeks(year, month), [year, month]);
  // Track direction for ping-pong: keys in the set are "descending" (will undo on next click)
  // Initialized in loadData, managed by handleToggle during interactions
  const descendingRef = useRef<Set<string>>(new Set());

  const handlePrev = useCallback(() => { startTransition(() => setCurrentDate(new Date(year, month - 1, 1))); }, [year, month]);
  const handleNext = useCallback(() => { startTransition(() => setCurrentDate(new Date(year, month + 1, 1))); }, [year, month]);

  const handleCheckInFromPrompt = useCallback(async () => {
    setShowCheckInPrompt(false);
    try {
      const res = await fetch("/api/day/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      setDayStatus("active");
      playRewardSound();
      addToast(data.timeMessage || t("month.dayStartedToast"));
    } catch (error) {
      console.error("Error checking in:", error);
    }
  }, [playRewardSound, addToast, t]);

  const handleReorderHabits = useCallback((reordered: Habit[]) => {
    setHabits(reordered);
    const items = reordered.map((h, i) => ({ id: h.id, position: i }));
    fetch("/api/habits/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    }).catch(console.error);
  }, []);

  const handleToggle = useCallback(async (habitId: string, day: number) => {
    const date = `${datePrefix}-${String(day).padStart(2, "0")}`;

    // Se é hoje e o dia está pendente, exigir check-in (exceto medicamentos)
    const isToggleToday = isCurrentMonthRef.current && day === todayRef.current.getDate();
    const habit = habits.find(h => h.id === habitId);
    const isMedicine = habit?.category === "medicine";
    if (isToggleToday && dayStatusRef.current === "pending" && !isMedicine) {
      setShowCheckInPrompt(true);
      return;
    }

    const key = `${habitId}-${date}`;
    const freq = habitFreqMapRef.current.get(habitId) ?? 1;
    const currentCount = completionsMapRef.current.get(key) ?? 0;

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

    // Seta o count ABSOLUTO de um hábito/dia no estado local. Usado no update
    // otimista (newCount) e no rollback (currentCount) — restaura exatamente o
    // que havia antes, sem depender de refetch (que falharia offline).
    const setLocalCount = (count: number) => {
      if (count <= 0) {
        setCompletions(prev => prev.filter(c => !(c.habitId === habitId && c.date === date)));
      } else if (completionsMapRef.current.has(key)) {
        setCompletions(prev => prev.map(c =>
          c.habitId === habitId && c.date === date ? { ...c, count } : c
        ));
      } else {
        setCompletions(prev => [...prev, { id: `t-${Date.now()}`, habitId, date, count, createdAt: new Date() }]);
      }
    };

    // Reverte otimista + direção do ping-pong — a tela NUNCA pode ficar marcada
    // sem confirmação do servidor (usuários perdiam streak achando que salvaram).
    const rollback = () => {
      setLocalCount(currentCount);
      if (freq > 1) {
        if (isDescending) descendingRef.current.add(key);
        else descendingRef.current.delete(key);
      }
    };

    setLocalCount(newCount);

    try {
      const res = await fetch("/api/completions/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId, date, action }),
        keepalive: true, // completa o envio mesmo se o usuário fechar a aba logo após marcar
      });
      const data = await res.json().catch(() => null);

      // Se a API retornou erro de check-in, reverter update otimista e mostrar modal
      if (data?.error === "CHECK_IN_REQUIRED") {
        rollback();
        setShowCheckInPrompt(true);
        dayStatusRef.current = "pending";
        setDayStatus("pending");
        loadData();
        return;
      }

      if (!res.ok || !data) {
        rollback();
        addErrorToast(t("month.toggleFailedToast"));
        return;
      }

      if (data.completed) {
        if (data.xp > 0) {
          playRewardSound();
          addToast(t("month.habitCompletedToast"), data.xp, data.coins);
        }

        if (data.leveledUp) {
          emitLevelUp(data.newLevel, data.newTitle);
        }
      }
      if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);

      // Atualiza stats localmente com dados do toggle (evita fetch extra)
      if (data.xp !== 0) {
        setStats(prev => prev ? {
          ...prev,
          totalXp: prev.totalXp + data.xp,
          totalCoins: prev.totalCoins + (data.coins ?? 0),
          ...(data.leveledUp && { level: data.newLevel, title: data.newTitle }),
        } : prev);
      }

      // Notifica o dashboard só quando é hoje (evita reload desnecessário para datas passadas)
      if (isToggleToday) window.dispatchEvent(new CustomEvent("habit-toggled"));
    } catch {
      // Rede caiu — reverter direto (loadData falharia offline e deixaria o
      // estado otimista na tela, enganando o usuário).
      rollback();
      addErrorToast(t("month.toggleFailedToast"));
    }
  }, [datePrefix, loadData, playRewardSound, addToast, addErrorToast, habits, t]);

  const isDone = useCallback((hid: string, day: number) => {
    const count = completionsMap.get(`${hid}-${datePrefix}-${String(day).padStart(2, "0")}`) ?? 0;
    return count >= (habitFreqMap.get(hid) ?? 1);
  }, [datePrefix, completionsMap, habitFreqMap]);

  const isPartial = useCallback((hid: string, day: number) => {
    const count = completionsMap.get(`${hid}-${datePrefix}-${String(day).padStart(2, "0")}`) ?? 0;
    const freq = habitFreqMap.get(hid) ?? 1;
    return count > 0 && count < freq;
  }, [datePrefix, completionsMap, habitFreqMap]);

  const getCount = useCallback((hid: string, day: number) => {
    return completionsMap.get(`${hid}-${datePrefix}-${String(day).padStart(2, "0")}`) ?? 0;
  }, [datePrefix, completionsMap]);

  const habitCounts = useMemo(() => {
    const m = new Map<string, number>();
    completions.forEach((c) => {
      const freq = habitFreqMap.get(c.habitId) ?? 1;
      const count = c.count ?? 1;
      const contribution = Math.min(count / freq, 1);
      m.set(c.habitId, (m.get(c.habitId) || 0) + contribution);
    });
    return m;
  }, [completions, habitFreqMap]);

  // Weekly summary — based on each habit's monthly goal (pro-rated per week)
  const weeklySummary = useMemo(() => {
    if (habits.length === 0) return [];
    return weeks.map((week) => {
      const activeDays = week.filter(d => !isCurrentMonth || d <= today.getDate());
      if (activeDays.length === 0) return { done: 0, possible: 0, pct: 0 };

      let totalTarget = 0;
      let totalDone = 0;

      habits.forEach(h => {
        const goal = h.monthlyGoal > 0 ? h.monthlyGoal : daysInMonth;
        const weekTarget = goal * (week.length / daysInMonth);
        const freq = habitFreqMap.get(h.id) ?? 1;

        let actual = 0;
        activeDays.forEach(day => {
          const count = completionsMap.get(`${h.id}-${datePrefix}-${String(day).padStart(2, "0")}`) ?? 0;
          actual += Math.min(count / freq, 1);
        });

        totalTarget += weekTarget;
        totalDone += actual;
      });

      if (totalTarget === 0) return { done: 0, possible: 0, pct: 0 };
      return { done: totalDone, possible: totalTarget, pct: Math.round((totalDone / totalTarget) * 100) };
    });
  }, [weeks, habits, completionsMap, datePrefix, habitFreqMap, daysInMonth, isCurrentMonth]);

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

  // Previous month daily counts (for ghost line)
  const prevDailyCounts = useMemo(() => {
    if (habits.length === 0 || !Array.isArray(prevCompletions) || prevCompletions.length === 0) return undefined;
    const prevMap = new Map<string, number>();
    prevCompletions.forEach((c) => prevMap.set(`${c.habitId}-${c.date}`, c.count ?? 1));
    const prevM = month === 0 ? 11 : month - 1;
    const prevY = month === 0 ? year - 1 : year;
    const prevDays = new Date(prevY, prevM + 1, 0).getDate();
    return Array.from({ length: prevDays }, (_, i) => {
      const day = i + 1;
      const date = `${prevY}-${String(prevM + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      let c = 0;
      habits.forEach((h) => {
        const count = prevMap.get(`${h.id}-${date}`) ?? 0;
        c += Math.min(count / (habitFreqMap.get(h.id) ?? 1), 1);
      });
      return c;
    });
  }, [habits, prevCompletions, year, month, habitFreqMap]);

  // Stats: best day, streak, daily average
  const statsInfo = useMemo(() => {
    if (habits.length === 0 || daysElapsed === 0) return null;
    let bestDay = 0;
    let bestDayVal = 0;
    let streak = 0;
    let total = 0;
    const dailyTotals: number[] = [];
    for (let d = 1; d <= daysElapsed; d++) {
      const dayStr = `${datePrefix}-${String(d).padStart(2, "0")}`;
      let dayVal = 0;
      habits.forEach((h) => {
        const count = completionsMap.get(`${h.id}-${dayStr}`) ?? 0;
        dayVal += Math.min(count / (habitFreqMap.get(h.id) ?? 1), 1);
      });
      dailyTotals.push(dayVal);
      total += dayVal;
      if (dayVal > bestDayVal) { bestDayVal = dayVal; bestDay = d; }
    }
    // Streak perfeito do mês (todos os hábitos completos no dia)
    for (let i = dailyTotals.length - 1; i >= 0; i--) {
      if (dailyTotals[i] >= habits.length) streak++;
      else break;
    }
    const avg = total / daysElapsed;
    return {
      bestDay,
      bestPct: Math.round((bestDayVal / habits.length) * 100),
      streak,
      avg: avg.toFixed(1),
      avgPct: Math.round((avg / habits.length) * 100),
    };
  }, [habits, completionsMap, datePrefix, habitFreqMap, daysElapsed]);

  // Previous month comparison
  const prevMonthComparison = useMemo(() => {
    if (!prevCompletions.length || habits.length === 0 || daysElapsed === 0) return null;
    const prevMap = new Map<string, number>();
    prevCompletions.forEach(c => prevMap.set(`${c.habitId}-${c.date}`, c.count ?? 1));
    const prevM = month === 0 ? 11 : month - 1;
    const prevY = month === 0 ? year - 1 : year;
    const prevDays = new Date(prevY, prevM + 1, 0).getDate();
    const prevMonthName = tData(`monthsShort.${prevM}`).toLowerCase();
    let prevTotal = 0;
    for (let d = 1; d <= prevDays; d++) {
      const dayStr = `${prevY}-${String(prevM + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      let dayVal = 0;
      habits.forEach(h => {
        const count = prevMap.get(`${h.id}-${dayStr}`) ?? 0;
        dayVal += Math.min(count / (habitFreqMap.get(h.id) ?? 1), 1);
      });
      prevTotal += dayVal;
    }
    const prevAvgPct = Math.round(((prevTotal / prevDays) / habits.length) * 100);
    const currentAvgPct = statsInfo?.avgPct ?? 0;
    const delta = currentAvgPct - prevAvgPct;
    return { delta, prevMonthName };
  }, [prevCompletions, habits, habitFreqMap, month, year, statsInfo, daysElapsed, tData]);

  // Habit individual streaks (from completions data)
  const habitStreaks = useMemo(() => {
    const streaks = new Map<string, number>();
    if (habits.length === 0) return streaks;
    const startDay = isCurrentMonth ? today.getDate() : daysInMonth;
    habits.forEach(h => {
      let streak = 0;
      const freq = habitFreqMap.get(h.id) ?? 1;
      for (let d = startDay; d >= 1; d--) {
        const dateStr = `${datePrefix}-${String(d).padStart(2, "0")}`;
        const count = completionsMap.get(`${h.id}-${dateStr}`) ?? 0;
        if (count >= freq) streak++;
        else break;
      }
      // Continue into prev month if streak reached day 1
      if (streak === startDay && prevCompletions.length > 0) {
        const prevM = month === 0 ? 11 : month - 1;
        const prevY = month === 0 ? year - 1 : year;
        const prevDays = new Date(prevY, prevM + 1, 0).getDate();
        const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, "0")}`;
        const prevMap = new Map<string, number>();
        prevCompletions.forEach(c => prevMap.set(`${c.habitId}-${c.date}`, c.count ?? 1));
        for (let d = prevDays; d >= 1; d--) {
          const dateStr = `${prevPrefix}-${String(d).padStart(2, "0")}`;
          const count = prevMap.get(`${h.id}-${dateStr}`) ?? 0;
          if (count >= freq) streak++;
          else break;
        }
      }
      streaks.set(h.id, streak);
    });
    return streaks;
  }, [habits, completionsMap, habitFreqMap, datePrefix, isCurrentMonth, daysInMonth, prevCompletions, month, year]);

  // Perfect days (all habits done)
  const perfectDays = useMemo(() => {
    const set = new Set<number>();
    if (habits.length === 0) return set;
    for (let d = 1; d <= daysElapsed; d++) {
      const dayStr = `${datePrefix}-${String(d).padStart(2, "0")}`;
      let allDone = true;
      for (const h of habits) {
        const count = completionsMap.get(`${h.id}-${dayStr}`) ?? 0;
        if (count < (habitFreqMap.get(h.id) ?? 1)) { allDone = false; break; }
      }
      if (allDone) set.add(d);
    }
    return set;
  }, [habits, completionsMap, habitFreqMap, datePrefix, daysElapsed]);

  // Monthly projection
  const projection = useMemo(() => {
    if (!isCurrentMonth || daysElapsed === 0 || habits.length === 0) return null;
    const remainingDays = daysInMonth - daysElapsed;
    if (remainingDays <= 0) return null;
    const avgDaily = monthlyProgress.actual / daysElapsed;
    const projectedTotal = monthlyProgress.actual + (avgDaily * remainingDays);
    const projectedPct = monthlyProgress.goal > 0
      ? Math.round((projectedTotal / monthlyProgress.goal) * 100)
      : 0;
    return { projectedPct, remainingDays };
  }, [isCurrentMonth, daysElapsed, daysInMonth, monthlyProgress, habits.length]);

  // Swipe handlers for mobile month navigation
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, []);
  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!touchRef.current) return;
    const dx = e.changedTouches[0].clientX - touchRef.current.x;
    const dy = e.changedTouches[0].clientY - touchRef.current.y;
    touchRef.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx > 0) handlePrev();
      else handleNext();
    }
  }, [handlePrev, handleNext]);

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
      <Header stats={stats} userName={userName} userImage={userImage} />
      <ToastContainer toasts={toasts} onClose={removeToast} />
      <CheckInPromptModal
        isOpen={showCheckInPrompt}
        onClose={() => setShowCheckInPrompt(false)}
        onCheckIn={handleCheckInFromPrompt}
      />

      <main
        className={cn(
          "max-w-7xl mx-auto px-4 py-6 space-y-5 mb-20 transition-opacity duration-300",
          isPending && "opacity-50"
        )}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* NAV */}
        <div className="flex items-center justify-between">
          <button onClick={handlePrev} className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800/60 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 transition-all">
            <ChevronLeft className="w-5 h-5 text-zinc-500" />
          </button>
          <div className="text-center">
            <h2 className="text-3xl font-black tracking-tight text-zinc-800 dark:text-[#EDEDED]">{tData(`months.${month}`)}</h2>
            <p className="text-xs text-zinc-500 dark:text-[#8A8F98] font-medium tracking-widest uppercase">{year}</p>
          </div>
          <button onClick={handleNext} className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800/60 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 transition-all">
            <ChevronRight className="w-5 h-5 text-zinc-500" />
          </button>
        </div>

        {/* ═══════════════════════════════════════════
            MOBILE LAYOUT — Cards empilhados
        ═══════════════════════════════════════════ */}
        <div className="lg:hidden space-y-4">
          {habits.length > 0 ? (
            <>
              {/* ── AI Insights ── */}
              <AiInsightCard
                title={t("month.aiInsightsTitle")}
                apiEndpoint={`/api/month/ai-insights?year=${year}&month=${month}`}
                accentColor="primary"
                icon={<Sparkles className="w-4 h-4" />}
                onViewDetails={(analysis) => { setAiAnalysis(analysis); setIsAiModalOpen(true); }}
              />

              {/* ── Mini Stats Cards ── */}
              {statsInfo && (
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card px-3 py-2.5 text-center">
                    <Trophy className="w-4 h-4 text-amber-400 mx-auto mb-1" />
                    <p className="text-[14px] font-bold text-zinc-800 dark:text-[#EDEDED] tabular-nums">{stats?.bestStreak ?? 0}d</p>
                    <p className="text-[10px] text-zinc-500 dark:text-[#8A8F98] uppercase tracking-wider font-semibold">{t("month.record")}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card px-3 py-2.5 text-center">
                    <Zap className="w-4 h-4 text-orange-400 mx-auto mb-1" />
                    <p className="text-[14px] font-bold text-zinc-800 dark:text-[#EDEDED] tabular-nums">{stats?.globalStreak ?? 0}d</p>
                    <p className="text-[10px] text-zinc-500 dark:text-[#8A8F98] uppercase tracking-wider font-semibold">{t("month.streak")}</p>
                    {(stats?.perfectStreak ?? 0) > 0 && (
                      <p className="text-[10px] text-amber-400/70 font-medium mt-0.5">{t("month.perfectDaysShort", { count: stats?.perfectStreak ?? 0 })}</p>
                    )}
                  </div>
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card px-3 py-2.5 text-center">
                    <Activity className="w-4 h-4 text-primary-400 mx-auto mb-1" />
                    <p className="text-[14px] font-bold text-zinc-800 dark:text-[#EDEDED] tabular-nums">{statsInfo.avgPct}%</p>
                    <p className="text-[10px] text-zinc-500 dark:text-[#8A8F98] uppercase tracking-wider font-semibold">{t("month.average")}</p>
                    {prevMonthComparison && prevMonthComparison.delta !== 0 && (
                      <span className={cn(
                        "text-[10px] font-bold inline-block mt-0.5 px-1.5 py-0.5 rounded-full",
                        prevMonthComparison.delta > 0 ? "bg-green-500/15 text-green-400" : "bg-red-500/15 text-red-400"
                      )}>
                        {t("month.deltaVsMonth", { delta: `${prevMonthComparison.delta > 0 ? "+" : ""}${prevMonthComparison.delta}`, month: prevMonthComparison.prevMonthName })}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* ── Chart + Progress ── */}
              <Card className="border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card overflow-hidden">
                <div className="flex items-center justify-between px-4 pt-3 pb-1">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-[#8A8F98]">{t("month.performance")}</p>
                  <p className="text-[11px] text-zinc-500 dark:text-[#8A8F98] tabular-nums">{t("month.dayOfMonth", { current: daysElapsed, total: daysInMonth })}</p>
                </div>
                <div className="px-2">
                  <PerformanceChart
                    completionsMap={completionsMap} habits={habits} daysInMonth={daysInMonth} daysElapsed={daysElapsed} year={year} month={month}
                    prevDailyCounts={prevDailyCounts}
                    todayDay={isCurrentMonth ? today.getDate() : undefined}
                    todayLabel={t("month.today")}
                    formatTooltip={(day, value, total, pct) => t("month.tooltipPoint", { day, value, total, pct })}
                  />
                </div>
                {prevDailyCounts && prevDailyCounts.length > 0 && (
                  <div className="px-4 pb-1 flex items-center gap-3 text-[9px] text-zinc-500 dark:text-[#475569]">
                    <span className="flex items-center gap-1"><span className="w-4 h-0 border-t border-dashed border-[#94A3B8]" /> {t("month.previousMonth")}</span>
                  </div>
                )}
                {/* Monthly Progress */}
                <div className="px-4 py-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-zinc-500 dark:text-[#8A8F98] uppercase tracking-wider">{t("month.monthProgress")}</span>
                    <span className={cn(
                      "text-[12px] font-bold tabular-nums",
                      monthlyProgress.pct >= 100 ? "text-green-400" : monthlyProgress.pct >= 60 ? "text-primary-400" : "text-zinc-500 dark:text-[#8A8F98]"
                    )}>
                      {Number.isInteger(monthlyProgress.actual) ? monthlyProgress.actual : monthlyProgress.actual.toFixed(1)}/{monthlyProgress.goal} · {monthlyProgress.pct}%
                    </span>
                  </div>
                  <div className="relative">
                    <div className="w-full h-[6px] rounded-full bg-zinc-200 dark:bg-[#1A1B21] overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          monthlyProgress.pct >= 100 ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.3)]" : "bg-primary-500 shadow-[0_0_8px_var(--glow-primary)]",
                          monthlyProgress.pct >= 80 && monthlyProgress.pct < 100 && "neon-breathe"
                        )}
                        style={{ width: `${Math.min(monthlyProgress.pct, 100)}%` }}
                      />
                    </div>
                    {projection && projection.projectedPct > monthlyProgress.pct && (
                      <div
                        className="absolute top-0 h-[6px] w-[2px] bg-amber-400/60 rounded-full"
                        style={{ left: `${Math.min(projection.projectedPct, 100)}%` }}
                        title={t("month.projectionTooltip", { pct: projection.projectedPct })}
                      />
                    )}
                  </div>
                  {projection && (
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[9px] text-zinc-500 dark:text-[#8A8F98]">
                        {t("month.projection", { pct: Math.min(projection.projectedPct, 999), day: daysInMonth })}
                      </span>
                      {projection.projectedPct >= 100 && (
                        <span className="text-[9px] font-bold text-green-400">{t("month.goalAchievable")}</span>
                      )}
                    </div>
                  )}
                </div>
                {/* Weekly Summary compact */}
                <div className="px-4 pb-3 flex gap-2">
                  {weeks.map((week, wi) => (
                    <div key={wi} className={cn(
                      "flex-1 text-center py-1.5 rounded-lg",
                      WEEK_BG[wi] === "bg-transparent" ? "bg-zinc-100/50 dark:bg-surface-skeleton" : WEEK_BG[wi]
                    )}>
                      <span className="text-[9px] font-bold text-zinc-400 dark:text-[#3A3E48] uppercase block">{t("month.weekShort", { number: wi + 1 })}</span>
                      {weeklySummary[wi] && weeklySummary[wi].possible > 0 ? (
                        <span className={cn(
                          "text-[12px] font-bold tabular-nums",
                          weeklySummary[wi].pct >= 80 ? "text-primary-400" : weeklySummary[wi].pct >= 50 ? "text-zinc-500 dark:text-[#8A8F98]" : "text-zinc-400 dark:text-[#4A4E57]"
                        )}>
                          {weeklySummary[wi].pct}%
                        </span>
                      ) : (
                        <span className="text-[12px] text-zinc-300 dark:text-[#2A2D36]">—</span>
                      )}
                    </div>
                  ))}
                </div>
              </Card>

              {/* Habit Cards */}
              <SortableList
                items={habits}
                onReorder={handleReorderHabits}
                renderItem={(habit, dragHandleProps) => {
                const count = habitCounts.get(habit.id) || 0;
                const pct = habit.monthlyGoal > 0 ? Math.round((count / habit.monthlyGoal) * 100) : 0;

                return (
                  <Card className="border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card overflow-hidden">
                    {/* Habit header */}
                    <div className="flex items-center justify-between px-4 py-3">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                          {...dragHandleProps.listeners}
                          {...dragHandleProps.attributes}
                          className="touch-none cursor-grab active:cursor-grabbing p-2 text-zinc-600 hover:text-zinc-400 transition-colors flex-shrink-0"
                          aria-label={t("month.dragAria")}
                        >
                          <GripVertical className="w-4 h-4" />
                        </button>
                        <span className="text-base flex-shrink-0">{habit.icon}</span>
                        <span className="text-[13px] font-semibold text-zinc-800 dark:text-[#EDEDED] truncate">{habit.name}</span>
                        {(habitStreaks.get(habit.id) ?? 0) > 0 && (
                          <span className="text-[9px] font-bold text-orange-400 bg-orange-500/10 px-1.5 py-0.5 rounded-full flex-shrink-0">
                            ⚡{habitStreaks.get(habit.id)}d
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className={cn(
                          "text-[12px] font-bold tabular-nums",
                          pct >= 100 ? "text-green-400" : pct >= 60 ? "text-primary-400" : "text-zinc-500 dark:text-[#8A8F98]"
                        )}>
                          {pct}%
                        </span>
                        <div className="w-12 h-[4px] rounded-full bg-zinc-200 dark:bg-[#1A1B21] overflow-hidden">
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

                    {/* Days grid — compact per week */}
                    <div className="px-3 pb-3 space-y-1">
                      {weeks.map((week, wi) => (
                        <div key={wi} className="flex gap-1" style={{ width: `${(week.length / 7) * 100}%` }}>
                          {week.map((day) => {
                            const done = isDone(habit.id, day);
                            const partial = isPartial(habit.id, day);
                            const dayCount = getCount(habit.id, day);
                            const freq = habit.dailyFrequency ?? 1;
                            const isToday = isCurrentMonth && day === today.getDate();
                            const isFuture = isCurrentMonth && day > today.getDate();
                            const dowLabel = dowLabels[new Date(year, month, day).getDay()];
                            return (
                              <div key={day} className="flex-1 flex flex-col items-center">
                                <span className="text-[9px] font-bold text-zinc-300 dark:text-[#2A2D36] mb-0.5">{dowLabel}</span>
                                <button
                                  onClick={() => !isFuture && handleToggle(habit.id, day)}
                                  disabled={isFuture}
                                  className={cn(
                                    "w-full aspect-square rounded-lg flex flex-col items-center justify-center transition-all duration-200 relative",
                                    done && !isToday && "bg-gradient-to-br from-primary-400 to-primary-600 ring-1 ring-primary-400/30 shadow-[0_0_6px_var(--neon-glow-soft)]",
                                    done && isToday && "bg-gradient-to-br from-primary-400 to-primary-600 ring-[1.5px] ring-primary-300/60 shadow-[0_0_10px_var(--neon-glow)]",
                                    partial && !isToday && "bg-primary-500/20 ring-1 ring-primary-500/40",
                                    partial && isToday && "bg-primary-500/20 ring-[1.5px] ring-primary-400/60",
                                    perfectDays.has(day) && !isFuture && "ring-amber-400/50 shadow-[0_0_8px_rgba(251,191,36,0.15)]",
                                    !done && !partial && isToday && "bg-primary-950/20 ring-[1.5px] ring-primary-500/50",
                                    !done && !partial && !isToday && !isFuture && "bg-zinc-100 dark:bg-[#17181E] ring-1 ring-zinc-300 dark:ring-[#2A2D36] active:ring-zinc-400 dark:active:ring-[#3A3E48] active:bg-zinc-200 dark:active:bg-[#1E1F26]",
                                    isFuture && "bg-white dark:bg-surface-card ring-1 ring-zinc-200 dark:ring-slate-800 opacity-40",
                                  )}
                                >
                                  <span className={cn(
                                    "text-[10px] tabular-nums font-semibold leading-none",
                                    done ? "text-white/80" : isToday ? "text-primary-400" : "text-zinc-400 dark:text-[#4A4E57]"
                                  )}>
                                    {day}
                                  </span>
                                  {done && (
                                    <Check className="w-3.5 h-3.5 text-white mt-0.5" strokeWidth={3} />
                                  )}
                                  {partial && (
                                    <span className="text-[9px] font-bold text-primary-300 mt-0.5">{dayCount}/{freq}</span>
                                  )}
                                  {perfectDays.has(day) && !isFuture && (
                                    <Star className="w-2 h-2 text-amber-400 absolute top-0.5 right-0.5 fill-amber-400" />
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </Card>
                );
              }}
              />

              {/* Manage habits button */}
              <button
                onClick={() => setHabitModalOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card text-[13px] font-semibold text-zinc-500 dark:text-[#8A8F98] hover:text-primary-400 transition-colors"
              >
                <Plus className="w-4 h-4" />
                {t("month.manageHabits")}
              </button>
            </>
          ) : (
            <Card className="border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card overflow-hidden">
              <div className="p-10 text-center">
                <Target className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
                <p className="text-zinc-500 dark:text-[#8A8F98] mb-1 font-medium">{t("month.noHabitsTitle")}</p>
                <p className="text-zinc-600 text-sm">{t("month.noHabitsSubtitle")}</p>
              </div>
              <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800/30">
                <button
                  onClick={() => setHabitModalOpen(true)}
                  className="flex items-center gap-2 text-[12px] font-semibold text-zinc-500 dark:text-[#8A8F98] hover:text-primary-400 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  {t("month.manageHabits")}
                </button>
              </div>
            </Card>
          )}
        </div>

        {/* ═══════════════════════════════════════════
            DESKTOP LAYOUT — Stats + Tabela horizontal
        ═══════════════════════════════════════════ */}
        {/* Desktop AI Insights + Stats Cards */}
        {habits.length > 0 && (
          <div className="hidden lg:block space-y-3">
            <AiInsightCard
              title={t("month.aiInsightsTitle")}
              apiEndpoint={`/api/month/ai-insights?year=${year}&month=${month}`}
              accentColor="primary"
              icon={<Sparkles className="w-4 h-4" />}
              onViewDetails={(analysis) => { setAiAnalysis(analysis); setIsAiModalOpen(true); }}
            />
          </div>
        )}
        {statsInfo && habits.length > 0 && (
          <div className="hidden lg:grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/10"><Trophy className="w-5 h-5 text-amber-400" /></div>
              <div>
                <p className="text-[16px] font-bold text-zinc-800 dark:text-[#EDEDED] tabular-nums">{t("month.daysCount", { count: stats?.bestStreak ?? 0 })}</p>
                <p className="text-[10px] text-zinc-500 dark:text-[#8A8F98] uppercase tracking-wider font-semibold">{t("month.record")}</p>
              </div>
            </div>
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-orange-500/10"><Zap className="w-5 h-5 text-orange-400" /></div>
              <div>
                <p className="text-[16px] font-bold text-zinc-800 dark:text-[#EDEDED] tabular-nums">{t("month.daysCount", { count: stats?.globalStreak ?? 0 })}</p>
                <p className="text-[10px] text-zinc-500 dark:text-[#8A8F98] uppercase tracking-wider font-semibold">{t("month.streakCurrent")}</p>
                {(stats?.perfectStreak ?? 0) > 0 && (
                  <p className="text-[9px] text-amber-400/70 font-medium mt-0.5">{t("month.perfectDaysShort", { count: stats?.perfectStreak ?? 0 })}</p>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary-500/10"><Activity className="w-5 h-5 text-primary-400" /></div>
              <div>
                <p className="text-[16px] font-bold text-zinc-800 dark:text-[#EDEDED] tabular-nums">{statsInfo.avgPct}%</p>
                <p className="text-[10px] text-zinc-500 dark:text-[#8A8F98] uppercase tracking-wider font-semibold">{t("month.dailyAverage", { avg: statsInfo.avg, total: habits.length })}</p>
                {prevMonthComparison && prevMonthComparison.delta !== 0 && (
                  <span className={cn(
                    "text-[8px] font-bold inline-block mt-0.5 px-1.5 py-0.5 rounded-full",
                    prevMonthComparison.delta > 0 ? "bg-green-500/15 text-green-400" : "bg-red-500/15 text-red-400"
                  )}>
                    {t("month.deltaVsMonth", { delta: `${prevMonthComparison.delta > 0 ? "+" : ""}${prevMonthComparison.delta}`, month: prevMonthComparison.prevMonthName })}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        <Card className="hidden lg:block border-zinc-200 dark:border-zinc-800/60 bg-white dark:bg-surface-card overflow-hidden">
          {habits.length > 0 ? (
            <div className="overflow-x-auto scrollbar-hide">
              <div style={{ minWidth: "720px" }}>

                {/* ── CHART ── */}
                <div className="flex items-center justify-between px-4 pt-3 pb-1">
                  <div className="flex items-center gap-4">
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-[#8A8F98]">{t("month.performance")}</p>
                    {prevDailyCounts && prevDailyCounts.length > 0 && (
                      <span className="flex items-center gap-1.5 text-[9px] text-zinc-500 dark:text-[#475569]">
                        <span className="w-5 h-0 border-t border-dashed border-[#94A3B8]" /> {t("month.previousMonth")}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-[#8A8F98] tabular-nums">{t("month.dayOfMonth", { current: daysElapsed, total: daysInMonth })}</p>
                </div>
                <div className="flex">
                  <div className="w-[160px] flex-shrink-0" />
                  <div className="flex-1 overflow-visible">
                    <PerformanceChart
                      completionsMap={completionsMap} habits={habits} daysInMonth={daysInMonth} daysElapsed={daysElapsed} year={year} month={month}
                      prevDailyCounts={prevDailyCounts}
                      todayDay={isCurrentMonth ? today.getDate() : undefined}
                      todayLabel={t("month.today")}
                      formatTooltip={(day, value, total, pct) => t("month.tooltipPoint", { day, value, total, pct })}
                    />
                  </div>
                  <div className="w-[56px] flex-shrink-0" />
                </div>
                {/* ── MONTHLY PROGRESS BAR ── */}
                <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800/30">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-zinc-500 dark:text-[#8A8F98] uppercase tracking-wider">{t("month.monthProgress")}</span>
                    <span className={cn(
                      "text-[12px] font-bold tabular-nums",
                      monthlyProgress.pct >= 100 ? "text-green-400" : monthlyProgress.pct >= 60 ? "text-primary-400" : "text-zinc-500 dark:text-[#8A8F98]"
                    )}>
                      {Number.isInteger(monthlyProgress.actual) ? monthlyProgress.actual : monthlyProgress.actual.toFixed(1)}/{monthlyProgress.goal} · {monthlyProgress.pct}%
                    </span>
                  </div>
                  <div className="relative">
                    <div className="w-full h-[6px] rounded-full bg-zinc-200 dark:bg-[#1A1B21] overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          monthlyProgress.pct >= 100 ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.3)]" : "bg-primary-500 shadow-[0_0_8px_var(--glow-primary)]",
                          monthlyProgress.pct >= 80 && monthlyProgress.pct < 100 && "neon-breathe"
                        )}
                        style={{ width: `${Math.min(monthlyProgress.pct, 100)}%` }}
                      />
                    </div>
                    {projection && projection.projectedPct > monthlyProgress.pct && (
                      <div
                        className="absolute top-0 h-[6px] w-[2px] bg-amber-400/60 rounded-full"
                        style={{ left: `${Math.min(projection.projectedPct, 100)}%` }}
                        title={t("month.projectionTooltip", { pct: projection.projectedPct })}
                      />
                    )}
                  </div>
                  {projection && (
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[9px] text-zinc-500 dark:text-[#8A8F98]">
                        {t("month.projection", { pct: Math.min(projection.projectedPct, 999), day: daysInMonth })}
                      </span>
                      {projection.projectedPct >= 100 && (
                        <span className="text-[9px] font-bold text-green-400">{t("month.goalAchievable")}</span>
                      )}
                    </div>
                  )}
                </div>

                {/* ── ROW 1: Week labels ── */}
                <div className="flex border-b border-zinc-200 dark:border-zinc-800/30">
                  <div className="w-[160px] flex-shrink-0" />
                  <div className="flex-1 flex">
                    {weeks.map((week, wi) => (
                      <div
                        key={wi}
                        className={cn("py-1.5 text-center", WEEK_BG[wi])}
                        style={{ flex: week.length }}
                      >
                        <span className="text-[9px] font-bold text-zinc-400 dark:text-[#3A3E48] uppercase tracking-wider">
                          {t("month.weekShort", { number: wi + 1 })}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="w-[56px] flex-shrink-0" />
                </div>

                {/* ── ROW 2: DOW + Day numbers ── */}
                <div className="flex border-b border-zinc-200 dark:border-zinc-800/40">
                  <div className="w-[160px] flex-shrink-0 px-3 flex items-center">
                    <span className="text-[9px] font-semibold text-zinc-400 dark:text-[#3A3E48] uppercase">{t("month.habitColumn")}</span>
                  </div>
                  <div className="flex-1 flex">
                    {weeks.map((week, wi) => (
                      <div
                        key={wi}
                        className={cn("flex items-center py-1.5", WEEK_BG[wi])}
                        style={{ flex: week.length }}
                      >
                        {week.map((day) => (
                          <div key={day} className="flex-1 flex flex-col items-center gap-[1px]">
                            <span className="text-[7px] font-bold text-zinc-300 dark:text-[#2A2D36] leading-none">{dowLabels[new Date(year, month, day).getDay()]}</span>
                            <span
                              className={cn(
                                "text-[8px] tabular-nums font-semibold",
                                isCurrentMonth && day === today.getDate() ? "text-primary-400" : "text-zinc-400 dark:text-[#3A3E48]"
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
                    <span className="text-[9px] font-semibold text-zinc-400 dark:text-[#3A3E48] uppercase">%</span>
                  </div>
                </div>

                {/* ── HABIT ROWS ── */}
                <SortableList
                  items={habits}
                  onReorder={handleReorderHabits}
                  gap="space-y-0"
                  renderItem={(habit, dragHandleProps) => {
                  const count = habitCounts.get(habit.id) || 0;
                  const pct = habit.monthlyGoal > 0 ? Math.round((count / habit.monthlyGoal) * 100) : 0;

                  return (
                    <div
                      className="flex items-center border-b border-zinc-200 dark:border-zinc-800/20"
                    >
                      {/* Habit name */}
                      <div className="w-[160px] flex-shrink-0 px-3 py-2 flex items-center gap-1.5 min-w-0">
                        <button
                          {...dragHandleProps.listeners}
                          {...dragHandleProps.attributes}
                          className="touch-none cursor-grab active:cursor-grabbing text-zinc-600 hover:text-zinc-400 transition-colors flex-shrink-0"
                          aria-label={t("month.dragAria")}
                        >
                          <GripVertical className="w-3 h-3" />
                        </button>
                        <span className="text-sm flex-shrink-0">{habit.icon}</span>
                        <span className="text-[11px] font-medium text-zinc-800 dark:text-[#EDEDED] truncate">{habit.name}</span>
                        {(habitStreaks.get(habit.id) ?? 0) > 0 && (
                          <span className="text-[8px] font-bold text-orange-400 bg-orange-500/10 px-1 py-0.5 rounded-full flex-shrink-0">{habitStreaks.get(habit.id)}d</span>
                        )}
                      </div>

                      {/* Circles — compact per week */}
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
                                    title={freq > 1 ? t("month.tooltipDayFreq", { day, count: dayCount, freq }) : t("month.tooltipDay", { day })}
                                    className={cn(
                                      "w-[18px] h-[18px] rounded-full flex items-center justify-center transition-all duration-200",
                                      done && !isToday && "bg-gradient-to-br from-primary-400 to-primary-600 ring-[1px] ring-primary-400/30 shadow-[0_0_6px_var(--neon-glow-soft)]",
                                      done && isToday && "bg-gradient-to-br from-primary-400 to-primary-600 ring-[1.5px] ring-primary-300/60 shadow-[0_0_10px_var(--neon-glow)]",
                                      partial && !isToday && "bg-primary-500/30 ring-[1px] ring-primary-500/40",
                                      partial && isToday && "bg-primary-500/30 ring-[1.5px] ring-primary-400/60",
                                      !done && !partial && isToday && "bg-primary-950/20 ring-[1.5px] ring-primary-500/50",
                                      !done && !partial && !isToday && !isFuture && "bg-zinc-100 dark:bg-[#17181E] ring-[1px] ring-zinc-300 dark:ring-[#2A2D36] hover:ring-zinc-400 dark:hover:ring-[#3A3E48] hover:bg-zinc-200 dark:hover:bg-[#1E1F26]",
                                      isFuture && "bg-white dark:bg-surface-card ring-[1px] ring-zinc-200 dark:ring-slate-800 cursor-not-allowed",
                                      perfectDays.has(day) && !isFuture && "ring-amber-400/40 shadow-[0_0_6px_rgba(251,191,36,0.12)]",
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
                          pct >= 100 ? "text-green-400" : pct >= 60 ? "text-primary-400" : "text-zinc-500 dark:text-[#8A8F98]"
                        )}>
                          {pct}%
                        </span>
                        <div className="w-full h-[3px] rounded-full bg-zinc-200 dark:bg-[#1A1B21] overflow-hidden">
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
                }}
                />

                {/* ── WEEKLY SUMMARY ── */}
                <div className="flex items-center border-t border-zinc-200 dark:border-zinc-800/40">
                  <div className="w-[160px] flex-shrink-0 px-3 py-2.5">
                    <span className="text-[9px] font-bold text-zinc-400 dark:text-[#3A3E48] uppercase tracking-wider">{t("month.summary")}</span>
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
                            weeklySummary[wi].pct >= 80 ? "text-primary-400" : weeklySummary[wi].pct >= 50 ? "text-zinc-500 dark:text-[#8A8F98]" : "text-zinc-400 dark:text-[#4A4E57]"
                          )}>
                            {weeklySummary[wi].pct}%
                          </span>
                        ) : (
                          <span className="text-[11px] text-zinc-300 dark:text-[#2A2D36]">—</span>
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
              <p className="text-zinc-500 dark:text-[#8A8F98] mb-1 font-medium">{t("month.noHabitsTitle")}</p>
              <p className="text-zinc-600 text-sm">{t("month.noHabitsSubtitle")}</p>
            </div>
          )}

          {/* Add habit button */}
          <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800/30">
            <button
              onClick={() => setHabitModalOpen(true)}
              className="flex items-center gap-2 text-[12px] font-semibold text-zinc-500 dark:text-[#8A8F98] hover:text-primary-400 transition-colors"
            >
              <Plus className="w-4 h-4" />
              {t("month.manageHabits")}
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

      {/* AI Modal */}
      {isAiModalOpen && aiAnalysis && (
        <MonthAiModal
          analysis={aiAnalysis}
          onClose={() => setIsAiModalOpen(false)}
        />
      )}
    </>
  );
}
