"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Coins, Flame, Shield, Zap } from "lucide-react";
import { getLevelInfo, formatXp } from "@/lib/levels";
import { UserProfileMenu } from "@/components/profile/user-profile-menu";
import { NotificationBell } from "@/components/layout/notification-bell";
import { MessageBell } from "@/components/layout/message-bell";
import { LanguageSwitcherCompact } from "@/components/layout/language-switcher-compact";
import type { UserStats } from "@/types";

interface HeaderProps {
  stats?: UserStats | null;
  title?: string;
  streakAtRisk?: boolean;
  userName?: string | null;
  userImage?: string | null;
}

export function Header({ stats, title, streakAtRisk = false, userName, userImage }: HeaderProps) {
  const t = useTranslations("layout");
  const levelInfo = stats ? getLevelInfo(stats.totalXp) : null;
  const [showUpgrade, setShowUpgrade] = useState(false);

  useEffect(() => {
    fetch("/api/stripe/status")
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data && !data.active && data.status !== "active") {
          setShowUpgrade(true);
        }
      })
      .catch(() => {});
  }, []);

  // Prepara dados para o UserProfileMenu
  const userProfileData = stats
    ? {
        name: userName || "Usuário",
        imageUrl: userImage || undefined,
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
    <header id="tutorial-header" className="sticky top-0 z-30 bg-white/90 dark:bg-surface-base/90 backdrop-blur-lg border-b border-zinc-200 dark:border-slate-700/60 shadow-sm">
      {/* Desktop Header */}
      <div className="hidden lg:block max-w-7xl mx-auto px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/dash">
              <Image src="/logo-lumeon-light.png" alt="Lumeon" width={600} height={122} className="h-[24px] w-auto dark:hidden" priority />
              <Image src="/logo-lumeon.png" alt="Lumeon" width={600} height={122} className="h-[24px] w-auto hidden dark:block" priority />
            </Link>
            {title && (
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{title}</h1>
            )}
          </div>
          <div className="flex items-center gap-2">
            {showUpgrade && (
              <Link
                href="/assinatura"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-primary-500 to-primary-600 text-white text-sm font-semibold shadow-sm shadow-primary-500/30 hover:from-primary-600 hover:to-primary-700 transition-all"
              >
                <Zap className="w-3.5 h-3.5" />
                {t("upgrade")}
              </Link>
            )}
            <LanguageSwitcherCompact />
            <MessageBell />
            <NotificationBell />
            {userProfileData && <UserProfileMenu user={userProfileData} />}
          </div>
        </div>
      </div>

      {/* Mobile Header */}
      <div className="lg:hidden max-w-md mx-auto px-4 pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-3">
        {title ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Link href="/dash">
                <Image src="/logo-lumeon-light.png" alt="Lumeon" width={600} height={122} className="h-[20px] w-auto dark:hidden" priority />
                <Image src="/logo-lumeon.png" alt="Lumeon" width={600} height={122} className="h-[18px] w-auto hidden dark:block" priority />
              </Link>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{title}</h1>
            </div>
            <div className="flex items-center gap-1.5">
              {showUpgrade && (
                <Link
                  href="/assinatura"
                  className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-gradient-to-r from-primary-500 to-primary-600 text-white text-xs font-semibold shadow-sm shadow-primary-500/30"
                >
                  <Zap className="w-3 h-3" />
                  {t("upgrade")}
                </Link>
              )}
              <LanguageSwitcherCompact />
              {userProfileData && <UserProfileMenu user={userProfileData} />}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Linha 1: Nível + Streak + Coins + Actions */}
            <div id="tutorial-stats" className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {/* Nível */}
                {levelInfo && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex-shrink-0">
                    <Shield className="w-4 h-4 text-primary-600 dark:text-primary-400 flex-shrink-0" />
                    <span className="text-sm font-bold text-primary-700 dark:text-primary-300">
                      {levelInfo.level}
                    </span>
                  </div>
                )}

                {/* Streak */}
                {stats && stats.globalStreak > 0 && (
                  <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-orange-600 shadow-sm shadow-orange-500/30 flex-shrink-0 ${streakAtRisk ? 'animate-pulse' : ''}`}>
                    <Flame className="w-4 h-4 text-white flex-shrink-0" />
                    <span className="text-sm font-bold text-white">
                      {stats.globalStreak}
                    </span>
                  </div>
                )}

                {/* Moedas */}
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-yellow-100 dark:bg-yellow-900/30 flex-shrink-0">
                  <Coins className="w-4 h-4 text-yellow-600 dark:text-yellow-400 flex-shrink-0" />
                  <span className="text-sm font-semibold text-yellow-700 dark:text-yellow-300">
                    {stats?.totalCoins ?? 0}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {showUpgrade && (
                  <Link
                    href="/assinatura"
                    className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-gradient-to-r from-primary-500 to-primary-600 text-white text-xs font-semibold shadow-sm shadow-primary-500/30"
                  >
                    <Zap className="w-3 h-3" />
                    Upgrade
                  </Link>
                )}
                <MessageBell />
                <NotificationBell />
                {userProfileData && <UserProfileMenu user={userProfileData} />}
              </div>
            </div>

            {/* Linha 2: Barra de XP compacta */}
            {levelInfo && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 whitespace-nowrap" title={levelInfo.title}>
                  {levelInfo.title}
                </span>
                <div className="flex-1 min-w-0 h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-primary-500 to-primary-400 rounded-full transition-all duration-500"
                    style={{ width: `${levelInfo.progressPercentage}%` }}
                  />
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-500 whitespace-nowrap flex-shrink-0">
                  {formatXp(stats?.totalXp ?? 0)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
