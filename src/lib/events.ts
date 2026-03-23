import { addDays, addWeeks, addMonths, addYears, parseISO, format, isBefore, isAfter, isEqual } from "date-fns";
import type { CalendarEvent, EventOccurrence, EventRecurrence } from "@/types";

/**
 * Expands a list of events (some recurring) into concrete occurrences
 * within the given date range [rangeStart, rangeEnd].
 */
export function expandEventsInRange(
  events: CalendarEvent[],
  rangeStart: string,
  rangeEnd: string
): EventOccurrence[] {
  const occurrences: EventOccurrence[] = [];
  const rangeStartDate = parseISO(rangeStart);
  const rangeEndDate = parseISO(rangeEnd);

  for (const event of events) {
    if (!event.recurrence) {
      const eventStart = parseISO(event.startDate);
      const eventEnd = parseISO(event.endDate);
      if (
        (isAfter(eventEnd, rangeStartDate) || isEqual(eventEnd, rangeStartDate)) &&
        (isBefore(eventStart, rangeEndDate) || isEqual(eventStart, rangeEndDate))
      ) {
        occurrences.push({
          ...event,
          isRecurring: false,
          originalEventId: event.id,
          occurrenceDate: event.startDate,
        });
      }
    } else {
      const recEnd = event.recurrenceEnd
        ? parseISO(event.recurrenceEnd)
        : rangeEndDate;
      const effectiveEnd = isBefore(recEnd, rangeEndDate) ? recEnd : rangeEndDate;

      const durationDays = Math.round(
        (parseISO(event.endDate).getTime() - parseISO(event.startDate).getTime()) / (1000 * 60 * 60 * 24)
      );

      // Parse exception dates (comma-separated YYYY-MM-DD)
      const exceptionSet = new Set(
        event.exceptions ? event.exceptions.split(",").map((d) => d.trim()) : []
      );

      // Weekly with specific weekdays (e.g., "1,3" = Mon+Wed)
      if (event.recurrence === "weekly" && event.weekdays) {
        const weekdayNums = event.weekdays.split(",").map(Number);
        for (const wd of weekdayNums) {
          let currentDate = parseISO(event.startDate);
          // Advance to first occurrence of this weekday
          while (currentDate.getDay() !== wd) {
            currentDate = addDays(currentDate, 1);
          }
          let count = 0;
          while ((isBefore(currentDate, effectiveEnd) || isEqual(currentDate, effectiveEnd)) && count < 500) {
            const occStart = format(currentDate, "yyyy-MM-dd");
            const occEnd = format(addDays(currentDate, durationDays), "yyyy-MM-dd");
            if (
              !exceptionSet.has(occStart) &&
              (isAfter(parseISO(occEnd), rangeStartDate) || isEqual(parseISO(occEnd), rangeStartDate)) &&
              (isBefore(currentDate, rangeEndDate) || isEqual(currentDate, rangeEndDate))
            ) {
              occurrences.push({
                ...event,
                startDate: occStart,
                endDate: occEnd,
                isRecurring: true,
                originalEventId: event.id,
                occurrenceDate: occStart,
              });
            }
            currentDate = addWeeks(currentDate, 1);
            count++;
          }
        }
      } else {
        const advanceFn = getAdvanceFn(event.recurrence);
        let currentDate = parseISO(event.startDate);
        let count = 0;

        while ((isBefore(currentDate, effectiveEnd) || isEqual(currentDate, effectiveEnd)) && count < 500) {
          const occStart = format(currentDate, "yyyy-MM-dd");
          const occEnd = format(addDays(currentDate, durationDays), "yyyy-MM-dd");

          if (
            !exceptionSet.has(occStart) &&
            (isAfter(parseISO(occEnd), rangeStartDate) || isEqual(parseISO(occEnd), rangeStartDate)) &&
            (isBefore(currentDate, rangeEndDate) || isEqual(currentDate, rangeEndDate))
          ) {
            occurrences.push({
              ...event,
              startDate: occStart,
              endDate: occEnd,
              isRecurring: true,
              originalEventId: event.id,
              occurrenceDate: occStart,
            });
          }

          currentDate = advanceFn(currentDate);
          count++;
        }
      }
    }
  }

  return occurrences.sort((a, b) => {
    const cmp = a.startDate.localeCompare(b.startDate);
    if (cmp !== 0) return cmp;
    return a.startTime.localeCompare(b.startTime);
  });
}

function getAdvanceFn(recurrence: EventRecurrence) {
  switch (recurrence) {
    case "daily": return (d: Date) => addDays(d, 1);
    case "weekly": return (d: Date) => addWeeks(d, 1);
    case "biweekly": return (d: Date) => addWeeks(d, 2);
    case "monthly": return (d: Date) => addMonths(d, 1);
    case "yearly": return (d: Date) => addYears(d, 1);
  }
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function calculateEventPosition(
  startTime: string,
  endTime: string,
  gridStartHour: number = 6,
  gridEndHour: number = 23
): { top: number; height: number } {
  const gridMinutes = (gridEndHour - gridStartHour) * 60;
  const startMinutes = timeToMinutes(startTime) - gridStartHour * 60;
  const endMinutes = timeToMinutes(endTime) - gridStartHour * 60;

  const top = Math.max(0, (startMinutes / gridMinutes) * 100);
  const rawHeight = Math.max(2, ((endMinutes - startMinutes) / gridMinutes) * 100);
  const height = Math.min(rawHeight, 100 - top);

  return { top, height };
}
