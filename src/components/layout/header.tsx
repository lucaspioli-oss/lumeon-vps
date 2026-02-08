"use client";

import Link from "next/link";
import { Settings, Sparkles, Coins, Flame, Shield } from "lucide-react";
import { getLevelInfo, formatXp } from "@/lib/levels";
import { UserProfileMenu } from "@/components/profile/user-profile-menu";
import type { UserStats } from "@/types";

interface HeaderProps {
  stats?: UserStats | null;
  title?: string;
}

export function Header({ stats, title }: HeaderProps) {
  const levelInfo = stats ? getLevelInfo(stats.totalXp) : null;

  // Prepara dados para o UserProfileMenu
  const userProfileData = stats
    ? {
        name: "Usuário", // TODO: pegar do session
        level: levelInfo?.level ?? 1,
        currentXp: levelInfo?.xpProgress ?? 0,
        xpNeeded: levelInfo?.xpNeeded ?? 100,
        xpProgress: levelInfo?.progressPercentage ?? 0,
        totalXp: stats.totalXp,
        totalCoins: stats.totalCoins,
        globalStreak: stats.globalStreak,
        title: levelInfo?.title ?? "Iniciante",
      }
    : null;

  return (
    <header className="sticky top-0 z-30 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-lg border-b border-zinc-200 dark:border-zinc-800 shadow-sm">
      {/* Desktop Header */}
      <div className="hidden lg:block max-w-7xl mx-auto px-6 py-3">
        <div className="flex items-center justify-between">
          {title ? (
            <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{title}</h1>
          ) : (
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-black text-zinc-900 dark:text-zinc-100">LifeQuest</h1>
            </div>
          )}

          {/* User Profile Menu */}
          {userProfileData && <UserProfileMenu user={userProfileData} />}
        </div>
      </div>

      {/* Mobile Header */}
      <div className="lg:hidden max-w-md mx-auto px-4 py-3">
        {title ? (
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{title}</h1>
            <Link
              href="/settings"
              className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Settings className="w-5 h-5 text-zinc-500" />
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Linha 1: Nível + Stats + Settings */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                {/* Nível e Título */}
                {levelInfo && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex-shrink-0">
                    <Shield className="w-4 h-4 text-primary-600 dark:text-primary-400 flex-shrink-0" />
                    <span className="text-sm font-bold text-primary-700 dark:text-primary-300 whitespace-nowrap">
                      {levelInfo.level}
                    </span>
                  </div>
                )}

                {/* Streak */}
                {stats && stats.globalStreak > 0 && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-orange-500 to-orange-600 shadow-sm shadow-orange-500/30 flex-shrink-0">
                    <Flame className="w-4 h-4 text-white flex-shrink-0" />
                    <span className="text-sm font-bold text-white whitespace-nowrap">
                      {stats.globalStreak}
                    </span>
                  </div>
                )}

                {/* XP */}
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex-shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 flex-shrink-0" />
                  <span className="text-sm font-semibold text-purple-700 dark:text-purple-300 whitespace-nowrap">
                    {formatXp(stats?.totalXp ?? 0)}
                  </span>
                </div>

                {/* Moedas */}
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-yellow-100 dark:bg-yellow-900/30 flex-shrink-0">
                  <Coins className="w-3.5 h-3.5 text-yellow-600 dark:text-yellow-400 flex-shrink-0" />
                  <span className="text-sm font-semibold text-yellow-700 dark:text-yellow-300 whitespace-nowrap">
                    {stats?.totalCoins ?? 0}
                  </span>
                </div>
              </div>

              {/* Settings */}
              <Link
                href="/settings"
                className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex-shrink-0"
              >
                <Settings className="w-5 h-5 text-zinc-500 flex-shrink-0" />
              </Link>
            </div>

            {/* Linha 2: Barra de XP + Título */}
            {levelInfo && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 whitespace-nowrap truncate max-w-[80px]" title={levelInfo.title}>
                  {levelInfo.title}
                </span>
                <div className="flex-1 min-w-0 h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-primary-500 to-primary-400 rounded-full transition-all duration-500"
                    style={{ width: `${levelInfo.progressPercentage}%` }}
                  />
                </div>
                <span className="text-xs text-zinc-400 dark:text-zinc-500 whitespace-nowrap flex-shrink-0">
                  {levelInfo.xpProgress}/{levelInfo.xpNeeded}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
