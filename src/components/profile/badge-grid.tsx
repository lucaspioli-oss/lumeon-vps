"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { cn } from "@/lib/utils";
import { Trophy, Lock } from "lucide-react";
import { BADGE_RARITY_CONFIG, BADGE_CATEGORY_CONFIG, BADGES } from "@/lib/constants";
import type { BadgeWithStatus, BadgeCategory, BadgeRarity } from "@/types";

interface BadgeGridProps {
  badges: BadgeWithStatus[];
  totalUnlocked: number;
}

const categories = Object.entries(BADGE_CATEGORY_CONFIG)
  .sort(([, a], [, b]) => a.order - b.order) as [BadgeCategory, typeof BADGE_CATEGORY_CONFIG[keyof typeof BADGE_CATEGORY_CONFIG]][];

// Resolve nome/descrição localizados de um badge pelo id estável,
// caindo no texto PT do badge quando a chave não existir no namespace.
function localizeBadge(
  badge: BadgeWithStatus,
  tg: ReturnType<typeof useTranslations>
): { name: string; description: string } {
  const nameKey = `badges.${badge.id}.name`;
  const descKey = `badges.${badge.id}.description`;
  return {
    name: tg.has(nameKey) ? tg(nameKey) : badge.name,
    description: tg.has(descKey) ? tg(descKey) : badge.description,
  };
}

export function BadgeGrid({ badges, totalUnlocked }: BadgeGridProps) {
  const t = useTranslations("profile");
  const tg = useTranslations("gamification");
  const [selectedCategory, setSelectedCategory] = useState<BadgeCategory | "all">("all");

  const filtered = selectedCategory === "all"
    ? badges
    : badges.filter(b => b.category === selectedCategory);

  // Separar: unlocked primeiro (ordenados por data), locked depois
  const unlocked = filtered.filter(b => b.unlocked).sort((a, b) => {
    if (a.unlockedAt && b.unlockedAt) return new Date(b.unlockedAt).getTime() - new Date(a.unlockedAt).getTime();
    return 0;
  });
  const locked = filtered.filter(b => !b.unlocked);
  const sorted = [...unlocked, ...locked];

  return (
    <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 mb-8">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-yellow-500/10">
          <Trophy className="w-5 h-5 text-yellow-500" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">{t("badges.title")}</h2>
          <p className="text-sm text-zinc-500">{t("badges.unlockedCount", { unlocked: totalUnlocked, total: BADGES.length })}</p>
        </div>
      </div>

      {/* Category filters */}
      <div className="flex flex-wrap gap-2 mb-5">
        <button
          onClick={() => setSelectedCategory("all")}
          className={cn(
            "px-3 py-1.5 rounded-full text-xs font-medium transition-colors border",
            selectedCategory === "all"
              ? "bg-primary-500/20 border-primary-500/40 text-primary-300"
              : "bg-zinc-800/50 border-zinc-700/50 text-zinc-400 hover:text-zinc-300"
          )}
        >
          {t("badges.filterAll")}
        </button>
        {categories.map(([key, config]) => (
          <button
            key={key}
            onClick={() => setSelectedCategory(key)}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-medium transition-colors border",
              selectedCategory === key
                ? "bg-primary-500/20 border-primary-500/40 text-primary-300"
                : "bg-zinc-800/50 border-zinc-700/50 text-zinc-400 hover:text-zinc-300"
            )}
          >
            {config.icon} {config.label}
          </button>
        ))}
      </div>

      {/* Badge grid */}
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-3">
        {sorted.map((badge) => (
          <BadgeCard key={badge.id} badge={badge} {...localizeBadge(badge, tg)} />
        ))}
      </div>

      {sorted.length === 0 && (
        <p className="text-center text-zinc-500 text-sm py-8">
          {t("badges.emptyCategory")}
        </p>
      )}
    </div>
  );
}

function BadgeCard({ badge, name, description }: { badge: BadgeWithStatus; name: string; description: string }) {
  const [showTooltip, setShowTooltip] = useState(false);
  const intlLocale = useIntlLocale();
  const rarityConfig = BADGE_RARITY_CONFIG[badge.rarity];

  if (!badge.unlocked) {
    return (
      <div
        className="relative group aspect-square rounded-xl bg-zinc-800/50 border-2 border-dashed border-zinc-700/50 flex flex-col items-center justify-center p-2 cursor-default"
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
      >
        {badge.secret ? (
          <span className="text-2xl text-zinc-600">???</span>
        ) : (
          <>
            <Lock className="w-5 h-5 text-zinc-600 mb-1" />
            <span className="text-[10px] text-zinc-600 text-center leading-tight">{name}</span>
          </>
        )}

        {/* Tooltip */}
        {showTooltip && !badge.secret && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 w-48 pointer-events-none">
            <div className="bg-surface-base border border-zinc-700 rounded-lg px-3 py-2 shadow-lg">
              <p className="text-xs font-medium text-zinc-100 mb-1">{name}</p>
              <p className="text-[10px] text-zinc-400">{description}</p>
              <p className={cn("text-[10px] mt-1 font-medium", {
                "text-zinc-400": badge.rarity === "comum",
                "text-blue-400": badge.rarity === "raro",
                "text-purple-400": badge.rarity === "epico",
                "text-yellow-400": badge.rarity === "lendario",
              })}>
                {rarityConfig.label}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative group aspect-square rounded-xl border-2 flex flex-col items-center justify-center p-2 cursor-default transition-all hover:scale-105",
        "bg-gradient-to-br",
        {
          "border-zinc-400 from-zinc-500/20 to-zinc-600/20": badge.rarity === "comum",
          "border-blue-400 shadow-md shadow-blue-500/30 from-blue-500/20 to-blue-600/20": badge.rarity === "raro",
          "border-purple-400 shadow-md shadow-purple-500/30 from-purple-500/20 to-purple-600/20": badge.rarity === "epico",
          "border-yellow-400 shadow-md shadow-yellow-500/30 from-yellow-500/20 to-yellow-600/20": badge.rarity === "lendario",
        }
      )}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <span className="text-3xl mb-1">{badge.icon}</span>
      <p className="text-[10px] font-medium text-zinc-200 text-center leading-tight">{name}</p>

      {/* Tooltip */}
      {showTooltip && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 w-48 pointer-events-none">
          <div className="bg-surface-base border border-zinc-700 rounded-lg px-3 py-2 shadow-lg">
            <p className="text-xs font-medium text-zinc-100 mb-1">{name}</p>
            <p className="text-[10px] text-zinc-400 mb-1">{description}</p>
            <div className="flex items-center justify-between">
              <span className={cn("text-[10px] font-medium", {
                "text-zinc-400": badge.rarity === "comum",
                "text-blue-400": badge.rarity === "raro",
                "text-purple-400": badge.rarity === "epico",
                "text-yellow-400": badge.rarity === "lendario",
              })}>
                {rarityConfig.label}
              </span>
              {badge.unlockedAt && (
                <span className="text-[10px] text-zinc-500">
                  {new Date(badge.unlockedAt).toLocaleDateString(intlLocale)}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
