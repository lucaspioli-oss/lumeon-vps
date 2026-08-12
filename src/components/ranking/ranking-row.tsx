"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatXp } from "@/lib/levels";
import { cn } from "@/lib/utils";
import type { RankingEntry } from "@/types";
import { SpecialTitleBadge, isLegendTitle } from "./special-title-badge";

interface RankingRowProps {
  entry: RankingEntry;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export function RankingRow({ entry }: RankingRowProps) {
  const t = useTranslations("ranking");
  const legend = isLegendTitle(entry.specialTitle);
  const content = (
    <div
      className={cn(
        "flex items-center gap-3 p-3 rounded-xl border transition-colors",
        legend
          ? "rank-legend-card bg-white dark:bg-surface-card"
          : entry.isCurrentUser
          ? "border-primary-500/50 bg-primary-500/5"
          : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface-card hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
      )}
    >
      {/* Rank */}
      <span className={cn(
        "w-8 text-sm font-bold text-center shrink-0",
        entry.rank <= 10 ? "text-yellow-500" : "text-zinc-500"
      )}>
        {t("rankSuffix", { rank: entry.rank })}
      </span>

      {/* Avatar */}
      <div className={cn("shrink-0", legend && "rank-legend-frame")}>
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center overflow-hidden">
          {entry.image ? (
            <img src={entry.image} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="text-white text-xs font-bold">
              {getInitials(entry.name || "?")}
            </span>
          )}
        </div>
      </div>

      {/* Name + Username */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className={cn(
            "text-sm font-medium truncate",
            legend
              ? "rank-legend-name"
              : entry.isCurrentUser ? "text-primary-400" : "text-zinc-800 dark:text-zinc-100"
          )}>
            {entry.name || t("fallbackUser")}
          </p>
          {entry.specialTitle && <SpecialTitleBadge title={entry.specialTitle} />}
          {entry.isCurrentUser && (
            <span className="text-[10px] font-bold text-primary-400 bg-primary-500/10 px-1.5 py-0.5 rounded-full shrink-0">
              {t("you")}
            </span>
          )}
        </div>
        {entry.username && (
          <p className="text-xs text-zinc-500 truncate">@{entry.username}</p>
        )}
      </div>

      {/* Level */}
      <span className="text-[10px] font-medium text-zinc-500 shrink-0 hidden sm:block">
        {t("levelShort", { level: entry.level })}
      </span>

      {/* XP */}
      <div className="flex items-center gap-1 shrink-0">
        <Sparkles className="w-3 h-3 text-purple-400" />
        <span className="text-xs font-bold text-purple-400">{formatXp(entry.totalXp)}</span>
      </div>

      {/* Streak */}
      {entry.globalStreak > 0 && (
        <span className="text-xs text-orange-400 shrink-0">
          🔥{entry.globalStreak}
        </span>
      )}
    </div>
  );

  if (entry.username && !entry.isCurrentUser) {
    return (
      <Link href={`/u/${entry.username}`} className="block">
        {content}
      </Link>
    );
  }

  return content;
}
