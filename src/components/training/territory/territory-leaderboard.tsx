"use client";

import type { TerritoryLeaderboardEntry } from "@/types/training";

interface TerritoryLeaderboardProps {
  entries: TerritoryLeaderboardEntry[];
}

const RANK_STYLES: Record<number, string> = {
  1: "text-amber-400",
  2: "text-zinc-300",
  3: "text-amber-700",
};

const RANK_ICONS: Record<number, string> = {
  1: "🥇",
  2: "🥈",
  3: "🥉",
};

export function TerritoryLeaderboard({ entries }: TerritoryLeaderboardProps) {
  return (
    <div className="bg-surface-card rounded-2xl border border-zinc-800 p-4">
      <h3 className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-3">
        Ranking de Amigos
      </h3>
      <div className="space-y-2">
        {entries.map((entry) => (
          <div
            key={entry.userId}
            className={`flex items-center gap-3 p-2.5 rounded-xl ${
              entry.isCurrentUser
                ? "bg-primary-500/10 border border-primary-500/20"
                : "bg-zinc-900/30"
            }`}
          >
            {/* Rank */}
            <div className="w-8 text-center">
              {RANK_ICONS[entry.rank] ? (
                <span className="text-lg">{RANK_ICONS[entry.rank]}</span>
              ) : (
                <span className={`text-sm font-bold ${RANK_STYLES[entry.rank] || "text-zinc-500"}`}>
                  #{entry.rank}
                </span>
              )}
            </div>

            {/* Avatar */}
            <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 overflow-hidden">
              {entry.image ? (
                <img src={entry.image} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs text-zinc-500">
                  {(entry.name || entry.username || "?").charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            {/* Name */}
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-medium truncate ${entry.isCurrentUser ? "text-primary-400" : "text-zinc-200"}`}>
                {entry.name || entry.username || "Anônimo"}
                {entry.isCurrentUser && <span className="text-zinc-500 ml-1">(você)</span>}
              </p>
            </div>

            {/* Hex Count */}
            <div className="text-right shrink-0">
              <p className="text-sm font-bold text-zinc-100">{entry.hexCount}</p>
              <p className="text-[10px] text-zinc-600">hexes</p>
            </div>
          </div>
        ))}

        {entries.length === 0 && (
          <p className="text-sm text-zinc-500 text-center py-4">
            Adicione amigos para competir!
          </p>
        )}
      </div>
    </div>
  );
}
