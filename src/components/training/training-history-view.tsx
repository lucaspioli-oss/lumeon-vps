"use client";

import { useEffect, useState, useCallback } from "react";
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Trophy,
  Calendar,
  Clock,
  Dumbbell,
  TrendingUp,
  TrendingDown,
  Activity,
  LineChart as LineChartIcon,
  Flame,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { formatDistanceToNowStrict } from "date-fns";
import { cn } from "@/lib/utils";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { useDateLocale } from "@/lib/hooks/use-date-locale";
import type { TrainingProgress, ExerciseHistory } from "@/types/training";

interface TrainingHistoryViewProps {
  onClose: () => void;
}

interface SessionSet {
  exerciseName: string;
  setNumber: number;
  reps: number | null;
  weightKg: number | null;
  isWarmup: boolean;
}
interface SessionRow {
  id: string;
  date: string;
  templateName: string | null;
  durationSec: number | null;
  finishedAt: string | null;
  sets: SessionSet[];
}

type Tab = "sessions" | "evolution" | "prs";

function fmtDate(date: string): string {
  return new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
  });
}
function fmtShortDate(date: string): string {
  return new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    day: "2-digit",
    month: "2-digit",
  });
}
function sessionVolume(sets: SessionSet[]): number {
  return sets.reduce((sum, s) => sum + (s.isWarmup ? 0 : (s.reps ?? 0) * (s.weightKg ?? 0)), 0);
}

export function TrainingHistoryView({ onClose }: TrainingHistoryViewProps) {
  const t = useTranslations("training");
  const tCommon = useTranslations("common");
  const [tab, setTab] = useState<Tab>("sessions");
  const [progress, setProgress] = useState<TrainingProgress | null>(null);
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>("");
  const [history, setHistory] = useState<ExerciseHistory[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [expandedSession, setExpandedSession] = useState<string | null>(null);

  const [deleteSessionId, setDeleteSessionId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDeleteSession = async () => {
    if (!deleteSessionId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/training/sessions/${deleteSessionId}`, { method: "DELETE" });
      if (res.ok) {
        setSessions((prev) => (prev ? prev.filter((s) => s.id !== deleteSessionId) : prev));
        if (expandedSession === deleteSessionId) setExpandedSession(null);
        // Recarrega progresso (PRs, evolução, exercício-foco) — excluir afeta esses dados
        fetch("/api/training/progress")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d) setProgress(d);
          })
          .catch(() => {});
        setDeleteSessionId(null);
      }
    } catch (err) {
      console.error("Failed to delete session:", err);
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    Promise.all([
      fetch("/api/training/progress").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/training/sessions?status=completed&limit=30").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([prog, sess]) => {
        setProgress(prog);
        setSessions(sess?.sessions ?? []);
        if (prog?.exercises?.length) setSelectedExerciseId(prog.exercises[0].exerciseId);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const loadHistory = useCallback(async (exerciseId: string) => {
    if (!exerciseId) return;
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/training/history?exerciseId=${exerciseId}&limit=15`);
      if (res.ok) {
        const data = await res.json();
        setHistory(data.history ?? []);
      }
    } catch {
      // ignore
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "evolution" && selectedExerciseId) loadHistory(selectedExerciseId);
  }, [tab, selectedExerciseId, loadHistory]);

  const tabs: [Tab, string, typeof Calendar][] = [
    ["sessions", t("history.tabSessions"), Calendar],
    ["evolution", t("history.tabEvolution"), LineChartIcon],
    ["prs", t("history.tabPrs"), Trophy],
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={onClose}
          aria-label={t("history.back")}
          className="p-2 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-500 to-fuchsia-600 flex items-center justify-center shadow-[0_0_18px_rgba(139,92,246,0.35)]">
            <Activity className="w-[18px] h-[18px] text-white" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-100 leading-tight">{t("history.title")}</h2>
            <p className="text-[11px] text-zinc-500">{t("history.subtitle")}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-zinc-900/80 rounded-xl p-1 border border-zinc-800">
        {tabs.map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all",
              tab === key
                ? "bg-gradient-to-br from-primary-600 to-primary-700 text-white shadow-[0_0_14px_rgba(139,92,246,0.3)]"
                : "text-zinc-400 hover:text-zinc-200"
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <DotSpinner size="md" className="text-primary-400" />
        </div>
      ) : (
        <>
          {tab === "sessions" && (
            <SessionsTab
              sessions={sessions ?? []}
              expandedSession={expandedSession}
              setExpandedSession={setExpandedSession}
              onRequestDelete={setDeleteSessionId}
              t={t}
            />
          )}
          {tab === "evolution" && (
            <EvolutionTab
              progress={progress}
              selectedExerciseId={selectedExerciseId}
              setSelectedExerciseId={setSelectedExerciseId}
              history={history}
              historyLoading={historyLoading}
              t={t}
            />
          )}
          {tab === "prs" && <PrsTab progress={progress} t={t} />}
        </>
      )}

      {/* Confirmação de exclusão de sessão */}
      {deleteSessionId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-surface-card rounded-2xl p-6 w-full max-w-sm border border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-100 mb-2">{t("history.deleteTitle")}</h3>
            <p className="text-sm text-zinc-400 mb-6">{t("history.deleteBody")}</p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteSessionId(null)}
                disabled={deleting}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700 transition-colors disabled:opacity-50"
              >
                {tCommon("cancel")}
              </button>
              <button
                onClick={confirmDeleteSession}
                disabled={deleting}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting ? t("history.deleting") : tCommon("delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────── Empty state ───────────
function EmptyState({ icon: Icon, text }: { icon: typeof Dumbbell; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-14 h-14 rounded-2xl bg-zinc-800/60 flex items-center justify-center mb-3">
        <Icon className="w-6 h-6 text-zinc-600" />
      </div>
      <p className="text-sm text-zinc-500 max-w-[240px]">{text}</p>
    </div>
  );
}

// ─────────── Sessões ───────────
function SessionsTab({
  sessions,
  expandedSession,
  setExpandedSession,
  onRequestDelete,
  t,
}: {
  sessions: SessionRow[];
  expandedSession: string | null;
  setExpandedSession: (id: string | null) => void;
  onRequestDelete: (id: string) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const dfLocale = useDateLocale();
  if (sessions.length === 0) {
    return <EmptyState icon={Calendar} text={t("history.noSessions")} />;
  }
  return (
    <div className="space-y-2.5">
      {sessions.map((s) => {
        const working = s.sets.filter((x) => !x.isWarmup);
        const exerciseNames = Array.from(new Set(working.map((x) => x.exerciseName)));
        const vol = Math.round(sessionVolume(s.sets));
        const isOpen = expandedSession === s.id;
        const rel = s.finishedAt
          ? formatDistanceToNowStrict(new Date(s.finishedAt), { locale: dfLocale, addSuffix: true })
          : null;
        return (
          <div
            key={s.id}
            className="relative bg-surface-card rounded-2xl border border-zinc-800 overflow-hidden hover:border-zinc-700 transition-colors"
          >
            {/* accent bar */}
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-primary-500 to-fuchsia-600" />
            <button
              onClick={() => setExpandedSession(isOpen ? null : s.id)}
              className="w-full pl-4 pr-3 py-3 flex items-center justify-between text-left"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-zinc-100 truncate">
                    {s.templateName || t("freeWorkout")}
                  </h3>
                  <span className="text-[10px] text-zinc-500 flex-shrink-0">{fmtDate(s.date)}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                  {s.durationSec != null && (
                    <Chip icon={Clock} label={`${Math.round(s.durationSec / 60)}min`} />
                  )}
                  <Chip icon={Dumbbell} label={t("history.exercisesCount", { count: exerciseNames.length })} />
                  {vol > 0 && <Chip icon={TrendingUp} label={`${vol >= 1000 ? (vol / 1000).toFixed(1).replace(".", ",") + "k" : vol} kg`} />}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 flex-shrink-0 pl-2">
                {rel && <span className="text-[10px] text-zinc-600">{rel}</span>}
                {isOpen ? <ChevronUp className="w-4 h-4 text-zinc-500" /> : <ChevronDown className="w-4 h-4 text-zinc-500" />}
              </div>
            </button>

            {isOpen && (
              <div className="pl-4 pr-3 pb-3 space-y-3 border-t border-zinc-800/60 pt-3">
                {exerciseNames.map((name) => {
                  const exSets = working.filter((x) => x.exerciseName === name);
                  const maxW = Math.max(0, ...exSets.map((x) => x.weightKg ?? 0));
                  return (
                    <div key={name}>
                      <p className="text-xs font-semibold text-zinc-300 mb-1.5">{name}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {exSets.map((x, i) => {
                          const isTop = (x.weightKg ?? 0) === maxW && maxW > 0;
                          return (
                            <span
                              key={i}
                              className={cn(
                                "text-[11px] font-medium px-2 py-1 rounded-lg tabular-nums border",
                                isTop
                                  ? "bg-primary-500/15 border-primary-500/40 text-primary-300"
                                  : "bg-zinc-800/70 border-zinc-700/50 text-zinc-400"
                              )}
                            >
                              {x.weightKg != null ? `${x.weightKg}kg` : "—"} × {x.reps ?? "?"}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <button
                  onClick={() => onRequestDelete(s.id)}
                  className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-red-400/80 hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t("history.deleteSession")}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Chip({ icon: Icon, label }: { icon: typeof Clock; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-400 bg-zinc-800/70 px-1.5 py-0.5 rounded-md">
      <Icon className="w-3 h-3 text-zinc-500" />
      {label}
    </span>
  );
}

// ─────────── Evolução de carga ───────────
function EvolutionTab({
  progress,
  selectedExerciseId,
  setSelectedExerciseId,
  history,
  historyLoading,
  t,
}: {
  progress: TrainingProgress | null;
  selectedExerciseId: string;
  setSelectedExerciseId: (id: string) => void;
  history: ExerciseHistory[] | null;
  historyLoading: boolean;
  t: ReturnType<typeof useTranslations>;
}) {
  const exercises = progress?.exercises ?? [];
  if (exercises.length === 0) {
    return <EmptyState icon={LineChartIcon} text={t("history.noEvolution")} />;
  }

  const series = (history ?? [])
    .map((h) => ({
      date: h.date,
      maxWeight: Math.max(0, ...h.sets.map((s) => s.weightKg ?? 0)),
    }))
    .filter((p) => p.maxWeight > 0)
    .reverse();

  const W = 300;
  const H = 140;
  const PAD_X = 10;
  const PAD_Y = 22;
  const weights = series.map((p) => p.maxWeight);
  const maxW = Math.max(...weights, 1);
  const minW = Math.min(...weights, maxW);
  const range = maxW - minW || 1;
  const coords = series.map((p, i) => {
    const x = series.length === 1 ? W / 2 : (i / (series.length - 1)) * (W - 2 * PAD_X) + PAD_X;
    const y = H - PAD_Y - ((p.maxWeight - minW) / range) * (H - 2 * PAD_Y);
    return { x, y, ...p };
  });
  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const areaPoints = `${PAD_X},${H - PAD_Y} ${linePoints} ${W - PAD_X},${H - PAD_Y}`;

  const first = series[0]?.maxWeight ?? 0;
  const last = series[series.length - 1]?.maxWeight ?? 0;
  const gain = last - first;
  const maxIdx = coords.reduce((best, c, i) => (c.maxWeight > coords[best].maxWeight ? i : best), 0);

  return (
    <div className="space-y-3">
      <select
        value={selectedExerciseId}
        onChange={(e) => setSelectedExerciseId(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl text-sm font-medium bg-zinc-900 border border-zinc-700 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500/50"
      >
        {exercises.map((ex) => (
          <option key={ex.exerciseId} value={ex.exerciseId}>
            {ex.exerciseName}
          </option>
        ))}
      </select>

      {historyLoading ? (
        <div className="flex items-center justify-center py-16">
          <DotSpinner size="md" className="text-primary-400" />
        </div>
      ) : series.length === 0 ? (
        <EmptyState icon={Dumbbell} text={t("history.noLoadData")} />
      ) : (
        <div className="bg-gradient-to-b from-surface-card to-surface-card/40 rounded-2xl border border-zinc-800 p-4 shadow-[0_0_24px_rgba(139,92,246,0.06)]">
          <div className="flex items-end justify-between mb-4">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-zinc-500 mb-0.5">{t("history.maxLoad")}</p>
              <p className="text-2xl font-bold text-zinc-100 tabular-nums leading-none">
                {maxW} <span className="text-sm font-normal text-zinc-500">kg</span>
              </p>
            </div>
            {series.length > 1 && (
              <div
                className={cn(
                  "flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-lg",
                  gain > 0
                    ? "bg-green-500/15 text-green-400"
                    : gain < 0
                    ? "bg-red-500/15 text-red-400"
                    : "bg-zinc-800 text-zinc-400"
                )}
              >
                {gain > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : gain < 0 ? <TrendingDown className="w-3.5 h-3.5" /> : null}
                {gain > 0 ? "+" : ""}
                {gain}kg
              </div>
            )}
          </div>

          <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} className="overflow-visible">
            <defs>
              <linearGradient id="evoArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* baseline */}
            <line x1={PAD_X} y1={H - PAD_Y} x2={W - PAD_X} y2={H - PAD_Y} stroke="#27272a" strokeWidth="1" strokeDasharray="3 3" />
            {/* area + glow line */}
            <polyline points={areaPoints} fill="url(#evoArea)" />
            <polyline points={linePoints} fill="none" stroke="#8B5CF6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity="0.25" />
            <polyline points={linePoints} fill="none" stroke="#A78BFA" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {/* dots */}
            {coords.map((c, i) => (
              <g key={i}>
                <circle cx={c.x} cy={c.y} r={i === maxIdx ? 5 : 3.5} fill={i === maxIdx ? "#FF2E9F" : "#A78BFA"} stroke="#0B0F1A" strokeWidth="2" />
                {i === maxIdx && (
                  <text x={c.x} y={c.y - 10} textAnchor="middle" className="fill-fuchsia-400" style={{ fontSize: 10, fontWeight: 700 }}>
                    {c.maxWeight}
                  </text>
                )}
              </g>
            ))}
          </svg>

          <div className="flex items-center justify-between mt-2 text-[10px] text-zinc-600">
            <span>{fmtShortDate(series[0].date)}</span>
            <span className="text-zinc-500">{t("history.sessionsTracked", { count: series.length })}</span>
            <span>{fmtShortDate(series[series.length - 1].date)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────── Recordes (PRs) ───────────
const MEDALS = [
  { ring: "border-yellow-500/50", glow: "shadow-[0_0_18px_rgba(234,179,8,0.25)]", text: "text-yellow-400", bg: "bg-yellow-500/10" },
  { ring: "border-zinc-400/40", glow: "", text: "text-zinc-300", bg: "bg-zinc-400/10" },
  { ring: "border-amber-700/50", glow: "", text: "text-amber-600", bg: "bg-amber-700/10" },
];

function PrsTab({ progress, t }: { progress: TrainingProgress | null; t: ReturnType<typeof useTranslations> }) {
  const prs = progress?.prs ?? [];
  if (prs.length === 0) {
    return <EmptyState icon={Trophy} text={t("history.noPrs")} />;
  }
  return (
    <div className="space-y-2">
      {prs.map((pr, i) => {
        const medal = MEDALS[i];
        return (
          <div
            key={pr.exerciseName}
            className={cn(
              "flex items-center justify-between rounded-2xl border px-4 py-3 transition-colors",
              medal ? `${medal.bg} ${medal.ring} ${medal.glow}` : "bg-surface-card border-zinc-800"
            )}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={cn(
                  "w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 font-bold text-sm",
                  medal ? `${medal.text} bg-black/20` : "text-zinc-500 bg-zinc-800"
                )}
              >
                {i === 0 ? <Trophy className="w-4 h-4" /> : i + 1}
              </div>
              <span className="text-sm text-zinc-100 truncate font-medium">{pr.exerciseName}</span>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              {i === 0 && <Flame className="w-3.5 h-3.5 text-yellow-400" />}
              <span className="text-sm font-bold text-zinc-100 tabular-nums">{pr.maxWeightKg} kg</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
