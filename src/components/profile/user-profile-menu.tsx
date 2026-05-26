"use client";

import { useState, useRef, useEffect } from "react";
import { Sparkles, Coins, Flame } from "lucide-react";
import { useTranslations } from "next-intl";
import { UserAvatar } from "./user-avatar";
import { UserProfileDropdown } from "./user-profile-dropdown";
import { BugReportModal } from "@/components/bug-report/bug-report-modal";
import { signOut } from "next-auth/react";

interface UserStats {
  name: string;
  imageUrl?: string;
  level: number;
  currentXp: number;
  xpNeeded: number;
  xpProgress: number;
  totalXp: number;
  totalCoins: number;
  globalStreak: number;
  title: string;
}

interface UserProfileMenuProps {
  user: UserStats;
  badges?: any[];
}

export function UserProfileMenu({ user, badges = [] }: UserProfileMenuProps) {
  const t = useTranslations("profile");
  const [isOpen, setIsOpen] = useState(false);
  const [bugReportOpen, setBugReportOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fecha dropdown ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleLogout = async () => {
    await signOut({ callbackUrl: "/login" });
  };

  const formatNumber = (num: number) => {
    if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
    return num.toString();
  };

  return (
    <div ref={dropdownRef} className="relative">
      {/* Desktop View */}
      <div className="hidden lg:flex items-center gap-4">
        {/* Stats rápidos */}
        <div className="flex items-center gap-3">
          {/* XP */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/20">
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            <span className="text-xs font-semibold text-purple-300">
              {formatNumber(user.totalXp)}
            </span>
          </div>

          {/* Moedas */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
            <Coins className="w-3.5 h-3.5 text-yellow-400" />
            <span className="text-xs font-semibold text-yellow-300">
              {formatNumber(user.totalCoins)}
            </span>
          </div>

          {/* Streak */}
          {user.globalStreak > 0 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/10 border border-orange-500/20">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              <span className="text-xs font-semibold text-orange-300">{user.globalStreak}</span>
            </div>
          )}
        </div>

        {/* Avatar + Nome (clicável) */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-3 px-3 py-2 rounded-xl transition-all group"
        >
          <div className="text-right">
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 group-hover:text-primary-400 transition-colors">
              {user.name}
            </p>
            <p className="text-xs text-zinc-500">{t("menu.levelShort", { level: user.level })}</p>
          </div>
          <UserAvatar
            name={user.name}
            imageUrl={user.imageUrl}
            level={user.level}
            xpProgress={user.xpProgress}
            size="md"
            showRing={true}
            className="transition-all"
          />
        </button>
      </div>

      {/* Mobile View */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="lg:hidden flex items-center gap-2 p-0.5"
        aria-label={t("menu.profile")}
      >
        <UserAvatar
          name={user.name}
          imageUrl={user.imageUrl}
          level={user.level}
          xpProgress={user.xpProgress}
          size="sm"
          showRing={true}
        />
      </button>

      {/* Dropdown */}
      {isOpen && (
        <UserProfileDropdown
          user={user}
          badges={badges}
          onLogout={handleLogout}
          onClose={() => setIsOpen(false)}
          onBugReport={() => { setIsOpen(false); setBugReportOpen(true); }}
        />
      )}

      <BugReportModal isOpen={bugReportOpen} onClose={() => setBugReportOpen(false)} />
    </div>
  );
}
