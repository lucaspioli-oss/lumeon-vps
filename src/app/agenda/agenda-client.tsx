"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import { format, startOfWeek, addWeeks, subWeeks, addDays, isThisWeek, startOfMonth, endOfMonth, subMonths, addMonths, isSameMonth, startOfWeek as sow, endOfWeek as eow } from "date-fns";
import { useDateLocale } from "@/lib/hooks/use-date-locale";
import { ChevronLeft, ChevronRight, Plus, Unplug, Calendar, LayoutGrid, X } from "lucide-react";
import { WeekCalendar } from "@/components/events/week-calendar";
import { MonthCalendar } from "@/components/events/month-calendar";
import { EventForm } from "@/components/events/event-form";
import { expandEventsInRange } from "@/lib/events";
import type { CalendarEvent, EventOccurrence } from "@/types";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { useCachedFetch } from "@/hooks/use-cached-fetch";

type ViewMode = "week" | "month";

export default function AgendaClient() {
  const t = useTranslations("agenda");
  const tc = useTranslations("common");
  const dfLocale = useDateLocale();
  const [viewMode, setViewMode] = useState<ViewMode>("week");
  const [currentWeekStart, setCurrentWeekStart] = useState(() =>
    startOfWeek(new Date(), { weekStartsOn: 0 })
  );
  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [occurrences, setOccurrences] = useState<EventOccurrence[]>([]);
  const [loading, setLoading] = useState(true);

  // Form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [duplicatingFrom, setDuplicatingFrom] = useState<CalendarEvent | null>(null);
  const [prefillDate, setPrefillDate] = useState<string>("");
  const [prefillTime, setPrefillTime] = useState<string>("");

  // Google Calendar state
  const [gcalStatus, setGcalStatus] = useState<{
    connected: boolean;
    email: string | null;
  }>({ connected: false, email: null });
  const [gcalLoading, setGcalLoading] = useState(false);
  const [gcalToast, setGcalToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Compute date range based on view mode
  const { rangeStart, rangeEnd } = useMemo(() => {
    if (viewMode === "week") {
      const weekEnd = addDays(currentWeekStart, 6);
      return {
        rangeStart: format(currentWeekStart, "yyyy-MM-dd"),
        rangeEnd: format(weekEnd, "yyyy-MM-dd"),
      };
    } else {
      // Month: include full weeks that overlap the month
      const monthStart = startOfMonth(currentMonth);
      const monthEnd = endOfMonth(currentMonth);
      const gridStart = sow(monthStart, { weekStartsOn: 0 });
      const gridEnd = eow(monthEnd, { weekStartsOn: 0 });
      return {
        rangeStart: format(gridStart, "yyyy-MM-dd"),
        rangeEnd: format(gridEnd, "yyyy-MM-dd"),
      };
    }
  }, [viewMode, currentWeekStart, currentMonth]);

  const isCurrentWeek = isThisWeek(currentWeekStart, { weekStartsOn: 0 });
  const isCurrentMonth = isSameMonth(currentMonth, new Date());

  // Handle OAuth callback params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gcal = params.get("gcal");
    if (gcal === "success") {
      setGcalToast({ type: "success", message: t("google.connected") });
      window.history.replaceState({}, "", "/agenda");
    } else if (gcal === "error") {
      const reason = params.get("reason") || "unknown";
      setGcalToast({ type: "error", message: t("google.connectError", { reason }) });
      window.history.replaceState({}, "", "/agenda");
    }
  }, [t]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!gcalToast) return;
    const t = setTimeout(() => setGcalToast(null), 4000);
    return () => clearTimeout(t);
  }, [gcalToast]);

  // Fetch Google Calendar status (SWR cached)
  const { data: cachedGcalStatus } = useCachedFetch<{connected: boolean; email: string | null}>("/api/google-calendar/status");

  useEffect(() => {
    if (cachedGcalStatus) {
      setGcalStatus(cachedGcalStatus);
    }
  }, [cachedGcalStatus]);

  const loadEvents = useCallback(async () => {
    try {
      const [localRes, googleRes] = await Promise.all([
        fetch(`/api/events?startDate=${rangeStart}&endDate=${rangeEnd}`),
        fetch(`/api/google-calendar/events?startDate=${rangeStart}&endDate=${rangeEnd}`).catch(() => null),
      ]);

      let localEvents: CalendarEvent[] = [];
      if (localRes.ok) {
        localEvents = await localRes.json();
      }

      let googleEvents: CalendarEvent[] = [];
      if (googleRes?.ok) {
        const googleData = await googleRes.json();
        if (googleData.connected && googleData.events) {
          googleEvents = googleData.events;
          setGcalStatus((prev) => prev.connected ? prev : { ...prev, connected: true });
        } else if (!googleData.connected && gcalStatus.connected) {
          setGcalStatus({ connected: false, email: null });
          setGcalToast({ type: "error", message: t("google.disconnectedReconnect") });
        }
      }

      // Deduplicate: remove Google events that already exist as local events (synced via googleEventId)
      const localGoogleIds = new Set(
        localEvents
          .map((e) => (e as Record<string, unknown>).googleEventId as string | null)
          .filter(Boolean)
      );
      const filteredGoogleEvents = googleEvents.filter(
        (e) => !localGoogleIds.has((e as Record<string, unknown>).googleEventId as string)
      );

      const allEvents = [...localEvents, ...filteredGoogleEvents];
      setEvents(allEvents);

      const localOccurrences = expandEventsInRange(localEvents, rangeStart, rangeEnd);
      const googleOccurrences: EventOccurrence[] = filteredGoogleEvents.map((e) => ({
        ...e,
        isRecurring: false,
        originalEventId: e.id,
        occurrenceDate: e.startDate,
      }));

      const allOccurrences = [...localOccurrences, ...googleOccurrences].sort((a, b) => {
        const cmp = a.startDate.localeCompare(b.startDate);
        if (cmp !== 0) return cmp;
        return a.startTime.localeCompare(b.startTime);
      });

      setOccurrences(allOccurrences);
    } catch (error) {
      console.error("Error loading events:", error);
    } finally {
      setLoading(false);
    }
  }, [rangeStart, rangeEnd, gcalStatus.connected, t]);

  useEffect(() => {
    setLoading(true);
    loadEvents();
  }, [loadEvents]);

  // Auto-refresh when voice creates/edits/deletes events
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const t = detail?.type;
      if (t === "event" || t === "edit_event" || t === "delete_event") {
        loadEvents();
      }
    };
    window.addEventListener("voice-action-complete", handler);
    return () => window.removeEventListener("voice-action-complete", handler);
  }, [loadEvents]);

  // Navigation
  const goToday = () => {
    if (viewMode === "week") {
      setCurrentWeekStart(startOfWeek(new Date(), { weekStartsOn: 0 }));
    } else {
      setCurrentMonth(new Date());
    }
  };
  const goPrev = () => {
    if (viewMode === "week") {
      setCurrentWeekStart((w) => subWeeks(w, 1));
    } else {
      setCurrentMonth((m) => subMonths(m, 1));
    }
  };
  const goNext = () => {
    if (viewMode === "week") {
      setCurrentWeekStart((w) => addWeeks(w, 1));
    } else {
      setCurrentMonth((m) => addMonths(m, 1));
    }
  };

  const handleCreateEvent = (date: string, time: string) => {
    setEditingEvent(null);
    setDuplicatingFrom(null);
    setPrefillDate(date);
    setPrefillTime(time);
    setIsFormOpen(true);
  };

  const handleEditEvent = (occ: EventOccurrence) => {
    const original = events.find((e) => e.id === occ.originalEventId);
    if (original) {
      setDuplicatingFrom(null);
      setEditingEvent(original);
      setPrefillDate("");
      setPrefillTime("");
      setIsFormOpen(true);
    }
  };

  const handleFormSuccess = () => {
    loadEvents();
  };

  const handleGoogleConnect = async () => {
    setGcalLoading(true);
    try {
      const res = await fetch("/api/google-calendar/connect");
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      }
    } catch {
      setGcalToast({ type: "error", message: t("google.startConnectError") });
      setGcalLoading(false);
    }
  };

  const handleGoogleDisconnect = async () => {
    setGcalLoading(true);
    try {
      await fetch("/api/google-calendar/disconnect", { method: "POST" });
      setGcalStatus({ connected: false, email: null });
      setGcalToast({ type: "success", message: t("google.disconnected") });
      loadEvents();
    } catch {
      setGcalToast({ type: "error", message: t("google.disconnectError") });
    } finally {
      setGcalLoading(false);
    }
  };

  const handleMonthDayClick = (dateStr: string) => {
    // Switch to week view focused on that day's week
    const date = new Date(dateStr + "T12:00:00");
    setCurrentWeekStart(startOfWeek(date, { weekStartsOn: 0 }));
    setViewMode("week");
  };

  const periodLabel = (() => {
    if (viewMode === "week") {
      const weekEnd = addDays(currentWeekStart, 6);
      const start = format(currentWeekStart, "d MMM", { locale: dfLocale });
      const end = format(weekEnd, "d MMM", { locale: dfLocale });
      return `${start} – ${end}`;
    } else {
      return format(currentMonth, "MMMM yyyy", { locale: dfLocale });
    }
  })();

  const isCurrent = viewMode === "week" ? isCurrentWeek : isCurrentMonth;

  return (
    <div className="max-w-6xl mx-auto px-4 pt-6 pb-24">
      {/* Toast */}
      {gcalToast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-sm font-medium shadow-lg transition-all ${
            gcalToast.type === "success"
              ? "bg-emerald-900/90 text-emerald-200 border border-emerald-700/50"
              : "bg-red-900/90 text-red-200 border border-red-700/50"
          }`}
        >
          {gcalToast.message}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{t("title")}</h1>
        <div className="flex items-center gap-2">
          {/* Google Calendar button */}
          {gcalStatus.connected ? (
            <button
              onClick={handleGoogleDisconnect}
              disabled={gcalLoading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-elevated border border-zinc-700/50 text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:border-zinc-600 transition-colors"
              title={t("google.connectedTooltip", { email: gcalStatus.email || "Google Calendar" })}
            >
              {gcalLoading ? (
                <DotSpinner size="xs" />
              ) : (
                <GoogleCalendarIcon className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline max-w-[120px] truncate">
                {gcalStatus.email || t("google.fallbackName")}
              </span>
              <Unplug className="w-3 h-3 opacity-50" />
            </button>
          ) : (
            <button
              onClick={handleGoogleConnect}
              disabled={gcalLoading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-elevated border border-zinc-700/50 text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:border-primary-500/50 transition-colors"
            >
              {gcalLoading ? (
                <DotSpinner size="xs" />
              ) : (
                <GoogleCalendarIcon className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{t("google.label")}</span>
            </button>
          )}

          <button
            onClick={() => handleCreateEvent(format(new Date(), "yyyy-MM-dd"), "")}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 transition-colors shadow-[0_0_12px_var(--glow-primary)]"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{t("newEvent")}</span>
          </button>
        </div>
      </div>

      {/* Navigation + view toggle */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          {/* Nav controls */}
          <div className="flex items-center gap-0.5 bg-surface-elevated rounded-xl p-1 border border-zinc-200/40 dark:border-zinc-800/40">
            <button
              onClick={goPrev}
              className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={goToday}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                isCurrent
                  ? "bg-zinc-100 dark:bg-zinc-800/50 text-zinc-600 dark:text-zinc-300"
                  : "text-primary-400 hover:bg-primary-950/30 ring-1 ring-primary-500/30"
              }`}
            >
              {tc("today")}
            </button>
            <button
              onClick={goNext}
              className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* View toggle */}
          <div className="flex items-center bg-surface-elevated rounded-xl p-1 border border-zinc-200/40 dark:border-zinc-800/40">
            <button
              onClick={() => setViewMode("week")}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === "week"
                  ? "bg-primary-600/20 text-primary-400 ring-1 ring-primary-500/30"
                  : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
              title={t("viewWeek")}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("viewWeek")}</span>
            </button>
            <button
              onClick={() => setViewMode("month")}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === "month"
                  ? "bg-primary-600/20 text-primary-400 ring-1 ring-primary-500/30"
                  : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
              title={t("viewMonth")}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("viewMonth")}</span>
            </button>
          </div>
        </div>

        <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-200 capitalize">{periodLabel}</span>
      </div>

      {/* Calendar */}
      {loading ? (
        <div className="bg-white dark:bg-surface-card rounded-2xl border border-zinc-200/50 dark:border-zinc-800/50 overflow-hidden">
          {/* Skeleton loading */}
          {viewMode === "week" ? (
            <>
              <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-zinc-200/30 dark:border-zinc-800/30">
                <div className="h-14" />
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="h-14 flex flex-col items-center justify-center border-l border-zinc-200/30 dark:border-zinc-800/30 gap-1">
                    <div className="h-2.5 w-6 bg-surface-skeleton rounded animate-pulse" />
                    <div className="h-4 w-4 bg-surface-skeleton rounded animate-pulse" />
                  </div>
                ))}
              </div>
              <div className="hidden lg:block space-y-0">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-[60px] border-t border-zinc-200/20 dark:border-zinc-800/20 flex items-start">
                    <div className="w-14 flex justify-end pr-2 pt-0">
                      <div className="h-2.5 w-8 bg-surface-skeleton rounded animate-pulse mt-[-5px]" />
                    </div>
                    {i % 3 === 0 && (
                      <div className="ml-2 mt-1 h-8 rounded-lg bg-surface-skeleton animate-pulse" style={{ width: `${60 + Math.random() * 80}px` }} />
                    )}
                  </div>
                ))}
              </div>
              <div className="lg:hidden">
                <div className="flex gap-1.5 px-3 py-3">
                  {Array.from({ length: 7 }).map((_, i) => (
                    <div key={i} className="h-12 w-12 bg-surface-skeleton rounded-xl animate-pulse" />
                  ))}
                </div>
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-[60px] border-t border-zinc-200/20 dark:border-zinc-800/20 flex items-start px-2 pt-1">
                    <div className="h-2.5 w-8 bg-surface-skeleton rounded animate-pulse" />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-7 border-b border-zinc-200/30 dark:border-zinc-800/30">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="h-8 flex items-center justify-center">
                    <div className="h-2.5 w-6 bg-surface-skeleton rounded animate-pulse" />
                  </div>
                ))}
              </div>
              {Array.from({ length: 5 }).map((_, wi) => (
                <div key={wi} className="grid grid-cols-7 border-b border-zinc-200/20 dark:border-zinc-800/20">
                  {Array.from({ length: 7 }).map((_, di) => (
                    <div key={di} className="min-h-[80px] lg:min-h-[100px] p-1.5 border-l border-zinc-200/20 dark:border-zinc-800/20 first:border-l-0">
                      <div className="flex justify-end mb-1">
                        <div className="h-3 w-3 bg-surface-skeleton rounded animate-pulse" />
                      </div>
                      {(wi + di) % 3 === 0 && (
                        <div className="h-4 w-full bg-surface-skeleton rounded animate-pulse" />
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-surface-card rounded-2xl border border-zinc-200/50 dark:border-zinc-800/50 overflow-hidden">
          {viewMode === "week" ? (
            <WeekCalendar
              weekStart={currentWeekStart}
              occurrences={occurrences}
              onCreateEvent={handleCreateEvent}
              onEditEvent={handleEditEvent}
            />
          ) : (
            <MonthCalendar
              currentMonth={currentMonth}
              occurrences={occurrences}
              onDayClick={handleMonthDayClick}
              onEditEvent={handleEditEvent}
            />
          )}
        </div>
      )}

      {/* Event Form Modal */}
      <EventForm
        isOpen={isFormOpen}
        onClose={() => { setIsFormOpen(false); setEditingEvent(null); setDuplicatingFrom(null); }}
        onSuccess={handleFormSuccess}
        onDuplicate={(event) => { setEditingEvent(null); setDuplicatingFrom(event); setIsFormOpen(true); }}
        editingEvent={editingEvent}
        duplicatingFrom={duplicatingFrom}
        defaultDate={prefillDate}
        defaultTime={prefillTime}
      />
    </div>
  );
}

function GoogleCalendarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} fill="none">
      <path d="M152.637 47.363H47.363v105.274h105.274z" fill="#fff"/>
      <path d="M152.637 200L200 152.637h-47.363z" fill="#1A73E8"/>
      <path d="M200 47.363h-47.363v105.274H200z" fill="#4285F4"/>
      <path d="M152.637 152.637H47.363V200h105.274z" fill="#34A853"/>
      <path d="M0 152.637v23.681C0 189.032 10.968 200 23.681 200h23.682v-47.363z" fill="#188038"/>
      <path d="M200 47.363V23.681C200 10.968 189.032 0 176.319 0h-23.682v47.363z" fill="#1967D2"/>
      <path d="M176.319 0H23.681C10.968 0 0 10.968 0 23.681v128.956h47.363V47.363h105.274V0z" fill="#4285F4"/>
      <path d="M76.375 133.35c-4.938-3.332-8.348-8.19-10.162-14.575l11.378-4.688c1.062 4.05 2.945 7.2 5.648 9.45 2.7 2.25 5.9 3.375 9.562 3.375 3.737 0 6.975-1.2 9.712-3.6 2.737-2.4 4.106-5.4 4.106-9 0-3.675-1.444-6.713-4.331-9.113-2.888-2.4-6.488-3.6-10.8-3.6h-6.694v-11.25h6.019c3.737 0 6.9-1.05 9.487-3.15 2.588-2.1 3.881-4.95 3.881-8.55 0-3.225-1.144-5.775-3.431-7.65-2.288-1.875-5.175-2.813-8.663-2.813-3.412 0-6.113.9-8.1 2.7-1.988 1.8-3.45 3.975-4.35 6.45l-11.25-4.688c1.5-4.125 4.163-7.8 7.987-11.025 3.825-3.225 8.7-4.838 14.625-4.838 4.388 0 8.325.9 11.813 2.7 3.487 1.8 6.225 4.275 8.212 7.425 1.988 3.15 2.981 6.638 2.981 10.462 0 3.9-.937 7.2-2.812 9.9-1.875 2.7-4.2 4.8-6.975 6.3v.675c3.525 1.575 6.394 4.013 8.606 7.313 2.212 3.3 3.319 7.125 3.319 11.475 0 4.275-1.106 8.1-3.319 11.475-2.212 3.375-5.269 6.038-9.169 7.988-3.9 1.95-8.269 2.925-13.106 2.925-5.737 0-10.787-1.669-15.075-5z" fill="#1A73E8"/>
      <path d="M141.244 71.437l-12.488 9.038-6.244-9.488 21.731-15.675h8.625v81h-11.625z" fill="#1A73E8"/>
    </svg>
  );
}
