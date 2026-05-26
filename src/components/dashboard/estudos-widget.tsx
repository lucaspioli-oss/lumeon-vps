"use client";

import { useState, useEffect } from "react";
import { GraduationCap, RotateCcw, Play, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface EstudosWidgetProps {
  onNavigate?: () => void;
}

export function EstudosWidget({ onNavigate }: EstudosWidgetProps) {
  const [weekSessions, setWeekSessions] = useState(0);
  const [weekSeconds, setWeekSeconds] = useState(0);
  const [reviewsDue, setReviewsDue] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch("/api/estudos/stats");
        if (res.ok) {
          const data = await res.json();
          setWeekSessions(data.weekSessions || 0);
          setWeekSeconds(data.weekSeconds || 0);
          setReviewsDue(data.reviewsDueToday || 0);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  const weekHours = Math.round((weekSeconds / 3600) * 10) / 10;

  return (
    <div className="bg-surface-card rounded-xl border border-zinc-800 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-indigo-400" />
          <h3 className="text-sm font-semibold text-zinc-100">Estudos</h3>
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
          <div className="flex gap-2 mb-3">
            <div className="flex-1 bg-zinc-900/50 rounded-lg px-2.5 py-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-xs font-medium text-zinc-300">{weekHours}h</span>
              <span className="text-[10px] text-zinc-600">na semana</span>
            </div>
            <div className="flex-1 bg-zinc-900/50 rounded-lg px-2.5 py-2 flex items-center gap-1.5">
              <span className="text-xs font-bold text-zinc-300">{weekSessions}</span>
              <span className="text-[10px] text-zinc-600">sessões</span>
            </div>
          </div>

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
