"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { PlanScheduleDay } from "@/types/training";

export function WeeklyScheduleBar() {
  const t = useTranslations("training");
  const [schedule, setSchedule] = useState<PlanScheduleDay[] | null>(null);
  const [todayLabel, setTodayLabel] = useState<string | null>(null);

  useEffect(() => {
    async function fetchSchedule() {
      try {
        const res = await fetch("/api/training/plan/schedule");
        if (res.ok) {
          const data = await res.json();
          setSchedule(data.schedule);
          setTodayLabel(data.todayLabel);
        }
      } catch {
        // ignore
      }
    }
    fetchSchedule();
  }, []);

  if (!schedule || schedule.length === 0) return null;

  // Map schedule days to an ordered array starting from Monday (index 1 in DAY_ABBREVS).
  // NOTE: dayOrder/todayNames are PT keys used to MATCH against API data — do not translate.
  const dayOrder = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
  // Translation keys aligned with dayOrder (Monday-first) for the user-visible abbreviation.
  const dayKeyOrder = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ];
  const dayAbbrevOrder = dayKeyOrder.map((k) =>
    t(`schedule.${k}`).charAt(0).toUpperCase()
  );

  // Get today's day name (PT key used to MATCH against dayOrder — do not translate)
  const todayNames = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const todayName = todayNames[new Date().getDay()];

  return (
    <div className="flex gap-1.5 justify-between">
      {dayOrder.map((dayName, idx) => {
        const entry = schedule.find((s) => s.day === dayName);
        const label = entry?.templateLabel ?? null;
        const isToday = dayName === todayName;
        const hasWorkout = !!label;

        return (
          <div
            key={dayName}
            className={cn(
              "flex flex-col items-center gap-1 flex-1 py-2 rounded-lg transition-colors",
              isToday
                ? "bg-primary-500/15 border border-primary-500/30"
                : "bg-zinc-800/50 border border-transparent"
            )}
          >
            <span
              className={cn(
                "text-[10px] font-bold uppercase",
                isToday ? "text-primary-400" : "text-zinc-500"
              )}
            >
              {dayAbbrevOrder[idx]}
            </span>
            <span
              className={cn(
                "text-xs font-bold",
                isToday && hasWorkout
                  ? "text-primary-300"
                  : hasWorkout
                    ? "text-zinc-200"
                    : "text-zinc-600"
              )}
            >
              {label || "—"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
