"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Target, TrendingUp, Flame, AlertTriangle, Star, Shield, Zap, Coins } from "lucide-react";
import { getStreakMultiplier, getNextStreakTier, REWARDS, SHIELD_WEEKLY_LIMIT } from "@/lib/constants";
import { emitBadgeUnlock } from "@/lib/badge-events";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface HabitsInsightCardProps {
  completed: number;
  total: number;
  streak: number;
  bestStreak?: number;
  perfectStreak?: number;
  shields?: number;
  coins?: number;
  strugglingCount?: number;
  todayHasFullCompletion?: boolean;
  onShieldBought?: (newShields: number, newCoins: number) => void;
}

export function HabitsInsightCard({ completed, total, streak, bestStreak, perfectStreak = 0, shields = 0, coins = 0, strugglingCount = 0, todayHasFullCompletion = false, onShieldBought }: HabitsInsightCardProps) {
  const t = useTranslations("dashboard");
  const percentage = total > 0 ? (completed / total) * 100 : 0;
  const multiplier = getStreakMultiplier(streak);
  const nextTier = getNextStreakTier(streak);
  const [buying, setBuying] = useState(false);
  const [feedback, setFeedback] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout>>();
  const streakAtRisk = streak > 0 && !todayHasFullCompletion;

  const canBuyShield = coins >= REWARDS.STREAK_SHIELD.coins;

  useEffect(() => {
    return () => { if (feedbackTimer.current) clearTimeout(feedbackTimer.current); };
  }, []);

  const showFeedback = (msg: string, type: "success" | "error") => {
    setFeedback({ msg, type });
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setFeedback(null), 3500);
  };

  const handleBuyShield = async () => {
    if (buying) return;
    if (!canBuyShield) {
      showFeedback(t("habitsInsight.insufficientCoins", { coins: REWARDS.STREAK_SHIELD.coins }), "error");
      return;
    }
    setBuying(true);
    try {
      const res = await fetch("/api/streak-shields/buy", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        onShieldBought?.(data.streakShields, data.totalCoins);
        showFeedback(t("habitsInsight.shieldBought"), "success");
        if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);
      } else {
        showFeedback(data.error || t("habitsInsight.shieldError"), "error");
      }
    } catch (err) {
      console.error("Error buying shield:", err);
      showFeedback(t("habitsInsight.connectionError"), "error");
    } finally {
      setBuying(false);
    }
  };

  return (
    <Card className="p-4">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-primary-500" />
          <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("habitsInsight.title")}</h3>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold text-zinc-800 dark:text-zinc-100">{completed}</span>
          <span className="text-lg text-zinc-500 dark:text-zinc-400">/ {total}</span>
        </div>

        <div className="relative h-2 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary-500 to-neon-pink rounded-full transition-all duration-500"
            style={{ width: `${percentage}%` }}
          />
        </div>

        <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700 space-y-2">
          {streak > 0 && (
            <>
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-500" />
                <span className="text-sm text-zinc-600 dark:text-zinc-400">{t("habitsInsight.activeDays")}</span>
                <div className="flex items-center gap-1.5 ml-auto">
                  <span className="text-sm font-bold text-orange-400">{t("habitsInsight.daysSuffix", { count: streak })}</span>
                  {multiplier > 1 && (
                    <span className="px-1.5 py-0.5 rounded-md text-xs font-bold bg-gradient-to-r from-primary-500/20 to-neon-pink/20 border border-primary-500/30 text-primary-300">
                      {multiplier}x
                    </span>
                  )}
                </div>
              </div>
              <div className="text-[11px] text-zinc-500 pl-6">
                {t("habitsInsight.keepStreakHint")}
              </div>
            </>
          )}
          {multiplier > 1 && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 bg-primary-500/10 border border-primary-500/20 rounded-lg">
              <Zap className="w-3.5 h-3.5 text-primary-400 flex-shrink-0" />
              <span className="text-xs text-primary-300">
                {t("habitsInsight.streakBonusActive", { multiplier })}
              </span>
            </div>
          )}
          {nextTier && streak > 0 && (
            <div className="text-xs text-zinc-500 pl-6">
              {t("habitsInsight.nextTier", { count: nextTier.daysNeeded, label: nextTier.label })}
            </div>
          )}
          {perfectStreak > 0 && (
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 text-yellow-500" />
              <span className="text-sm text-zinc-600 dark:text-zinc-400">{t("habitsInsight.perfectDays")}</span>
              <span className="text-sm font-bold text-yellow-400 ml-auto">{t("habitsInsight.daysSuffix", { count: perfectStreak })}</span>
            </div>
          )}
          {bestStreak !== undefined && bestStreak > 0 && (
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-green-500" />
              <span className="text-sm text-zinc-600 dark:text-zinc-400">{t("habitsInsight.bestStreak")}</span>
              <span className="text-sm font-bold text-green-400 ml-auto">{t("habitsInsight.daysSuffix", { count: bestStreak })}</span>
            </div>
          )}

          {/* Escudos + Comprar */}
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-cyan-500" />
            <span className="text-sm text-zinc-600 dark:text-zinc-400">{t("habitsInsight.shields")}</span>
            <div className="flex items-center gap-2 ml-auto">
              <span className="text-sm font-bold text-cyan-400">{shields}</span>
              <button
                onClick={handleBuyShield}
                disabled={!canBuyShield || buying}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {buying ? (
                  <DotSpinner size="xs" />
                ) : (
                  <>
                    <Coins className="w-3 h-3" />
                    <span>{REWARDS.STREAK_SHIELD.coins}</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <div className="text-[11px] text-zinc-500 pl-6">
            {t("habitsInsight.shieldHint", { limit: SHIELD_WEEKLY_LIMIT })}
          </div>
          {feedback && (
            <div className={`text-[11px] pl-6 font-medium transition-opacity ${feedback.type === "success" ? "text-green-400" : "text-red-400"}`}>
              {feedback.msg}
            </div>
          )}

          {/* Streak at Risk Warning */}
          {streakAtRisk && (
            shields > 0 ? (
              <div className="flex items-center gap-2 px-2.5 py-1.5 bg-orange-500/10 border border-orange-500/20 rounded-lg mt-1">
                <Shield className="w-3.5 h-3.5 text-orange-400 flex-shrink-0" />
                <span className="text-xs text-orange-300">
                  {t("habitsInsight.streakProtected", { count: shields })}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-2.5 py-1.5 bg-red-500/10 border border-red-500/20 rounded-lg mt-1">
                <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 animate-pulse" />
                <span className="text-xs text-red-300">
                  {t("habitsInsight.streakAtRisk", { count: streak })}
                </span>
              </div>
            )
          )}

          {strugglingCount > 0 && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 bg-orange-500/10 border border-orange-500/20 rounded-lg mt-1">
              <AlertTriangle className="w-3.5 h-3.5 text-orange-400 flex-shrink-0" />
              <span className="text-xs text-orange-300">
                {t("habitsInsight.strugglingHabits", { count: strugglingCount })}
              </span>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
