"use client";

import { Trophy, Zap, Coins, Star, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface WorkoutSessionSummaryProps {
  duration: number; // seconds
  totalSets: number;
  totalVolume: number; // kg
  exerciseCount: number;
  xpEarned: number;
  coinsEarned: number;
  newBadges: Array<{ id: string; name: string; icon: string }>;
  onClose: () => void;
}

export function WorkoutSessionSummary({
  duration,
  totalSets,
  totalVolume,
  exerciseCount,
  xpEarned,
  coinsEarned,
  newBadges,
  onClose,
}: WorkoutSessionSummaryProps) {
  const t = useTranslations("training");
  const formatDuration = (sec: number) => {
    if (sec <= 0) return "--";
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0) return `${h}h ${m}min`;
    return `${m}min`;
  };

  const formatVolume = (kg: number) => {
    if (kg >= 1000) return `${(kg / 1000).toFixed(1)}t`;
    return `${Math.round(kg)}kg`;
  };

  const stats = [
    { label: t("summary.duration"), value: formatDuration(duration) },
    { label: t("summary.sets"), value: String(totalSets) },
    { label: t("summary.volume"), value: totalVolume > 0 ? formatVolume(totalVolume) : "--" },
    { label: t("summary.exercises"), value: String(exerciseCount) },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <div
        className={cn(
          "bg-surface-card rounded-2xl w-full max-w-md p-6 border border-zinc-800",
          "animate-in zoom-in-95 fade-in duration-300"
        )}
      >
        {/* Close button */}
        <div className="flex justify-end mb-2">
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Title */}
        <div className="text-center mb-6">
          <div className="w-16 h-16 rounded-full bg-primary-500/20 border-2 border-primary-500/30 flex items-center justify-center mx-auto mb-3">
            <Trophy className="w-8 h-8 text-primary-400" />
          </div>
          <h2 className="text-2xl font-bold text-zinc-100">
            {t("summary.title")}
          </h2>
          <p className="text-sm text-zinc-400 mt-1">{t("summary.subtitle")}</p>
          <div className="h-0.5 w-16 bg-gradient-to-r from-transparent via-primary-500 to-transparent mx-auto mt-3" />
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="bg-zinc-800/50 rounded-xl border border-zinc-800 p-3 text-center"
            >
              <p className="text-xl font-bold text-zinc-100">{stat.value}</p>
              <p className="text-xs text-zinc-500 mt-0.5">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Rewards */}
        <div className="flex items-center justify-center gap-4 mb-6">
          {xpEarned > 0 && (
            <div className="flex items-center gap-1.5 bg-primary-500/10 border border-primary-500/20 rounded-xl px-4 py-2">
              <Zap className="w-4 h-4 text-primary-400" />
              <span className="text-sm font-bold text-primary-300">
                {t("summary.xp", { xp: xpEarned })}
              </span>
            </div>
          )}
          {coinsEarned > 0 && (
            <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2">
              <Coins className="w-4 h-4 text-amber-400" />
              <span className="text-sm font-bold text-amber-300">
                +{coinsEarned}
              </span>
            </div>
          )}
        </div>

        {/* New badges */}
        {newBadges.length > 0 && (
          <div className="mb-6">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3 text-center">
              {newBadges.length === 1 ? t("summary.newBadge") : t("summary.newBadges")}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {newBadges.map((badge) => (
                <div
                  key={badge.id}
                  className="flex items-center gap-2 bg-primary-500/10 border border-primary-500/20 rounded-xl px-3 py-2"
                >
                  <span className="text-lg">{badge.icon}</span>
                  <span className="text-sm font-medium text-zinc-200">
                    {badge.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Close button */}
        <button
          onClick={onClose}
          className={cn(
            "w-full py-3 rounded-xl font-semibold text-sm transition-all",
            "bg-primary-600 text-white hover:bg-primary-700 active:scale-[0.98]"
          )}
        >
          {t("summary.back")}
        </button>
      </div>
    </div>
  );
}
