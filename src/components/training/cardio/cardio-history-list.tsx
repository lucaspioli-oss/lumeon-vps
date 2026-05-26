"use client";

import { useTranslations } from "next-intl";
import { ACTIVITY_TYPE_LABELS } from "@/types/training";
import type { CardioSession } from "@/types/training";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";

interface CardioHistoryListProps {
  sessions: CardioSession[];
}

function formatPace(totalSeconds: number | null | undefined): string {
  if (!totalSeconds) return "--:--";
  const min = Math.floor(totalSeconds / 60);
  const sec = totalSeconds % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
}

function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return "--";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h${m > 0 ? `${m}min` : ""}`;
  return `${m}min`;
}

function formatDistance(meters: number | null | undefined): string {
  if (!meters) return "--";
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)}km`;
  }
  return `${Math.round(meters)}m`;
}

const TYPE_ICONS: Record<string, string> = {
  run: "🏃",
  walk: "🚶",
  bike: "🚴",
  swim: "🏊",
  hike: "🥾",
};

export function CardioHistoryList({ sessions }: CardioHistoryListProps) {
  const t = useTranslations("training");
  const intlLocale = useIntlLocale();
  // Group by week
  const grouped = groupByWeek(sessions);

  return (
    <div className="space-y-5">
      <h3 className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
        {t("cardio.history.title")}
      </h3>

      {grouped.map((group) => (
        <div key={group.labelKey} className="space-y-2">
          <p className="text-[11px] font-medium text-zinc-500 pl-1">{t(`cardio.history.${group.labelKey}`)}</p>
          {group.sessions.map((session) => (
            <div
              key={session.id}
              className="bg-surface-card rounded-xl border border-zinc-800 p-3 flex items-center gap-3"
            >
              {/* Type Icon */}
              <div className="w-9 h-9 rounded-lg bg-zinc-900 flex items-center justify-center text-lg shrink-0">
                {TYPE_ICONS[session.activityType] || "🏃"}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-zinc-200 truncate">
                  {session.title || (ACTIVITY_TYPE_LABELS[session.activityType] ? t(`activityTypes.${session.activityType}`) : t("cardio.history.activityFallback"))}
                </p>
                <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                  <span>{new Date(session.startedAt).toLocaleDateString(intlLocale, { day: "2-digit", month: "short" })}</span>
                  {session.source === "strava" && (
                    <span className="text-[#FC4C02]">Strava</span>
                  )}
                </div>
              </div>

              {/* Stats */}
              <div className="text-right shrink-0">
                <p className="text-sm font-semibold text-zinc-200">
                  {formatDistance(session.distanceMeters)}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <span>{formatDuration(session.durationSec)}</span>
                  <span className="text-zinc-700">|</span>
                  <span>{formatPace(session.avgPaceSec)} /km</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function groupByWeek(sessions: CardioSession[]) {
  const groups: Array<{ labelKey: string; sessions: CardioSession[] }> = [];
  const now = new Date();
  const thisWeekStart = getWeekStart(now);
  const lastWeekStart = new Date(thisWeekStart);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);

  const thisWeek: CardioSession[] = [];
  const lastWeek: CardioSession[] = [];
  const older: CardioSession[] = [];

  for (const s of sessions) {
    const date = new Date(s.startedAt);
    if (date >= thisWeekStart) {
      thisWeek.push(s);
    } else if (date >= lastWeekStart) {
      lastWeek.push(s);
    } else {
      older.push(s);
    }
  }

  if (thisWeek.length > 0) groups.push({ labelKey: "thisWeek", sessions: thisWeek });
  if (lastWeek.length > 0) groups.push({ labelKey: "lastWeek", sessions: lastWeek });
  if (older.length > 0) groups.push({ labelKey: "older", sessions: older });

  return groups;
}

function getWeekStart(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}
