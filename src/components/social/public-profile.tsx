"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { BadgeGrid } from "@/components/profile/badge-grid";
import { ArrowLeft, UserPlus, Clock, Check, UserMinus, Lock, Flame, TrendingUp, Star, Castle, Crown, Users } from "lucide-react";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import type { BadgeWithStatus, RoomRarity } from "@/types";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { resolveRankName } from "@/lib/community-rank-utils";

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
  communityMemberships?: Array<{
    currentRank: number;
    reputationPoints: number;
    role: string;
    community: {
      id: string;
      slug: string;
      name: string;
      iconEmoji: string | null;
      themeColor: string;
      glowColor: string;
      type: string;
      rankConfig: unknown;
    };
  }>;
  specialTitles?: Array<{
    title: {
      name: string;
      description: string | null;
      iconEmoji: string | null;
      color: string;
      glowColor: string;
      rarity: string;
      animationType: string;
    };
    community: { id: string; slug: string; name: string; iconEmoji: string | null } | null;
  }>;
}

interface PublicProfileProps {
  data: PublicProfileData;
}

export function PublicProfile({ data }: PublicProfileProps) {
  const t = useTranslations("social");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [status, setStatus] = useState(data.friendshipStatus);
  const [friendshipId, setFriendshipId] = useState(data.friendshipId);
  const [loading, setLoading] = useState(false);

  const hasExtendedAccess = data.globalStreak !== undefined;

  // Título global LENDÁRIO (ex.: 💎 Lenda do nº 1) transforma o hero inteiro:
  // moldura girando no avatar, nome dourado holográfico, aura e faixa de destaque.
  const legendTitle =
    data.specialTitles?.find((st) => st.title.rarity === "LEGENDARY" && !st.community)
      ?.title ?? null;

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
      <div
        className={`relative overflow-hidden border-b ${
          legendTitle
            ? "bg-gradient-to-br from-amber-400/20 via-fuchsia-500/[0.07] to-transparent border-amber-500/40"
            : "bg-gradient-to-br from-neon-blue/15 via-primary-500/10 to-transparent border-slate-700/60"
        }`}
      >
        {legendTitle && (
          <div
            aria-hidden
            className="rank-legend-aura absolute inset-x-0 top-0 h-full pointer-events-none"
            style={{
              background: `radial-gradient(ellipse 60% 55% at 50% 0%, ${legendTitle.glowColor}2e, transparent 70%)`,
            }}
          />
        )}
        <div className="relative max-w-4xl mx-auto px-6 py-12">
          <button
            onClick={() => {
              if (window.history.length > 1) {
                router.back();
              } else {
                router.push("/dash");
              }
            }}
            aria-label={tCommon("back")}
            className="absolute top-4 left-4 z-10 p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-zinc-600 dark:text-zinc-400" />
          </button>
          {legendTitle && (
            <div aria-hidden className="absolute inset-0 pointer-events-none">
              {[
                { top: "14%", left: "28%", color: "#fbbf24", size: "14px", dur: "2.6s", delay: "0s", char: "✦" },
                { top: "8%", left: "62%", color: "#00e5ff", size: "10px", dur: "3.4s", delay: "0.9s", char: "✧" },
                { top: "30%", left: "72%", color: "#ff2e9f", size: "12px", dur: "2.9s", delay: "1.6s", char: "✦" },
                { top: "48%", left: "22%", color: "#8b5cf6", size: "11px", dur: "3.1s", delay: "0.5s", char: "✧" },
                { top: "62%", left: "68%", color: "#fbbf24", size: "13px", dur: "2.7s", delay: "2.1s", char: "✦" },
                { top: "24%", left: "38%", color: "#ffffff", size: "9px", dur: "3.6s", delay: "1.2s", char: "✧" },
                { top: "70%", left: "34%", color: "#00e5ff", size: "10px", dur: "3s", delay: "2.6s", char: "✦" },
              ].map((s, i) => (
                <span
                  key={i}
                  className="rank-legend-sparkle"
                  style={{
                    top: s.top,
                    left: s.left,
                    color: s.color,
                    fontSize: s.size,
                    ["--twinkle-dur" as string]: s.dur,
                    ["--twinkle-delay" as string]: s.delay,
                  } as CSSProperties}
                >
                  {s.char}
                </span>
              ))}
            </div>
          )}
          <div className="flex flex-col items-center text-center space-y-4">
            {/* Avatar */}
            <div
              className={legendTitle ? "rank-legend-frame" : undefined}
              style={legendTitle ? { boxShadow: `0 0 44px ${legendTitle.glowColor}59`, borderRadius: "9999px" } : undefined}
            >
              <div
                className={`w-24 h-24 rounded-full bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center overflow-hidden border-4 ${
                  legendTitle ? "border-transparent" : "border-primary-500/30"
                }`}
              >
                {data.image ? (
                  <img src={data.image} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-3xl font-bold text-zinc-500">
                    {(data.name || "?").charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
            </div>

            {/* Name & username */}
            <div>
              <h1
                className={
                  legendTitle
                    ? "rank-legend-name text-3xl font-extrabold"
                    : "text-2xl font-bold text-zinc-800 dark:text-zinc-100"
                }
              >
                {data.name || t("fallbackUser")}
              </h1>
              <p className="text-sm text-zinc-500">@{data.username}</p>
            </div>

            {/* Faixa de Lenda — reconhecimento visível a todos */}
            {legendTitle && (
              <div
                className="rank-legend-card bg-surface-card/70 rounded-2xl px-5 py-2.5 flex items-center gap-3"
                style={{ boxShadow: `0 0 24px ${legendTitle.glowColor}33` }}
              >
                <span className="text-2xl" aria-hidden>
                  {legendTitle.iconEmoji || "💎"}
                </span>
                <span className="text-left">
                  <span className="rank-legend-name block text-lg font-extrabold leading-tight">
                    {legendTitle.name}
                  </span>
                  {legendTitle.description && (
                    <span
                      className="block text-[11px] font-semibold tracking-wide"
                      style={{ color: legendTitle.color }}
                    >
                      {legendTitle.description}
                    </span>
                  )}
                </span>
              </div>
            )}

            {/* Level badges */}
            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-full bg-yellow-500/20 border border-yellow-500/30 text-sm font-bold text-yellow-400">
                {t("publicProfile.level", { level: data.level })}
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
                {t("publicProfile.editProfile")}
              </Link>
            ) : status === "none" ? (
              <button
                onClick={handleSendRequest}
                disabled={loading}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-primary-500 text-white hover:bg-primary-600 disabled:opacity-50 transition-colors flex items-center gap-2"
              >
                {loading ? <DotSpinner size="sm" /> : <UserPlus className="w-4 h-4" />}
                {t("publicProfile.addFriend")}
              </button>
            ) : status === "pending_sent" ? (
              <span className="px-4 py-2 rounded-xl text-sm font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-500 flex items-center gap-2">
                <Clock className="w-4 h-4" />
                {t("publicProfile.requestSent")}
              </span>
            ) : status === "pending_received" ? (
              <button
                onClick={handleAccept}
                disabled={loading}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-primary-500 text-white hover:bg-primary-600 disabled:opacity-50 transition-colors flex items-center gap-2"
              >
                {loading ? <DotSpinner size="sm" /> : <Check className="w-4 h-4" />}
                {t("publicProfile.acceptRequest")}
              </button>
            ) : status === "friends" ? (
              <div className="flex items-center gap-2">
                <span className="px-4 py-2 rounded-xl text-sm font-medium bg-green-500/10 text-green-500 flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  {t("publicProfile.friends")}
                </span>
                <button
                  onClick={handleRemove}
                  disabled={loading}
                  className="p-2 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                  title={t("publicProfile.removeFriend")}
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
                <p className="text-xs text-zinc-500">{t("publicProfile.statStreak")}</p>
              </div>
              <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 text-center">
                <TrendingUp className="w-5 h-5 text-green-400 mx-auto mb-1" />
                <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{data.bestStreak}</p>
                <p className="text-xs text-zinc-500">{t("publicProfile.statBestStreak")}</p>
              </div>
              <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 text-center">
                <Star className="w-5 h-5 text-yellow-400 mx-auto mb-1" />
                <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{data.perfectStreak}</p>
                <p className="text-xs text-zinc-500">{t("publicProfile.statPerfectDays")}</p>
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

            {/* Comunidades / Comunidades */}
            {data.communityMemberships && data.communityMemberships.length > 0 && (
              <div className="mb-8">
                <div className="flex items-center gap-2 mb-3">
                  <Users className="w-4 h-4 text-primary-400" />
                  <h3 className="text-sm font-bold text-zinc-800 dark:text-zinc-100 uppercase tracking-wider">
                    {t("publicProfile.communities")}
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {data.communityMemberships.map((m) => {
                    const rankName = resolveRankName(m.community.rankConfig, m.currentRank);
                    return (
                      <Link
                        key={m.community.id}
                        href={`/comunidade/${m.community.slug}`}
                        className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-surface-card border border-zinc-200 dark:border-slate-700/60 hover:border-slate-600 transition-colors"
                      >
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${m.community.themeColor}, ${m.community.glowColor})`,
                            boxShadow: `0 0 12px ${m.community.glowColor}40`,
                          }}
                        >
                          {m.community.iconEmoji ?? "🌐"}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                              {m.community.name}
                            </span>
                            {m.role === "OWNER" && (
                              <Crown className="w-3 h-3 text-amber-400" />
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <span
                              className="font-semibold"
                              style={{ color: m.community.themeColor }}
                            >
                              {rankName}
                            </span>
                            <span className="text-zinc-500">
                              · {m.reputationPoints.toLocaleString("pt-BR")} {t("publicProfile.pointsSuffix")}
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Títulos especiais */}
            {data.specialTitles && data.specialTitles.length > 0 && (
              <div className="mb-8">
                <div className="flex items-center gap-2 mb-3">
                  <Crown className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-bold text-zinc-800 dark:text-zinc-100 uppercase tracking-wider">
                    {t("publicProfile.exclusiveTitles")}
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {data.specialTitles.map((st, i) => (
                    <span
                      key={i}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-semibold text-sm ${
                        st.title.rarity === "LEGENDARY" ? "rank-legend-card" : ""
                      }`}
                      style={{
                        color: st.title.color,
                        borderColor: `${st.title.color}80`,
                        backgroundColor: `${st.title.color}1a`,
                        boxShadow: `0 0 8px ${st.title.color}40`,
                      }}
                    >
                      {st.title.iconEmoji ?? <Crown className="w-3.5 h-3.5" />}
                      {st.title.name}
                      {st.community && (
                        <span className="text-[10px] opacity-70 ml-1">
                          · {st.community.iconEmoji} {st.community.name}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Badges */}
            {data.badges && data.badges.length > 0 && (
              <BadgeGrid badges={data.badges} totalUnlocked={data.totalBadges ?? 0} />
            )}
          </>
        ) : (
          <div className="text-center py-12">
            <Lock className="w-12 h-12 text-zinc-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100 mb-2">
              {t("publicProfile.privateTitle")}
            </h3>
            <p className="text-sm text-zinc-500 max-w-sm mx-auto">
              {t("publicProfile.privateSubtitle")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
