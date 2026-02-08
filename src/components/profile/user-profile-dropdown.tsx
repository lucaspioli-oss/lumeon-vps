"use client";

import { Trophy, User, Settings, LogOut, Award, TrendingUp } from "lucide-react";
import Link from "next/link";
import { UserAvatar } from "./user-avatar";

interface UserStats {
  name: string;
  level: number;
  currentXp: number;
  xpNeeded: number;
  xpProgress: number; // percentage
  totalCoins: number;
  globalStreak: number;
  title: string;
}

interface Badge {
  id: string;
  name: string;
  icon: string;
  description: string;
  unlockedAt?: Date;
}

interface UserProfileDropdownProps {
  user: UserStats;
  badges?: Badge[];
  onLogout: () => void;
  onClose: () => void;
}

export function UserProfileDropdown({
  user,
  badges = [],
  onLogout,
  onClose,
}: UserProfileDropdownProps) {
  const recentBadges = badges.slice(0, 5);

  return (
    <div className="absolute top-full right-0 mt-2 w-80 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in slide-in-from-top-2 duration-200">
      {/* Header - Resumo */}
      <div className="relative p-6 bg-gradient-to-br from-primary-500/10 to-purple-500/10 border-b border-zinc-800">
        <div className="flex items-start gap-4">
          <UserAvatar
            name={user.name}
            level={user.level}
            xpProgress={user.xpProgress}
            size="lg"
            showRing={true}
          />
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-lg text-zinc-100 truncate">{user.name}</h3>
            <p className="text-sm text-zinc-400">{user.title}</p>
            <div className="mt-2 flex items-center gap-2">
              <div className="px-2 py-0.5 rounded-full bg-yellow-500/20 border border-yellow-500/30">
                <span className="text-xs font-bold text-yellow-400">Nv. {user.level}</span>
              </div>
              {user.globalStreak > 0 && (
                <div className="px-2 py-0.5 rounded-full bg-orange-500/20 border border-orange-500/30">
                  <span className="text-xs font-bold text-orange-400">🔥 {user.globalStreak}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* XP Progress Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
            <span>Progresso para Nv. {user.level + 1}</span>
            <span className="font-mono">
              {user.currentXp}/{user.xpNeeded} XP
            </span>
          </div>
          <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-primary-500 to-purple-500 rounded-full transition-all duration-500"
              style={{ width: `${user.xpProgress}%` }}
            />
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            {user.xpNeeded - user.currentXp} XP para o próximo nível
          </p>
        </div>
      </div>

      {/* Badges Preview */}
      {recentBadges.length > 0 && (
        <div className="p-4 border-b border-zinc-800">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-zinc-300 flex items-center gap-2">
              <Award className="w-4 h-4 text-yellow-500" />
              Conquistas Recentes
            </h4>
            <Link
              href="/profile"
              className="text-xs text-primary-400 hover:text-primary-300 transition-colors"
              onClick={onClose}
            >
              Ver todas
            </Link>
          </div>
          <div className="flex gap-2">
            {recentBadges.map((badge) => (
              <div
                key={badge.id}
                className="group relative w-12 h-12 rounded-lg bg-zinc-800 border border-zinc-700 hover:border-primary-500/50 transition-all cursor-pointer flex items-center justify-center"
                title={badge.name}
              >
                <span className="text-2xl">{badge.icon}</span>
                {/* Tooltip */}
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                  <div className="bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 whitespace-nowrap">
                    <p className="text-xs font-medium text-zinc-100">{badge.name}</p>
                  </div>
                </div>
              </div>
            ))}
            {recentBadges.length < 5 && (
              <div className="w-12 h-12 rounded-lg border-2 border-dashed border-zinc-700 flex items-center justify-center">
                <span className="text-zinc-600 text-2xl">?</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="p-2">
        <Link
          href="/profile"
          onClick={onClose}
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-zinc-800 transition-colors group"
        >
          <User className="w-4 h-4 text-zinc-400 group-hover:text-primary-400 transition-colors" />
          <span className="text-sm text-zinc-300 group-hover:text-zinc-100">Ver perfil completo</span>
        </Link>
        <Link
          href="/settings"
          onClick={onClose}
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-zinc-800 transition-colors group"
        >
          <Settings className="w-4 h-4 text-zinc-400 group-hover:text-primary-400 transition-colors" />
          <span className="text-sm text-zinc-300 group-hover:text-zinc-100">Configurações</span>
        </Link>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg hover:bg-red-500/10 transition-colors group"
        >
          <LogOut className="w-4 h-4 text-zinc-400 group-hover:text-red-400 transition-colors" />
          <span className="text-sm text-zinc-300 group-hover:text-red-400">Sair</span>
        </button>
      </div>
    </div>
  );
}
