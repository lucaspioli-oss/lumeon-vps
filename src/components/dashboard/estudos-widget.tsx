"use client";

import { useState, useEffect } from "react";
import { GraduationCap, RotateCcw, Play, Clock, Flame } from "lucide-react";
import { cn } from "@/lib/utils";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface EstudosWidgetProps {
  onNavigate?: () => void;
}

interface WidgetStats {
  weekSessions: number;
  weekSeconds: number;
  streakDays: number;
  weeklyGoalHours: number | null;
  reviewsDueToday: number;
  suggestion: { name: string; color: string | null } | null;
}

export function EstudosWidget({ onNavigate }: EstudosWidgetProps) {
  const [stats, setStats] = useState<WidgetStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch("/api/estudos/stats");
        if (res.ok) {
          const data = await res.json();
          setStats({
            weekSessions: data.weekSessions || 0,
            weekSeconds: data.weekSeconds || 0,
            streakDays: data.streakDays || 0,
            weeklyGoalHours: data.weeklyGoalHours ?? null,
            reviewsDueToday: data.reviewsDueToday || 0,
            suggestion: data.suggestion ?? null,
          });
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  const weekHours = stats ? Math.round((stats.weekSeconds / 3600) * 10) / 10 : 0;
  const goalPct =
    stats?.weeklyGoalHours && stats.weeklyGoalHours > 0
      ? Math.min(100, Math.round((stats.weekSeconds / (stats.weeklyGoalHours * 3600)) * 100))
      : null;
  const reviewsDue = stats?.reviewsDueToday ?? 0;

  return (
    <div className="bg-surface-card rounded-xl border border-zinc-800 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-indigo-400" />
          <h3 className="text-sm font-semibold text-zinc-100">Estudos</h3>
          {stats && stats.streakDays > 1 && (
            <span className="flex items-center gap-0.5 text-xs font-bold text-amber-400">
              <Flame className="w-3 h-3" /> {stats.streakDays}
            </span>
          )}
        </div>
        {reviewsDue > 0 && (
          <div className="flex items-center gap-1">
            <RotateCcw className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-xs font-bold text-indigo-300">{reviewsDue} hoje</span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <DotSpinner size="sm" className="text-zinc-600" />
        </div>
      ) : (
        <>
          {stats?.suggestion && (
            <div className="mb-2.5 flex items-center gap-1.5 text-xs text-zinc-400">
              <span>Agora no ciclo:</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: stats.suggestion.color ?? "#8B5CF6" }}
                />
                {stats.suggestion.name}
              </span>
            </div>
          )}

          <div className="flex gap-2 mb-3">
            <div className="flex-1 bg-zinc-900/50 rounded-lg px-2.5 py-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-xs font-medium text-zinc-300">{weekHours}h</span>
              <span className="text-[10px] text-zinc-600">
                {stats?.weeklyGoalHours ? `de ${stats.weeklyGoalHours}h` : "na semana"}
              </span>
            </div>
            <div className="flex-1 bg-zinc-900/50 rounded-lg px-2.5 py-2 flex items-center gap-1.5">
              <span className="text-xs font-bold text-zinc-300">{stats?.weekSessions ?? 0}</span>
              <span className="text-[10px] text-zinc-600">sessões</span>
            </div>
          </div>

          {goalPct !== null && (
            <div className="mb-3 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className={cn(
                  "h-full transition-all",
                  goalPct >= 100
                    ? "bg-gradient-to-r from-emerald-500 to-emerald-400"
                    : "bg-gradient-to-r from-indigo-500 to-violet-400",
                )}
                style={{ width: `${goalPct}%` }}
              />
            </div>
          )}

          <button
            onClick={onNavigate}
            className={cn(
              "w-full flex items-center justify-center gap-2 py-2 rounded-xl text-sm font-medium transition-all",
              "bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25 active:scale-[0.98]",
            )}
          >
            <Play className="w-3.5 h-3.5" />
            {reviewsDue > 0 ? "Revisar e estudar" : "Estudar agora"}
          </button>
        </>
      )}
    </div>
  );
}
