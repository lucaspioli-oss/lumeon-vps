"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeGrid } from "@/components/profile/badge-grid";
import { UserPlus, Clock, Check, UserMinus, Lock, Flame, TrendingUp, Star, Castle } from "lucide-react";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import type { BadgeWithStatus, RoomRarity } from "@/types";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface PublicProfileData {
  username: string;
  name: string | null;
  image: string | null;
  level: number;
  title: string;
  profilePublic: boolean;
  friendshipStatus: "none" | "friends" | "pending_sent" | "pending_received" | "self";
  friendshipId: string | null;
  // Extended (if accessible)
  globalStreak?: number;
  bestStreak?: number;
  perfectStreak?: number;
  badges?: BadgeWithStatus[];
  totalBadges?: number;
  roomPreviewUrl?: string;
  roomTemplateName?: string;
  roomRarity?: string;
}

interface PublicProfileProps {
  data: PublicProfileData;
}

export function PublicProfile({ data }: PublicProfileProps) {
  const [status, setStatus] = useState(data.friendshipStatus);
  const [friendshipId, setFriendshipId] = useState(data.friendshipId);
  const [loading, setLoading] = useState(false);

  const hasExtendedAccess = data.globalStreak !== undefined;

  const handleSendRequest = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: data.username }),
      });
      if (res.ok) {
        const result = await res.json();
        setStatus("pending_sent");
        setFriendshipId(result.friendship.id);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async () => {
    if (!friendshipId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/friends/${friendshipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept" }),
      });
      if (res.ok) setStatus("friends");
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async () => {
    if (!friendshipId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/friends/${friendshipId}`, { method: "DELETE" });
      if (res.ok) {
        setStatus("none");
        setFriendshipId(null);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-base pb-20">
      {/* Hero */}
      <div className="relative bg-gradient-to-br from-neon-blue/15 via-primary-500/10 to-transparent border-b border-slate-700/60">
        <div className="max-w-4xl mx-auto px-6 py-12">
          <div className="flex flex-col items-center text-center space-y-4">
            {/* Avatar */}
            <div className="w-24 h-24 rounded-full bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center overflow-hidden border-4 border-primary-500/30">
              {data.image ? (
                <img src={data.image} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-3xl font-bold text-zinc-500">
                  {(data.name || "?").charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            {/* Name & username */}
            <div>
              <h1 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">
                {data.name || "Usuário"}
              </h1>
              <p className="text-sm text-zinc-500">@{data.username}</p>
            </div>

            {/* Level badges */}
            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-full bg-yellow-500/20 border border-yellow-500/30 text-sm font-bold text-yellow-400">
                Nível {data.level}
              </span>
              <span className="px-3 py-1.5 rounded-full bg-purple-500/20 border border-purple-500/30 text-sm font-bold text-purple-400">
                {data.title}
              </span>
            </div>

            {/* Action button */}
            {status === "self" ? (
              <Link
                href="/profile"
                className="px-4 py-2 rounded-xl text-sm font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
              >
                Editar perfil
              </Link>
            ) : status === "none" ? (
              <button
                onClick={handleSendRequest}
                disabled={loading}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-primary-500 text-white hover:bg-primary-600 disabled:opacity-50 transition-colors flex items-center gap-2"
              >
                {loading ? <DotSpinner size="sm" /> : <UserPlus className="w-4 h-4" />}
                Adicionar amigo
              </button>
            ) : status === "pending_sent" ? (
              <span className="px-4 py-2 rounded-xl text-sm font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-500 flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Solicitação enviada
              </span>
            ) : status === "pending_received" ? (
              <button
                onClick={handleAccept}
                disabled={loading}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-primary-500 text-white hover:bg-primary-600 disabled:opacity-50 transition-colors flex items-center gap-2"
              >
                {loading ? <DotSpinner size="sm" /> : <Check className="w-4 h-4" />}
                Aceitar solicitação
              </button>
            ) : status === "friends" ? (
              <div className="flex items-center gap-2">
                <span className="px-4 py-2 rounded-xl text-sm font-medium bg-green-500/10 text-green-500 flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  Amigos
                </span>
                <button
                  onClick={handleRemove}
                  disabled={loading}
                  className="p-2 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                  title="Remover amigo"
                >
                  {loading ? <DotSpinner size="sm" /> : <UserMinus className="w-4 h-4" />}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8">
        {hasExtendedAccess ? (
          <>
            {/* Stats */}
            <div className="grid grid-cols-3 gap-4 mb-8">
              <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 text-center">
                <Flame className="w-5 h-5 text-orange-400 mx-auto mb-1" />
                <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{data.globalStreak}</p>
                <p className="text-xs text-zinc-500">Streak</p>
              </div>
              <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 text-center">
                <TrendingUp className="w-5 h-5 text-green-400 mx-auto mb-1" />
                <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{data.bestStreak}</p>
                <p className="text-xs text-zinc-500">Melhor Streak</p>
              </div>
              <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 text-center">
                <Star className="w-5 h-5 text-yellow-400 mx-auto mb-1" />
                <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{data.perfectStreak}</p>
                <p className="text-xs text-zinc-500">Dias Perfeitos</p>
              </div>
            </div>

            {/* Quarto */}
            {data.roomPreviewUrl && data.roomTemplateName && (() => {
              const rarity = (data.roomRarity || "common") as RoomRarity;
              const roomConfig = ROOM_RARITY_CONFIG[rarity];
              return (
                <div className="flex items-center gap-4 p-4 rounded-xl bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 mb-8">
                  <div className={`w-16 h-16 rounded-lg overflow-hidden border-2 flex-shrink-0 ${roomConfig.colors.border}`}>
                    <img
                      src={data.roomPreviewUrl}
                      alt={data.roomTemplateName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Castle className="w-4 h-4 text-primary-400" />
                      <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100 truncate">
                        {data.roomTemplateName}
                      </p>
                    </div>
                    <span className={`inline-block mt-1 px-1.5 py-0.5 text-[9px] font-bold rounded-full border ${roomConfig.colors.badge}`}>
                      {roomConfig.label}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Badges */}
            {data.badges && data.badges.length > 0 && (
              <BadgeGrid badges={data.badges} totalUnlocked={data.totalBadges ?? 0} />
            )}
          </>
        ) : (
          <div className="text-center py-12">
            <Lock className="w-12 h-12 text-zinc-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100 mb-2">
              Perfil privado
            </h3>
            <p className="text-sm text-zinc-500 max-w-sm mx-auto">
              Este usuário mantém seu perfil privado. Adicione como amigo para ver mais detalhes.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
