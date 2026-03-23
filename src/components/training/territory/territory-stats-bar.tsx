"use client";

import { Trophy } from "lucide-react";
import type { TerritoryStats } from "@/types/training";

interface TerritoryStatsBarProps {
  stats: TerritoryStats;
  onShowLeaderboard: () => void;
}

export function TerritoryStatsBar({ stats, onShowLeaderboard }: TerritoryStatsBarProps) {
  return (
    <div className="bg-surface-card rounded-2xl border border-zinc-800 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div>
            <p className="text-2xl font-bold text-zinc-100">{stats.totalHexes}</p>
            <p className="text-[11px] text-zinc-500">hexágonos</p>
          </div>
          <div className="w-px h-8 bg-zinc-800" />
          <div>
            <p className="text-lg font-semibold text-zinc-200">#{stats.rank || "—"}</p>
            <p className="text-[11px] text-zinc-500">ranking</p>
          </div>
          {stats.hexesStolen > 0 && (
            <>
              <div className="w-px h-8 bg-zinc-800" />
              <div>
                <p className="text-lg font-semibold text-red-400">{stats.hexesStolen}</p>
                <p className="text-[11px] text-zinc-500">roubados</p>
              </div>
            </>
          )}
        </div>

        <button
          onClick={onShowLeaderboard}
          className="p-2.5 rounded-xl bg-primary-500/10 text-primary-400 hover:bg-primary-500/20 transition-colors"
          title="Leaderboard"
        >
          <Trophy className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
