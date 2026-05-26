"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Zap, Sparkles, Coins } from "lucide-react";
import { LEVELS, XP_PER_LEVEL_AFTER_MAX } from "@/lib/constants";

interface StatsInsightCardProps {
  totalXp: number;
  totalCoins: number;
  level: number;
  title: string;
  xpToday?: number;
  coinsToday?: number;
}

export function StatsInsightCard({ totalXp, totalCoins, level, title, xpToday = 0, coinsToday = 0 }: StatsInsightCardProps) {
  const t = useTranslations("dashboard");
  const { currentLevelXp, nextLevelXp, progressPct } = useMemo(() => {
    const currentEntry = LEVELS.find((l) => l.level === level);
    const nextEntry = LEVELS.find((l) => l.level === level + 1);

    const currentLevelXp = currentEntry?.xpRequired ?? 0;
    let nextLevelXp: number;

    if (nextEntry) {
      nextLevelXp = nextEntry.xpRequired;
    } else {
      // Level > 10: each level adds XP_PER_LEVEL_AFTER_MAX
      const lastLevel = LEVELS[LEVELS.length - 1];
      const levelsAbove = level - lastLevel.level;
      nextLevelXp = lastLevel.xpRequired + (levelsAbove + 1) * XP_PER_LEVEL_AFTER_MAX;
    }

    const range = nextLevelXp - currentLevelXp;
    const progress = totalXp - currentLevelXp;
    const progressPct = range > 0 ? Math.min((progress / range) * 100, 100) : 100;

    return { currentLevelXp, nextLevelXp, progressPct };
  }, [totalXp, level]);

  return (
    <Card className="p-4 bg-gradient-to-br from-neon-blue/10 to-primary-500/10 border-primary-500/20">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("stats.title")}</h3>
          </div>
          {xpToday > 0 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-500/20 border border-primary-500/30">
              <Sparkles className="w-3 h-3 text-primary-400" />
              <span className="text-xs font-bold text-primary-300">{t("stats.xpToday", { xp: xpToday })}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-1">{t("stats.level")}</p>
            <p className="text-2xl font-bold text-primary-400">{level}</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-500 truncate">{title}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-1">{t("stats.totalXp")}</p>
            <p className="text-2xl font-bold text-purple-400">{totalXp.toLocaleString()}</p>
          </div>
        </div>

        {/* XP Progress Bar */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">{t("stats.nextLevel", { level: level + 1 })}</span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {totalXp.toLocaleString()} / {nextLevelXp.toLocaleString()} XP
            </span>
          </div>
          <div className="relative h-2 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary-500 to-neon-blue rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-zinc-200 dark:border-zinc-700">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{t("stats.coins")}</span>
            <div className="flex items-center gap-3">
              {coinsToday > 0 && (
                <span className="text-xs font-medium text-yellow-500/70">{t("stats.coinsToday", { coins: coinsToday })}</span>
              )}
              <span className="text-lg font-semibold text-yellow-400">{totalCoins}</span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
