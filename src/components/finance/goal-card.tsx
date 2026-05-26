"use client";

import { Pencil, Plus, Trophy, CalendarClock, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";

interface GoalCardProps {
  goal: {
    id: string;
    title: string;
    description: string | null;
    emoji: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string | null;
    status: string;
    color: string;
    progress: number;
    remaining: number;
    projection?: {
      isOnTrack: boolean | null;
      monthlyContributionNeeded: number | null;
      monthlyContributionPace: number | null;
      projectedDate: string | null;
    };
  };
  hideValues?: boolean;
  onContribute?: (id: string) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(v);

const formatDate = (s: string | null, intlLocale: string) => {
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(intlLocale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export function GoalCard({
  goal,
  hideValues,
  onContribute,
  onEdit,
  onDelete,
}: GoalCardProps) {
  const t = useTranslations("finance");
  const intlLocale = useIntlLocale();
  const isCompleted = goal.status === "completed";
  const ringColor = isCompleted ? "#10b981" : goal.color || "#8B5CF6";

  // Anel cyberpunk
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(goal.progress, 100);
  const dashOffset = circumference - (clamped / 100) * circumference;

  const projection = goal.projection;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-zinc-800/80 bg-gradient-to-br from-zinc-900/90 via-zinc-900/70 to-zinc-950/90 p-4 transition-all hover:border-zinc-700">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full opacity-25 blur-3xl"
        style={{ background: ringColor }}
      />

      <div className="relative flex items-start gap-4">
        {/* Anel SVG */}
        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
          <svg viewBox="0 0 80 80" className="-rotate-90" width={80} height={80}>
            <circle
              cx={40}
              cy={40}
              r={radius}
              fill="none"
              stroke="rgba(63,63,70,0.5)"
              strokeWidth={5}
            />
            <circle
              cx={40}
              cy={40}
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth={5}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                filter: `drop-shadow(0 0 6px ${ringColor})`,
                transition: "stroke-dashoffset 700ms cubic-bezier(0.22,1,0.36,1)",
              }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg leading-none">{isCompleted ? "🏆" : goal.emoji}</span>
            <span className="mt-0.5 text-[10px] font-bold tracking-wide text-zinc-300">
              {Math.round(goal.progress)}%
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-zinc-100">
                {goal.title}
              </h3>
              {goal.description && (
                <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500">
                  {goal.description}
                </p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              {!isCompleted && onContribute && (
                <button
                  onClick={() => onContribute(goal.id)}
                  className="rounded-lg p-1.5 text-violet-300 transition hover:bg-violet-500/10"
                  aria-label={t("goals.contributeAria")}
                >
                  <Plus size={14} />
                </button>
              )}
              {onEdit && (
                <button
                  onClick={() => onEdit(goal.id)}
                  className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800/60 hover:text-zinc-200"
                  aria-label={t("goals.editAria")}
                >
                  <Pencil size={14} />
                </button>
              )}
              {onDelete && (
                <button
                  onClick={() => onDelete(goal.id)}
                  className="rounded-lg p-1 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                  aria-label={t("goals.deleteAria")}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/70">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${Math.min(goal.progress, 100)}%`,
                background: `linear-gradient(90deg, ${ringColor}55, ${ringColor})`,
                boxShadow: `0 0 10px ${ringColor}`,
              }}
            />
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2 text-xs">
            <span className="text-zinc-400">
              {hideValues ? "•••" : fmt(goal.currentAmount)}{" "}
              <span className="text-zinc-600">{t("goals.ofAmount", { amount: hideValues ? "•••" : fmt(goal.targetAmount) })}</span>
            </span>
            {!isCompleted && (
              <span className="font-semibold text-zinc-300">
                {t("goals.remaining", { amount: hideValues ? "•••" : fmt(goal.remaining) })}
              </span>
            )}
            {isCompleted && (
              <span className="flex items-center gap-1 font-semibold text-emerald-400">
                <Trophy size={11} /> {t("goals.completed")}
              </span>
            )}
          </div>

          {projection && goal.targetDate && !isCompleted && (
            <div className="mt-2 flex items-center gap-1.5 text-[11px]">
              <CalendarClock size={11} className="text-zinc-500" />
              <span className="text-zinc-500">
                {t("goals.targetFor", { date: formatDate(goal.targetDate, intlLocale) ?? "" })}
              </span>
              {projection.isOnTrack === false && (
                <span className="ml-auto rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                  {t("goals.behind")}
                </span>
              )}
              {projection.isOnTrack === true && (
                <span className="ml-auto rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300">
                  {t("goals.onTrack")}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
