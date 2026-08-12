"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { UserAvatar } from "@/components/profile/user-avatar";
import { formatXp, getLevelInfo } from "@/lib/levels";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RankingEntry } from "@/types";
import { SpecialTitleBadge, isLegendTitle } from "./special-title-badge";

interface PodiumProps {
  first: RankingEntry | null;
  second: RankingEntry | null;
  third: RankingEntry | null;
  currentUserId: string;
}

function PodiumPosition({
  entry,
  position,
  currentUserId,
}: {
  entry: RankingEntry | null;
  position: 1 | 2 | 3;
  currentUserId: string;
}) {
  const t = useTranslations("ranking");
  if (!entry) {
    // Empty placeholder
    return (
      <div className="flex flex-col items-center">
        <div
          className={cn(
            "rounded-full border-2 border-dashed border-zinc-700 flex items-center justify-center",
            position === 1 ? "w-20 h-20" : "w-16 h-16"
          )}
        >
          <span className="text-zinc-600 text-lg">?</span>
        </div>
        <div
          className={cn(
            "w-full rounded-t-lg mt-3",
            position === 1 ? "h-20 bg-gradient-to-t from-yellow-600/30 to-yellow-400/10" :
            position === 2 ? "h-14 bg-gradient-to-t from-zinc-500/30 to-zinc-400/10" :
            "h-10 bg-gradient-to-t from-amber-700/30 to-amber-600/10"
          )}
        />
      </div>
    );
  }

  const isCurrentUser = entry.userId === currentUserId;
  const levelInfo = getLevelInfo(entry.totalXp);
  const legend = isLegendTitle(entry.specialTitle);

  const medal = position === 1 ? "🥇" : position === 2 ? "🥈" : "🥉";
  const avatarSize = position === 1 ? "lg" as const : "md" as const;
  const barHeight = position === 1 ? "h-20" : position === 2 ? "h-14" : "h-10";
  const barGradient =
    position === 1 ? "from-yellow-600/40 to-yellow-400/10" :
    position === 2 ? "from-zinc-500/40 to-zinc-400/10" :
    "from-amber-700/40 to-amber-600/10";

  const content = (
    <>
      {/* Medal */}
      <span className="text-2xl mb-1">{medal}</span>

      {/* Avatar */}
      <div className={cn(
        "relative",
        legend && "rank-legend-frame",
        isCurrentUser && !legend && "ring-2 ring-primary-500/60 rounded-full"
      )}>
        <UserAvatar
          name={entry.name || "?"}
          imageUrl={entry.image || undefined}
          level={entry.level}
          xpProgress={levelInfo.progressPercentage}
          size={avatarSize}
          showRing={position === 1 && !legend}
        />
      </div>

      {/* Name */}
      <p className={cn(
        "font-bold truncate max-w-[100px] text-center mt-2",
        position === 1 ? "text-sm" : "text-xs",
        legend
          ? "rank-legend-name"
          : isCurrentUser ? "text-primary-400" : "text-zinc-800 dark:text-zinc-100"
      )}>
        {entry.name || t("fallbackUser")}
      </p>

      {/* Special title */}
      {entry.specialTitle && (
        <div className="mt-1">
          <SpecialTitleBadge title={entry.specialTitle} />
        </div>
      )}

      {/* Username */}
      {entry.username && (
        <p className="text-[10px] text-zinc-500 truncate max-w-[90px]">@{entry.username}</p>
      )}

      {/* Level */}
      <p className="text-[10px] text-zinc-500 mt-0.5">{t("podiumLevel", { level: entry.level, title: entry.title })}</p>

      {/* XP */}
      <div className="flex items-center gap-1 mt-1">
        <Sparkles className="w-3 h-3 text-purple-400" />
        <span className="text-xs font-bold text-purple-400">{formatXp(entry.totalXp)}</span>
      </div>

      {/* Streak */}
      {entry.globalStreak > 0 && (
        <span className="text-[10px] text-orange-400 mt-0.5">🔥 {entry.globalStreak}</span>
      )}

      {/* Podium bar */}
      <div className={cn(
        "w-full rounded-t-lg mt-3 bg-gradient-to-t",
        barHeight,
        barGradient
      )} />
    </>
  );

  const wrapperClass = cn(
    "flex flex-col items-center",
    position === 1 && "order-2",
    position === 2 && "order-1",
    position === 3 && "order-3"
  );

  if (entry.username) {
    return (
      <Link href={`/u/${entry.username}`} className={wrapperClass}>
        {content}
      </Link>
    );
  }

  return <div className={wrapperClass}>{content}</div>;
}

export function Podium({ first, second, third, currentUserId }: PodiumProps) {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-neon-blue/10 via-primary-500/5 to-transparent border border-zinc-200 dark:border-zinc-800 p-6 mb-4">
      <div className="flex items-end justify-center gap-4">
        <PodiumPosition entry={second} position={2} currentUserId={currentUserId} />
        <PodiumPosition entry={first} position={1} currentUserId={currentUserId} />
        <PodiumPosition entry={third} position={3} currentUserId={currentUserId} />
      </div>
    </div>
  );
}
