"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Dumbbell, Flame, Play, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface TrainingWidgetProps {
  onNavigate?: () => void;
}

export function TrainingWidget({ onNavigate }: TrainingWidgetProps) {
  const t = useTranslations("dashboard");
  const [weekSessions, setWeekSessions] = useState(0);
  const [weekGoal] = useState(4);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [cardioWeekKm, setCardioWeekKm] = useState(0);
  const [hexCount, setHexCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      try {
        const [gymRes, cardioRes, territoryRes] = await Promise.all([
          fetch("/api/training/stats"),
          fetch("/api/training/cardio/stats").catch(() => null),
          fetch("/api/territory/stats").catch(() => null),
        ]);
        if (gymRes.ok) {
          const data = await gymRes.json();
          setWeekSessions(data.weekSessions || 0);
          setCurrentStreak(data.currentStreak || 0);
        }
        if (cardioRes?.ok) {
          const data = await cardioRes.json();
          setCardioWeekKm(Math.round((data.weekDistanceM || 0) / 100) / 10);
        }
        if (territoryRes?.ok) {
          const data = await territoryRes.json();
          setHexCount(data.totalHexes || 0);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  const progress = weekGoal > 0 ? Math.min(weekSessions / weekGoal, 1) : 0;

  return (
    <div className="bg-surface-card rounded-xl border border-zinc-800 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Dumbbell className="w-4 h-4 text-primary-400" />
          <h3 className="text-sm font-semibold text-zinc-100">{t("training.title")}</h3>
        </div>
        {currentStreak > 0 && (
          <div className="flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-orange-400" />
            <span className="text-xs font-bold text-orange-400">
              {currentStreak}
            </span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <DotSpinner size="sm" className="text-zinc-600" />
        </div>
      ) : (
        <>
          {/* Weekly progress */}
          <div className="mb-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-zinc-500">{t("training.thisWeek")}</span>
              <span className="text-xs font-bold text-zinc-300">
                {weekSessions}/{weekGoal}
              </span>
            </div>
            <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  weekSessions >= weekGoal
                    ? "bg-green-500"
                    : "bg-primary-500"
                )}
                style={{ width: `${progress * 100}%` }}
              />
            </div>
          </div>

          {/* Cardio + Territory mini stats */}
          {(cardioWeekKm > 0 || hexCount > 0) && (
            <div className="flex gap-2 mb-3">
              {cardioWeekKm > 0 && (
                <div className="flex-1 bg-zinc-900/50 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <span className="text-xs">🏃</span>
                  <span className="text-xs font-medium text-zinc-300">{cardioWeekKm}km</span>
                  <span className="text-[10px] text-zinc-600">{t("training.weekUnit")}</span>
                </div>
              )}
              {hexCount > 0 && (
                <div className="flex-1 bg-zinc-900/50 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <MapPin className="w-3 h-3 text-primary-400" />
                  <span className="text-xs font-medium text-zinc-300">{hexCount}</span>
                  <span className="text-[10px] text-zinc-600">{t("training.hexes")}</span>
                </div>
              )}
            </div>
          )}

          {/* Start workout button */}
          <button
            onClick={onNavigate}
            className={cn(
              "w-full flex items-center justify-center gap-2 py-2 rounded-xl text-sm font-medium transition-all",
              "bg-primary-500/15 text-primary-400 hover:bg-primary-500/25 active:scale-[0.98]"
            )}
          >
            <Play className="w-3.5 h-3.5" />
            {t("training.startWorkout")}
          </button>
        </>
      )}
    </div>
  );
}
