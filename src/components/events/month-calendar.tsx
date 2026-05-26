"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { format, isToday, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, isSameMonth } from "date-fns";
import { CalendarDays, ExternalLink } from "lucide-react";
import type { EventOccurrence } from "@/types";

interface MonthCalendarProps {
  currentMonth: Date;
  occurrences: EventOccurrence[];
  onDayClick: (date: string) => void;
  onEditEvent: (event: EventOccurrence) => void;
}

export function MonthCalendar({ currentMonth, occurrences, onDayClick, onEditEvent }: MonthCalendarProps) {
  const t = useTranslations("agenda");
  const DOW_LABELS = [
    t("weekdays.sun"),
    t("weekdays.mon"),
    t("weekdays.tue"),
    t("weekdays.wed"),
    t("weekdays.thu"),
    t("weekdays.fri"),
    t("weekdays.sat"),
  ];

  // Build grid of weeks
  const weeks = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const result: Date[][] = [];
    let current = gridStart;
    while (current <= gridEnd) {
      const week: Date[] = [];
      for (let i = 0; i < 7; i++) {
        week.push(current);
        current = addDays(current, 1);
      }
      result.push(week);
    }
    return result;
  }, [currentMonth]);

  // Group occurrences by date
  const occByDate = useMemo(() => {
    const map = new Map<string, EventOccurrence[]>();
    for (const occ of occurrences) {
      const key = occ.occurrenceDate;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(occ);
    }
    return map;
  }, [occurrences]);

  const hasEvents = occurrences.length > 0;

  return (
    <div className="flex flex-col">
      {/* DOW Header */}
      <div className="grid grid-cols-7 border-b border-zinc-700/40">
        {DOW_LABELS.map((label) => (
          <div key={label} className="py-2.5 text-center text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
            {label}
          </div>
        ))}
      </div>

      {/* Weeks grid */}
      <div className="relative">
        {!hasEvents && (
          <div className="absolute inset-0 flex flex-col items-center justify-center z-10 pointer-events-none">
            <CalendarDays className="w-10 h-10 text-zinc-700 mb-2" />
            <p className="text-sm text-zinc-600">{t("calendar.noEventsMonth")}</p>
          </div>
        )}

        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 border-b border-zinc-800/20">
            {week.map((day) => {
              const dateStr = format(day, "yyyy-MM-dd");
              const today = isToday(day);
              const inMonth = isSameMonth(day, currentMonth);
              const dayEvents = occByDate.get(dateStr) || [];
              const maxShow = 3;
              const overflow = dayEvents.length - maxShow;

              return (
                <button
                  key={dateStr}
                  onClick={() => onDayClick(dateStr)}
                  className={cn(
                    "min-h-[80px] lg:min-h-[100px] p-1 lg:p-1.5 text-left border-l border-zinc-800/20 first:border-l-0 transition-colors hover:bg-zinc-800/20",
                    !inMonth && "opacity-35",
                    today && "bg-primary-950/10"
                  )}
                >
                  {/* Day number */}
                  <div className="flex justify-end mb-1">
                    {today ? (
                      <span className="w-6 h-6 flex items-center justify-center rounded-full bg-primary-600 text-white text-xs font-bold shadow-[0_0_8px_var(--glow-primary)]">
                        {format(day, "d")}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-zinc-400 pr-0.5">
                        {format(day, "d")}
                      </span>
                    )}
                  </div>

                  {/* Events */}
                  <div className="space-y-0.5">
                    {dayEvents.slice(0, maxShow).map((occ) => (
                      <div
                        key={occ.originalEventId + occ.occurrenceDate}
                        className="flex items-center gap-1 px-1 py-0.5 rounded text-[9px] lg:text-[10px] font-medium truncate cursor-pointer hover:brightness-125 transition-colors"
                        style={{
                          borderLeft: `2px solid ${occ.color}`,
                          background: `${occ.color}15`,
                          color: occ.color,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (occ.isGoogleEvent && !occ.googleEventId && occ.htmlLink) {
                            window.open(occ.htmlLink, "_blank");
                          } else {
                            onEditEvent(occ);
                          }
                        }}
                        title={occ.isAllDay ? t("block.allDayTitle", { title: occ.title }) : `${occ.startTime} ${occ.title}`}
                      >
                        {!occ.isAllDay && (
                          <span className="opacity-60 flex-shrink-0">{occ.startTime.slice(0, 5)}</span>
                        )}
                        <span className="truncate">{occ.title}</span>
                        {occ.htmlLink && <ExternalLink className="w-2 h-2 flex-shrink-0 opacity-50" />}
                      </div>
                    ))}
                    {overflow > 0 && (
                      <span className="text-[9px] text-zinc-500 font-medium pl-1">{t("calendar.moreCount", { count: overflow })}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function cn(...classes: (string | false | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}
