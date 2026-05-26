"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, Globe, Users, Trophy } from "lucide-react";
import { Podium } from "@/components/ranking/podium";
import { RankingRow } from "@/components/ranking/ranking-row";
import { formatXp } from "@/lib/levels";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RankingData } from "@/types";
import Link from "next/link";
import { DotSpinner } from "@/components/ui/dot-spinner";

type Tab = "global" | "friends";

interface Props {
  userId: string;
}

export function RankingClient({ userId }: Props) {
  const t = useTranslations("ranking");
  const [tab, setTab] = useState<Tab>("global");
  const [data, setData] = useState<Record<Tab, RankingData | null>>({
    global: null,
    friends: null,
  });
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const fetchRanking = useCallback(async (t: Tab) => {
    try {
      const res = await fetch(`/api/ranking?tab=${t}`);
      if (!res.ok) return;
      const result: RankingData = await res.json();
      setData((prev) => ({ ...prev, [t]: result }));
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    fetchRanking("global").finally(() => setLoading(false));
  }, [fetchRanking]);

  const handleTabChange = (t: Tab) => {
    setTab(t);
    if (!data[t]) {
      setLoading(true);
      fetchRanking(t).finally(() => setLoading(false));
    }
  };

  const currentData = data[tab];
  const rankings = currentData?.rankings || [];
  const podiumEntries = rankings.slice(0, 3);
  const listEntries = rankings.slice(3);

  return (
    <div className="min-h-screen bg-surface-base pb-20">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-surface-base/80 backdrop-blur-lg border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => router.back()}
            className="p-2 -ml-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-zinc-600 dark:text-zinc-400" />
          </button>
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-yellow-400" />
            <h1 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{t("title")}</h1>
          </div>
          {currentData?.totalUsers && (
            <span className="text-xs text-zinc-500 ml-auto">
              {t("usersCount", { count: currentData.totalUsers })}
            </span>
          )}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4">
        {/* Tabs */}
        <div className="flex gap-1 mb-4 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-lg">
          <button
            onClick={() => handleTabChange("global")}
            className={cn(
              "flex-1 px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-1.5",
              tab === "global"
                ? "bg-white dark:bg-surface-card text-zinc-800 dark:text-zinc-100 shadow-sm"
                : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            )}
          >
            <Globe className="w-3.5 h-3.5" />
            {t("tabGlobal")}
          </button>
          <button
            onClick={() => handleTabChange("friends")}
            className={cn(
              "flex-1 px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-1.5",
              tab === "friends"
                ? "bg-white dark:bg-surface-card text-zinc-800 dark:text-zinc-100 shadow-sm"
                : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            )}
          >
            <Users className="w-3.5 h-3.5" />
            {t("tabFriends")}
          </button>
        </div>

        {/* Loading */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <DotSpinner size="md" className="text-primary-400" />
            <p className="text-sm text-zinc-500">{t("loading")}</p>
          </div>
        ) : !currentData || rankings.length === 0 ? (
          /* Empty state (friends with 0 friends) */
          <div className="text-center py-16">
            <Users className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              {t("emptyTitle")}
            </p>
            <p className="text-xs text-zinc-500 mb-4">
              {t("emptySubtitle")}
            </p>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-primary-500 text-white hover:bg-primary-600 transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              {t("searchFriends")}
            </Link>
          </div>
        ) : (
          <>
            {/* Podium - top 3 */}
            <Podium
              first={podiumEntries[0] || null}
              second={podiumEntries[1] || null}
              third={podiumEntries[2] || null}
              currentUserId={userId}
            />

            {/* List - position 4+ */}
            {listEntries.length > 0 && (
              <div className="space-y-2">
                {listEntries.map((entry) => (
                  <RankingRow key={entry.userId} entry={entry} />
                ))}
              </div>
            )}

            {/* Floating current user card (global only, when not in visible list) */}
            {tab === "global" && currentData && !currentData.currentUserInList && currentData.currentUser && (
              <div className="mt-6">
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                  <span className="text-xs text-zinc-500">···</span>
                  <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                </div>
                <div className="flex items-center gap-3 p-3 rounded-xl border border-primary-500/30 bg-primary-500/10">
                  {/* Rank */}
                  <span className="w-8 text-sm font-bold text-center text-primary-400 shrink-0">
                    {t("rankSuffix", { rank: currentData.currentUser.rank })}
                  </span>

                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center shrink-0 overflow-hidden">
                    {currentData.currentUser.image ? (
                      <img src={currentData.currentUser.image} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-white text-xs font-bold">
                        {(currentData.currentUser.name || "?").slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>

                  {/* Name */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-medium text-primary-400 truncate">
                        {currentData.currentUser.name || t("you")}
                      </p>
                      <span className="text-[10px] font-bold text-primary-400 bg-primary-500/20 px-1.5 py-0.5 rounded-full shrink-0">
                        {t("you")}
                      </span>
                    </div>
                    {currentData.currentUser.username && (
                      <p className="text-xs text-zinc-500 truncate">@{currentData.currentUser.username}</p>
                    )}
                  </div>

                  {/* XP */}
                  <div className="flex items-center gap-1 shrink-0">
                    <Sparkles className="w-3 h-3 text-purple-400" />
                    <span className="text-xs font-bold text-purple-400">
                      {formatXp(currentData.currentUser.totalXp)}
                    </span>
                  </div>

                  {/* Streak */}
                  {currentData.currentUser.globalStreak > 0 && (
                    <span className="text-xs text-orange-400 shrink-0">
                      🔥{currentData.currentUser.globalStreak}
                    </span>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
