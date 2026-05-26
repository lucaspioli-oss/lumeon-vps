"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { CalendarDays, ChevronRight, Globe } from "lucide-react";
import { format, addDays, isToday, isTomorrow, parseISO } from "date-fns";
import { useDateLocale } from "@/lib/hooks/use-date-locale";

interface CalendarEvent {
  id: string;
  title: string;
  startDate: string;
  startTime: string;
  endTime: string;
  color: string;
  category: string;
  isGoogleEvent?: boolean;
  isAllDay?: boolean;
  googleEventId?: string | null;
  recurrence?: string | null;
  recurrenceEnd?: string | null;
  weekdays?: string | null;
}

/**
 * For recurring events, calculates the next occurrence date on or after today.
 * Returns null if no future occurrence exists within range.
 */
function getNextOccurrenceDate(event: CalendarEvent, today: Date): string | null {
  if (!event.recurrence) return event.startDate;

  const todayStr = format(today, "yyyy-MM-dd");
  const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startDate = parseISO(event.startDate);

  // Already past recurrence end
  if (event.recurrenceEnd && event.recurrenceEnd < todayStr) return null;

  // Weekly with specific weekdays
  if (event.recurrence === "weekly" && event.weekdays) {
    const dayNums = event.weekdays.split(",").map(Number);
    for (let i = 0; i <= 7; i++) {
      const candidate = addDays(todayDate, i);
      if (dayNums.includes(candidate.getDay())) {
        return format(candidate, "yyyy-MM-dd");
      }
    }
    return null;
  }

  switch (event.recurrence) {
    case "daily":
      return todayStr;

    case "weekly": {
      const startDow = startDate.getDay();
      const todayDow = todayDate.getDay();
      const daysUntil = (startDow - todayDow + 7) % 7;
      return format(addDays(todayDate, daysUntil), "yyyy-MM-dd");
    }

    case "biweekly": {
      const msPerDay = 86400000;
      const diffDays = Math.round((todayDate.getTime() - startDate.getTime()) / msPerDay);
      if (diffDays <= 0) return event.startDate;
      const cyclePos = diffDays % 14;
      const daysUntilNext = cyclePos === 0 ? 0 : 14 - cyclePos;
      return format(addDays(todayDate, daysUntilNext), "yyyy-MM-dd");
    }

    case "monthly": {
      const dayOfMonth = startDate.getDate();
      let candidate = new Date(todayDate.getFullYear(), todayDate.getMonth(), dayOfMonth);
      if (format(candidate, "yyyy-MM-dd") < todayStr) {
        candidate = new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, dayOfMonth);
      }
      return format(candidate, "yyyy-MM-dd");
    }

    case "yearly": {
      let candidate = new Date(todayDate.getFullYear(), startDate.getMonth(), startDate.getDate());
      if (format(candidate, "yyyy-MM-dd") < todayStr) {
        candidate = new Date(todayDate.getFullYear() + 1, startDate.getMonth(), startDate.getDate());
      }
      return format(candidate, "yyyy-MM-dd");
    }

    default:
      return null;
  }
}

interface UpcomingEventsCardProps {
  onNavigate?: () => void;
  refreshKey?: number;
}

export function UpcomingEventsCard({ onNavigate, refreshKey }: UpcomingEventsCardProps) {
  const t = useTranslations("dashboard");
  const dfLocale = useDateLocale();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchEvents = useCallback(async () => {
    try {
      const today = new Date();
      const startDate = format(today, "yyyy-MM-dd");
      const endDate = format(addDays(today, 7), "yyyy-MM-dd");

      const [internalRes, googleRes] = await Promise.all([
        fetch(`/api/events?startDate=${startDate}&endDate=${endDate}`),
        fetch(`/api/google-calendar/events?startDate=${startDate}&endDate=${endDate}`).catch(() => null),
      ]);

      let allEvents: CalendarEvent[] = [];

      if (internalRes.ok) {
        const internal = await internalRes.json();
        allEvents.push(...(Array.isArray(internal) ? internal : []));
      }

      if (googleRes?.ok) {
        const google = await googleRes.json();
        if (google.connected && Array.isArray(google.events)) {
          // Dedup: remove internal events that are already synced to Google
          const googleIds = new Set(
            google.events.map((e: CalendarEvent) => e.googleEventId).filter(Boolean)
          );
          allEvents = allEvents.filter(
            (e) => !e.googleEventId || !googleIds.has(e.googleEventId)
          );
          allEvents.push(...google.events);
        }
      }

      // For recurring events, resolve next occurrence; filter out past/ended events
      const nowStr = format(today, "HH:mm");
      const todayStr = format(today, "yyyy-MM-dd");
      const endDateStr = format(addDays(today, 7), "yyyy-MM-dd");

      const resolved: CalendarEvent[] = [];
      for (const e of allEvents) {
        if (e.recurrence) {
          // Compute next occurrence and replace startDate for display
          const nextDate = getNextOccurrenceDate(e, today);
          if (!nextDate || nextDate > endDateStr) continue; // Out of window
          resolved.push({ ...e, startDate: nextDate });
        } else {
          // Non-recurring: filter out past events
          if (e.startDate > todayStr) {
            resolved.push(e);
          } else if (e.startDate === todayStr) {
            if (e.isAllDay) { resolved.push(e); continue; }
            const endTime = e.endTime || e.startTime;
            if (endTime >= nowStr) resolved.push(e);
          }
          // e.startDate < todayStr → skip
        }
      }

      // Sort by date + time, take first 5
      resolved.sort((a, b) => {
        const dateCompare = a.startDate.localeCompare(b.startDate);
        if (dateCompare !== 0) return dateCompare;
        return a.startTime.localeCompare(b.startTime);
      });

      setEvents(resolved.slice(0, 5));
    } catch {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents, refreshKey]);

  function formatEventDate(dateStr: string): string {
    const date = parseISO(dateStr);
    if (isToday(date)) return t("upcomingEvents.today");
    if (isTomorrow(date)) return t("upcomingEvents.tomorrow");
    return format(date, "EEE, d MMM", { locale: dfLocale });
  }

  if (loading) {
    return (
      <Card className="p-4">
        <div className="animate-pulse">
          <div className="h-5 bg-zinc-200 dark:bg-zinc-700 rounded w-40 mb-4" />
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-700" />
                <div className="flex-1">
                  <div className="h-4 bg-zinc-200 dark:bg-zinc-700 rounded w-3/4 mb-1" />
                  <div className="h-3 bg-zinc-200 dark:bg-zinc-700 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-primary-500" />
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{t("upcomingEvents.title")}</h3>
        </div>
        {onNavigate && (
          <button
            onClick={onNavigate}
            className="flex items-center gap-1 text-xs text-primary-400 hover:text-primary-300 transition-colors"
          >
            {t("upcomingEvents.viewAgenda")}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {events.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400 text-center py-4">
          Nenhum evento nos próximos 7 dias
        </p>
      ) : (
        <div className="space-y-2.5">
          {events.map((event) => (
            <div key={event.id} className="flex items-start gap-3 py-1.5">
              <div
                className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1.5"
                style={{ backgroundColor: event.color }}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100 truncate">
                  {event.title}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {formatEventDate(event.startDate)}
                    {!event.isAllDay && ` · ${event.startTime}`}
                  </span>
                  {event.isGoogleEvent && (
                    <Globe className="w-3 h-3 text-zinc-400 dark:text-zinc-500" />
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
