"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { useTranslations } from "next-intl";
import { format, isToday, addDays } from "date-fns";
import { useDateLocale } from "@/lib/hooks/use-date-locale";
import { Plus, CalendarDays, ExternalLink } from "lucide-react";
import { EventBlock } from "./event-block";
import { calculateEventPosition } from "@/lib/events";
import type { EventOccurrence } from "@/types";

interface WeekCalendarProps {
  weekStart: Date;
  occurrences: EventOccurrence[];
  onCreateEvent: (date: string, time: string) => void;
  onEditEvent: (event: EventOccurrence) => void;
}

const GRID_START_HOUR = 0;
const GRID_END_HOUR = 24;
const HOUR_HEIGHT = 60; // px per hour
const HOURS = Array.from({ length: GRID_END_HOUR - GRID_START_HOUR }, (_, i) => GRID_START_HOUR + i);

// Chip compacto para eventos de dia inteiro
function AllDayChip({ event, onClick }: { event: EventOccurrence; onClick: (e: EventOccurrence) => void }) {
  const isPureGoogle = event.isGoogleEvent && !event.googleEventId;
  const hasGoogleLink = !!event.htmlLink;
  const handleClick = () => {
    if (isPureGoogle && event.htmlLink) {
      window.open(event.htmlLink, "_blank");
    } else {
      onClick(event);
    }
  };

  return (
    <button
      onClick={handleClick}
      className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium truncate max-w-full transition-colors hover:brightness-125"
      style={{
        borderLeft: `3px solid ${event.color}`,
        background: `${event.color}20`,
        color: event.color,
      }}
      title={event.title}
    >
      <span className="truncate">{event.title}</span>
      {hasGoogleLink && <ExternalLink className="w-2.5 h-2.5 flex-shrink-0 opacity-70" />}
    </button>
  );
}

export function WeekCalendar({ weekStart, occurrences, onCreateEvent, onEditEvent }: WeekCalendarProps) {
  const t = useTranslations("agenda");
  const dfLocale = useDateLocale();
  const scrollRef = useRef<HTMLDivElement>(null);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  // Separar all-day vs timed
  const { allDayByDate, timedOccurrences } = useMemo(() => {
    const allDay = new Map<string, EventOccurrence[]>();
    const timed: EventOccurrence[] = [];
    for (const occ of occurrences) {
      if (occ.isAllDay) {
        const key = occ.occurrenceDate;
        if (!allDay.has(key)) allDay.set(key, []);
        allDay.get(key)!.push(occ);
      } else {
        timed.push(occ);
      }
    }
    return { allDayByDate: allDay, timedOccurrences: timed };
  }, [occurrences]);

  const hasAllDay = allDayByDate.size > 0;

  // Auto-scroll to current hour on mount
  useEffect(() => {
    if (scrollRef.current) {
      const now = new Date();
      const currentHour = now.getHours();
      // Account for sticky header (~56px) + grid padding (8px)
      const stickyOffset = 64;
      const scrollTo = Math.max(0, stickyOffset + (currentHour - GRID_START_HOUR - 1) * HOUR_HEIGHT);
      scrollRef.current.scrollTop = scrollTo;
    }
  }, []);

  const getTimedForDay = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return timedOccurrences.filter((o) => o.occurrenceDate === dateStr);
  };

  const handleSlotClick = (day: Date, hour: number) => {
    const dateStr = format(day, "yyyy-MM-dd");
    const timeStr = `${String(hour).padStart(2, "0")}:00`;
    onCreateEvent(dateStr, timeStr);
  };

  const nowMinutes = (() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  })();

  const gridMinutes = (GRID_END_HOUR - GRID_START_HOUR) * 60;
  const nowPercent = ((nowMinutes - GRID_START_HOUR * 60) / gridMinutes) * 100;
  const showNowLine = nowPercent >= 0 && nowPercent <= 100;

  const hasEvents = occurrences.length > 0;

  return (
    <div className="flex flex-col h-full">
      {/* Desktop: full week grid */}
      <div className="hidden lg:block">
        <div ref={scrollRef} className="overflow-y-auto relative" style={{ maxHeight: "calc(100vh - 180px)" }}>
          {/* Sticky header */}
          <div className="sticky top-0 z-30 bg-surface-base">
            {/* Day headers */}
            <div className="flex border-b border-zinc-700/40">
              <div className="w-14 flex-shrink-0 h-14" />
              <div className="flex-1 grid grid-cols-7">
                {days.map((day) => {
                  const today = isToday(day);
                  const dateStr = format(day, "yyyy-MM-dd");
                  const dayAllEvents = occurrences.filter((o) => o.occurrenceDate === dateStr);
                  const eventColors = [...new Set(dayAllEvents.map((o) => o.color))].slice(0, 3);

                  return (
                    <div
                      key={day.toISOString()}
                      className={`h-14 flex flex-col items-center justify-center border-l border-zinc-800/30 transition-colors ${
                        today ? "bg-primary-950/15" : ""
                      }`}
                    >
                      <span className={`text-[10px] uppercase tracking-wider ${today ? "text-primary-400 font-semibold" : "text-zinc-400"}`}>
                        {format(day, "EEE", { locale: dfLocale })}
                      </span>
                      <div className="flex flex-col items-center gap-0.5">
                        {today ? (
                          <span className="w-7 h-7 flex items-center justify-center rounded-full bg-primary-600 text-white text-sm font-bold shadow-[0_0_10px_var(--glow-primary)]">
                            {format(day, "d")}
                          </span>
                        ) : (
                          <span className="text-sm font-bold text-zinc-600 dark:text-zinc-300">
                            {format(day, "d")}
                          </span>
                        )}
                        {eventColors.length > 0 && (
                          <div className="flex gap-0.5">
                            {eventColors.map((color, i) => (
                              <div
                                key={i}
                                className="w-1 h-1 rounded-full"
                                style={{ backgroundColor: color }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* All-day events banner */}
            {hasAllDay && (
              <div className="flex border-b border-zinc-700/40 bg-surface-elevated/50">
                <div className="w-14 flex-shrink-0 flex items-center justify-end pr-2">
                  <span className="text-[9px] text-zinc-500 font-medium uppercase">{t("calendar.allDayShort")}</span>
                </div>
                <div className="flex-1 grid grid-cols-7">
                  {days.map((day) => {
                    const dateStr = format(day, "yyyy-MM-dd");
                    const dayAllDay = allDayByDate.get(dateStr) || [];
                    return (
                      <div key={dateStr} className="border-l border-zinc-800/30 px-1 py-1.5 space-y-0.5 min-h-[28px]">
                        {dayAllDay.map((occ) => (
                          <AllDayChip key={occ.originalEventId} event={occ} onClick={onEditEvent} />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Empty state overlay */}
          {!hasEvents && (
            <div className="absolute inset-0 flex flex-col items-center justify-center z-10 pointer-events-none">
              <CalendarDays className="w-10 h-10 text-zinc-700 mb-2" />
              <p className="text-sm text-zinc-600">{t("calendar.noEventsWeek")}</p>
            </div>
          )}

          {/* Time grid */}
          <div className="pt-2 pb-4">
            <div className="flex" style={{ height: HOURS.length * HOUR_HEIGHT }}>
              {/* Time labels */}
              <div className="w-14 flex-shrink-0 relative">
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="absolute right-2 text-[11px] text-zinc-500 font-medium -translate-y-1/2"
                    style={{ top: (hour - GRID_START_HOUR) * HOUR_HEIGHT }}
                  >
                    {String(hour).padStart(2, "0")}:00
                  </div>
                ))}
                {/* 23:00 label */}
                <div
                  className="absolute right-2 text-[11px] text-zinc-500 font-medium -translate-y-1/2"
                  style={{ top: HOURS.length * HOUR_HEIGHT }}
                >
                  {String(GRID_END_HOUR).padStart(2, "0")}:00
                </div>
              </div>

              {/* Day columns */}
              <div className="flex-1 grid grid-cols-7">
                {days.map((day, colIdx) => {
                  const today = isToday(day);
                  const dayOccurrences = getTimedForDay(day);

                  return (
                    <div
                      key={colIdx}
                      className={`relative border-l border-zinc-800/30 ${today ? "bg-primary-950/10" : ""}`}
                    >
                      {/* Hour grid lines + half-hour lines */}
                      {HOURS.map((hour) => (
                        <div
                          key={hour}
                          className="absolute w-full cursor-pointer hover:bg-zinc-800/15 transition-colors group"
                          style={{ top: (hour - GRID_START_HOUR) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                          onClick={() => handleSlotClick(day, hour)}
                        >
                          <div className="absolute top-0 left-0 right-0 border-t border-zinc-800/30" />
                          <div className="absolute top-1/2 left-0 right-0 border-t border-dashed border-zinc-800/15" />
                          <Plus className="w-3.5 h-3.5 text-zinc-600 opacity-0 group-hover:opacity-100 transition-opacity absolute top-1 right-1" />
                        </div>
                      ))}

                      {/* Timed Events only */}
                      {dayOccurrences.map((occ) => {
                        const { top, height } = calculateEventPosition(
                          occ.startTime,
                          occ.endTime,
                          GRID_START_HOUR,
                          GRID_END_HOUR
                        );
                        return (
                          <EventBlock
                            key={`${occ.originalEventId}-${occ.occurrenceDate}`}
                            event={occ}
                            style={{ top: `${top}%`, height: `${height}%` }}
                            onClick={onEditEvent}
                          />
                        );
                      })}

                      {/* Now line */}
                      {today && showNowLine && (
                        <div
                          className="absolute left-0 right-0 z-20 pointer-events-none"
                          style={{ top: `${nowPercent}%` }}
                        >
                          <div className="flex items-center">
                            <div className="w-2.5 h-2.5 rounded-full bg-primary-500 -ml-[5px] shadow-[0_0_8px_var(--glow-primary)]" />
                            <div className="flex-1 h-[2px] bg-gradient-to-r from-primary-500 via-primary-500/80 to-primary-500/20" />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile: single day view with day selector */}
      <MobileDayView
        days={days}
        occurrences={occurrences}
        allDayByDate={allDayByDate}
        timedOccurrences={timedOccurrences}
        onCreateEvent={onCreateEvent}
        onEditEvent={onEditEvent}
      />
    </div>
  );
}

function MobileDayView({
  days,
  occurrences,
  allDayByDate,
  timedOccurrences,
  onCreateEvent,
  onEditEvent,
}: {
  days: Date[];
  occurrences: EventOccurrence[];
  allDayByDate: Map<string, EventOccurrence[]>;
  timedOccurrences: EventOccurrence[];
  onCreateEvent: (date: string, time: string) => void;
  onEditEvent: (event: EventOccurrence) => void;
}) {
  const t = useTranslations("agenda");
  const dfLocale = useDateLocale();
  const scrollRef = useRef<HTMLDivElement>(null);
  const todayIndex = days.findIndex((d) => isToday(d));
  const [selectedDay, setSelectedDay] = useState(todayIndex >= 0 ? todayIndex : 0);

  const selectedDate = days[selectedDay];
  const dateStr = format(selectedDate, "yyyy-MM-dd");
  const dayTimedOccs = timedOccurrences.filter((o) => o.occurrenceDate === dateStr);
  const dayAllDayOccs = allDayByDate.get(dateStr) || [];
  const dayAllOccs = occurrences.filter((o) => o.occurrenceDate === dateStr);

  // Count events per day for badges
  const eventCountByDay = useMemo(() => {
    return days.map((day) => {
      const ds = format(day, "yyyy-MM-dd");
      return occurrences.filter((o) => o.occurrenceDate === ds).length;
    });
  }, [days, occurrences]);

  // Auto-scroll to current hour
  useEffect(() => {
    if (scrollRef.current) {
      const now = new Date();
      const scrollTo = Math.max(0, (now.getHours() - GRID_START_HOUR - 1)) * HOUR_HEIGHT;
      scrollRef.current.scrollTop = scrollTo;
    }
  }, [selectedDay]);

  const nowMinutes = (() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  })();

  const gridMinutes = (GRID_END_HOUR - GRID_START_HOUR) * 60;
  const nowPercent = ((nowMinutes - GRID_START_HOUR * 60) / gridMinutes) * 100;
  const showNowLine = isToday(selectedDate) && nowPercent >= 0 && nowPercent <= 100;

  return (
    <div className="lg:hidden flex flex-col h-full">
      {/* Day selector */}
      <div className="flex gap-1.5 px-3 py-3 overflow-x-auto scrollbar-hide">
        {days.map((day, idx) => {
          const today = isToday(day);
          const active = idx === selectedDay;
          const eventCount = eventCountByDay[idx];
          return (
            <button
              key={idx}
              onClick={() => setSelectedDay(idx)}
              className={`relative flex flex-col items-center px-3 py-2 rounded-xl min-w-[48px] transition-all duration-200 ${
                active
                  ? "bg-primary-600 text-white shadow-[0_0_12px_var(--glow-primary)]"
                  : today
                  ? "bg-primary-950/30 text-primary-400 ring-1 ring-primary-500/40"
                  : "bg-surface-elevated text-zinc-400 hover:bg-zinc-800"
              }`}
            >
              <span className="text-[10px] uppercase tracking-wider font-medium">
                {format(day, "EEE", { locale: dfLocale })}
              </span>
              <span className="text-sm font-bold">{format(day, "d")}</span>
              {eventCount > 0 && !active && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary-600 text-[9px] font-bold text-white flex items-center justify-center">
                  {eventCount > 9 ? "9+" : eventCount}
                </span>
              )}
              {eventCount > 0 && active && (
                <div className="flex gap-0.5 mt-0.5">
                  {Array.from({ length: Math.min(eventCount, 3) }).map((_, i) => (
                    <div key={i} className="w-1 h-1 rounded-full bg-white/70" />
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* All-day events banner (mobile) */}
      {dayAllDayOccs.length > 0 && (
        <div className="px-3 pb-2 flex flex-wrap gap-1.5">
          {dayAllDayOccs.map((occ) => (
            <AllDayChip key={occ.originalEventId} event={occ} onClick={onEditEvent} />
          ))}
        </div>
      )}

      {/* Time grid */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto" style={{ maxHeight: "calc(100vh - 260px)" }}>
        <div className="relative" style={{ height: HOURS.length * HOUR_HEIGHT }}>
          {/* Empty state */}
          {dayAllOccs.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <CalendarDays className="w-8 h-8 text-zinc-700 mb-1.5" />
              <p className="text-sm text-zinc-600">{t("calendar.noEventsToday")}</p>
            </div>
          )}

          {HOURS.map((hour) => (
            <div
              key={hour}
              className="absolute w-full flex items-start cursor-pointer hover:bg-zinc-800/15 transition-colors group"
              style={{ top: (hour - GRID_START_HOUR) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
              onClick={() => {
                const timeStr = `${String(hour).padStart(2, "0")}:00`;
                onCreateEvent(dateStr, timeStr);
              }}
            >
              <div className="absolute top-0 left-0 right-0 border-t border-zinc-800/30" />
              <div className="absolute top-1/2 left-0 right-0 border-t border-dashed border-zinc-800/15" />
              <span className="text-[11px] text-zinc-500 font-medium w-12 pl-2 pt-1 flex-shrink-0">
                {String(hour).padStart(2, "0")}:00
              </span>
              <Plus className="w-3.5 h-3.5 text-zinc-600 opacity-0 group-hover:opacity-100 transition-opacity absolute right-2 top-1" />
            </div>
          ))}

          {/* Timed Events only */}
          <div className="absolute inset-0 left-12">
            {dayTimedOccs.map((occ) => {
              const { top, height } = calculateEventPosition(
                occ.startTime,
                occ.endTime,
                GRID_START_HOUR,
                GRID_END_HOUR
              );
              return (
                <EventBlock
                  key={`${occ.originalEventId}-${occ.occurrenceDate}`}
                  event={occ}
                  style={{ top: `${top}%`, height: `${height}%` }}
                  onClick={onEditEvent}
                />
              );
            })}
          </div>

          {/* Now line */}
          {showNowLine && (
            <div
              className="absolute left-0 right-0 z-20 pointer-events-none"
              style={{ top: `${nowPercent}%` }}
            >
              <div className="flex items-center">
                <div className="w-2.5 h-2.5 rounded-full bg-primary-500 ml-0.5 shadow-[0_0_8px_var(--glow-primary)]" />
                <div className="flex-1 h-[2px] bg-gradient-to-r from-primary-500 via-primary-500/80 to-primary-500/20" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
