"use client";

import type { CardioStats } from "@/types/training";

interface CardioStatsCardProps {
  stats: CardioStats;
}

function formatPace(totalSeconds: number | null): string {
  if (!totalSeconds) return "--:--";
  const min = Math.floor(totalSeconds / 60);
  const sec = totalSeconds % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
}

function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)}km`;
  }
  return `${Math.round(meters)}m`;
}

export function CardioStatsCard({ stats }: CardioStatsCardProps) {
  return (
    <div className="bg-surface-card rounded-2xl border border-zinc-800 p-4">
      <h3 className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-3">
        Resumo Cardio
      </h3>
      <div className="grid grid-cols-2 gap-3">
        {/* Week Distance */}
        <div className="bg-zinc-900/50 rounded-xl p-3">
          <p className="text-2xl font-bold text-zinc-100">
            {formatDistance(stats.weekDistanceM)}
          </p>
          <p className="text-[11px] text-zinc-500">esta semana</p>
        </div>

        {/* Week Sessions */}
        <div className="bg-zinc-900/50 rounded-xl p-3">
          <p className="text-2xl font-bold text-zinc-100">
            {stats.weekSessions}
          </p>
          <p className="text-[11px] text-zinc-500">sessões na semana</p>
        </div>

        {/* Avg Pace */}
        <div className="bg-zinc-900/50 rounded-xl p-3">
          <p className="text-2xl font-bold text-zinc-100">
            {formatPace(stats.avgPaceSec)}
          </p>
          <p className="text-[11px] text-zinc-500">pace médio /km</p>
        </div>

        {/* Total Distance */}
        <div className="bg-zinc-900/50 rounded-xl p-3">
          <p className="text-2xl font-bold text-zinc-100">
            {formatDistance(stats.totalDistanceM)}
          </p>
          <p className="text-[11px] text-zinc-500">total acumulado</p>
        </div>
      </div>
    </div>
  );
}
