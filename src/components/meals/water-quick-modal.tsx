"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Droplet, Plus, Minus, X, Trophy } from "lucide-react";
import { WATER_QUICK_ADD } from "@/lib/constants";

interface WaterQuickModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

interface WaterIntake {
  milliliters: number;
  goalReached: boolean;
  date: string;
}

export function WaterQuickModal({ isOpen, onClose, onSuccess }: WaterQuickModalProps) {
  const t = useTranslations("meals");
  const [water, setWater] = useState<WaterIntake>({ milliliters: 0, goalReached: false, date: "" });
  const [waterGoalMl, setWaterGoalMl] = useState(2500);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [waterRes, settingsRes] = await Promise.all([
        fetch("/api/water"),
        fetch("/api/settings"),
      ]);
      const waterData = await waterRes.json();
      const settingsData = await settingsRes.json();
      setWater(waterData);
      if (settingsData.waterGoalMl) setWaterGoalMl(settingsData.waterGoalMl);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const addWater = async (ml: number) => {
    setAdding(true);
    try {
      const res = await fetch("/api/water", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ milliliters: ml }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setWater(data.waterIntake);
      onSuccess?.();
    } catch (e) {
      console.error(e);
    } finally {
      setAdding(false);
    }
  };

  const removeWater = async (ml: number) => {
    if (water.milliliters === 0) return;
    setAdding(true);
    try {
      const res = await fetch(`/api/water?milliliters=${ml}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setWater(data);
      onSuccess?.();
    } catch (e) {
      console.error(e);
    } finally {
      setAdding(false);
    }
  };

  if (!isOpen) return null;

  const liters = water.milliliters / 1000;
  const goalLiters = waterGoalMl / 1000;
  const percentage = Math.min((water.milliliters / waterGoalMl) * 100, 100);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-sm p-5 space-y-4 max-h-[85vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-900/30 flex items-center justify-center">
              <Droplet className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-zinc-800 dark:text-[#EDEDED]">{t("water.title")}</h3>
              {water.goalReached && (
                <div className="flex items-center gap-1 text-[10px] text-blue-400">
                  <Trophy className="w-3 h-3" />
                  <span className="font-medium">{t("water.goalReached")}</span>
                </div>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors">
            <X className="w-5 h-5 text-zinc-500" />
          </button>
        </div>

        {loading ? (
          <div className="py-8 flex justify-center">
            <div className="dot-spinner" style={{ width: 32, height: 32 }}>
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="dot-spinner__dot" style={{ width: 5, height: 5, margin: -2.5, animationDelay: `${i * 0.15}s`, transform: `rotate(${i * 45}deg) translateY(-12px)` }} />
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Progress */}
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-xs text-zinc-500 dark:text-zinc-500">{t("water.today")}</span>
                <span className="text-xl font-bold text-zinc-800 dark:text-[#EDEDED]">
                  {liters.toFixed(1)}L <span className="text-xs text-zinc-500 dark:text-zinc-500">/ {goalLiters}L</span>
                </span>
              </div>
              <div className="relative h-2.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 rounded-full ${
                    water.goalReached
                      ? "bg-gradient-to-r from-blue-500 to-cyan-400"
                      : "bg-gradient-to-r from-cyan-500 to-blue-400"
                  }`}
                  style={{ width: `${percentage}%` }}
                />
              </div>
              <p className="text-[10px] text-center text-zinc-500 mt-1">{percentage.toFixed(0)}%</p>
            </div>

            {/* Quick add buttons */}
            <div>
              <p className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-2">{t("water.addShort")}</p>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {WATER_QUICK_ADD.map(({ ml, label }) => (
                  <button
                    key={ml}
                    onClick={() => addWater(ml)}
                    disabled={adding}
                    className="py-2.5 px-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700/50 text-xs font-medium text-zinc-800 dark:text-[#EDEDED] transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3 h-3 text-cyan-400" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Remove button */}
            {water.milliliters > 0 && (
              <button
                onClick={() => removeWater(250)}
                disabled={adding}
                className="w-full py-3 rounded-lg text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 transition-colors flex items-center justify-center gap-1 disabled:opacity-50"
              >
                <Minus className="w-3 h-3" />
                {t("water.remove250")}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
