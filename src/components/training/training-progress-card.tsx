"use client";

import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown, LineChart, ChevronRight, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { TrainingProgress } from "@/types/training";

interface TrainingProgressCardProps {
  onOpenHistory: () => void;
}

export function TrainingProgressCard({ onOpenHistory }: TrainingProgressCardProps) {
  const t = useTranslations("training");
  const [data, setData] = useState<TrainingProgress | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/training/progress")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading || !data) return null;

  const featured = data.featured;
  const topPr = data.prs[0] ?? null;

  // Sem nenhum exercício com carga registrada → estado vazio enxuto
  if (!featured || featured.series.length === 0) {
    return (
      <button
        onClick={onOpenHistory}
        className="w-full text-left bg-white dark:bg-surface-card rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 hover:border-primary-500/40 transition-colors group"
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <LineChart className="w-4 h-4 text-primary-400" />
            <h3 className="text-sm font-bold text-zinc-100">{t("progress.title")}</h3>
          </div>
          <span className="flex items-center gap-0.5 text-xs text-primary-400 group-hover:gap-1.5 transition-all">
            {t("progress.viewHistory")}
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
        <p className="text-xs text-zinc-500 py-1">{t("progress.empty")}</p>
      </button>
    );
  }

  const weights = featured.series.map((s) => s.maxWeight);
  const first = weights[0];
  const last = weights[weights.length - 1];
  const gain = last - first;

  // Sparkline SVG
  const W = 220;
  const H = 46;
  const PAD = 5;
  const max = Math.max(...weights, 1);
  const min = Math.min(...weights);
  const range = max - min || 1;
  const linePoints = weights
    .map((v, i) => {
      const x = weights.length === 1 ? W / 2 : (i / (weights.length - 1)) * (W - 2 * PAD) + PAD;
      const y = H - ((v - min) / range) * (H - 2 * PAD) - PAD;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <button
      onClick={onOpenHistory}
      className="w-full text-left bg-white dark:bg-surface-card rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 hover:border-primary-500/40 transition-colors group shadow-[0_0_24px_rgba(139,92,246,0.06)]"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <LineChart className="w-4 h-4 text-primary-400" />
          <h3 className="text-sm font-bold text-zinc-100">{t("progress.title")}</h3>
        </div>
        <span className="flex items-center gap-0.5 text-xs text-primary-400 group-hover:gap-1.5 transition-all">
          {t("progress.viewHistory")}
          <ChevronRight className="w-3.5 h-3.5" />
        </span>
      </div>

      {/* Exercício destaque */}
      <p className="text-[11px] text-zinc-500 mb-2">
        {t("progress.featured")}: <span className="text-zinc-300 font-medium">{featured.exerciseName}</span>
      </p>

      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="overflow-visible">
        <defs>
          <linearGradient id="progGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polyline points={`${PAD},${H} ${linePoints} ${W - PAD},${H}`} fill="url(#progGrad)" />
        <polyline points={linePoints} fill="none" stroke="#8B5CF6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity="0.25" />
        <polyline points={linePoints} fill="none" stroke="#A78BFA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="flex items-end justify-between mt-3">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-zinc-500">{t("progress.maxLoad")}</p>
          <p className="text-lg font-bold text-zinc-100 tabular-nums leading-none mt-0.5">
            {featured.pr} <span className="text-xs font-normal text-zinc-500">kg</span>
          </p>
        </div>

        {weights.length > 1 && (
          <div
            className={cn(
              "flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold",
              gain > 0 ? "bg-green-500/15 text-green-400" : gain < 0 ? "bg-red-500/15 text-red-400" : "bg-zinc-800 text-zinc-400"
            )}
          >
            {gain > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : gain < 0 ? <TrendingDown className="w-3.5 h-3.5" /> : null}
            {gain > 0 ? "+" : ""}
            {gain}kg
          </div>
        )}
      </div>

      {topPr && (
        <p className="mt-2 flex items-center gap-1 text-[11px] text-zinc-500">
          <Trophy className="w-3 h-3 text-yellow-500/70" />
          {t("progress.topPr", { exercise: topPr.exerciseName, weight: topPr.maxWeightKg })}
        </p>
      )}
    </button>
  );
}
