"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Check, Clock, Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import { expandEventsInRange } from "@/lib/events";
import type { Task } from "@/types";
import type { EventOccurrence } from "@/types";

interface DayTimelineProps {
  tasks: Task[];
  date: string; // YYYY-MM-DD
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddTask: (time?: string) => void;
  disabled?: boolean;
}

const GRID_START_HOUR = 6;
const GRID_END_HOUR = 23;
const HOURS = Array.from({ length: GRID_END_HOUR - GRID_START_HOUR }, (_, i) => GRID_START_HOUR + i);

export function DayTimeline({ tasks, date, onToggleTask, onDeleteTask, onAddTask, disabled }: DayTimelineProps) {
  const t = useTranslations("tasks");
  const scrollRef = useRef<HTMLDivElement>(null);
  const [events, setEvents] = useState<EventOccurrence[]>([]);

  // Fetch events for this day
  useEffect(() => {
    if (!date) return;
    fetch(`/api/events?startDate=${date}&endDate=${date}`)
      .then((res) => res.ok ? res.json() : [])
      .then((data) => setEvents(expandEventsInRange(data, date, date)))
      .catch(() => setEvents([]));
  }, [date]);

  // Auto-scroll to current hour
  useEffect(() => {
    if (scrollRef.current) {
      const now = new Date();
      const scrollTo = Math.max(0, (now.getHours() - GRID_START_HOUR - 1)) * 56;
      scrollRef.current.scrollTop = scrollTo;
    }
  }, []);

  const unscheduledTasks = tasks.filter((t) => !t.time);
  const scheduledTasks = tasks.filter((t) => !!t.time);

  const getItemsAtHour = (hour: number) => {
    const hourStr = String(hour).padStart(2, "0");
    const tasksAtHour = scheduledTasks.filter((t) => t.time?.startsWith(hourStr));
    const eventsAtHour = events.filter((e) => e.startTime.startsWith(hourStr));
    return { tasksAtHour, eventsAtHour };
  };

  const nowHour = new Date().getHours();
  const nowMinutes = new Date().getMinutes();

  return (
    <div className="space-y-3">
      {/* Unscheduled tasks */}
      {unscheduledTasks.length > 0 && (
        <div className="p-3 rounded-xl bg-surface-elevated/50 border border-zinc-800/30">
          <p className="text-[10px] text-zinc-500 uppercase font-medium mb-2">{t("timeline.noTime")}</p>
          <div className="space-y-1.5">
            {unscheduledTasks.map((task) => (
              <TimelineTaskItem
                key={task.id}
                task={task}
                onToggle={onToggleTask}
                disabled={disabled}
              />
            ))}
          </div>
        </div>
      )}

      {/* Timeline */}
      <div ref={scrollRef} className="overflow-y-auto max-h-[calc(100vh-400px)] rounded-xl">
        {HOURS.map((hour) => {
          const { tasksAtHour, eventsAtHour } = getItemsAtHour(hour);
          const isCurrentHour = hour === nowHour;
          const hasItems = tasksAtHour.length > 0 || eventsAtHour.length > 0;

          return (
            <div
              key={hour}
              className={cn(
                "flex items-start min-h-[56px] border-t border-zinc-800/20 relative",
                isCurrentHour && "bg-primary-950/10"
              )}
            >
              {/* Time label */}
              <span
                className={cn(
                  "text-[11px] w-12 pl-2 pt-2 flex-shrink-0 tabular-nums",
                  isCurrentHour ? "text-primary-400 font-medium" : "text-zinc-600"
                )}
              >
                {String(hour).padStart(2, "0")}:00
              </span>

              {/* Content */}
              <div
                className="flex-1 py-1.5 pr-2 min-h-[56px] cursor-pointer"
                onClick={() => {
                  if (!hasItems) onAddTask(`${String(hour).padStart(2, "0")}:00`);
                }}
              >
                {eventsAtHour.map((event) => (
                  <TimelineEventItem key={`${event.originalEventId}-${event.occurrenceDate}`} event={event} />
                ))}
                {tasksAtHour.map((task) => (
                  <TimelineTaskItem
                    key={task.id}
                    task={task}
                    onToggle={onToggleTask}
                    disabled={disabled}
                  />
                ))}
              </div>

              {/* Now indicator */}
              {isCurrentHour && (
                <div
                  className="absolute left-0 right-0 pointer-events-none z-10"
                  style={{ top: `${(nowMinutes / 60) * 100}%` }}
                >
                  <div className="flex items-center">
                    <div className="w-2 h-2 rounded-full bg-red-500 ml-1" />
                    <div className="flex-1 h-[1.5px] bg-red-500/60" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimelineTaskItem({
  task,
  onToggle,
  disabled,
}: {
  task: Task;
  onToggle: (id: string) => void;
  disabled?: boolean;
}) {
  const priorityColors: Record<string, string> = {
    low: "bg-green-500",
    medium: "bg-yellow-500",
    high: "bg-red-500",
  };

  return (
    <div
      className={cn(
        "flex items-center gap-2.5 py-1.5 px-2 rounded-lg group transition-colors",
        task.completed ? "opacity-50" : "hover:bg-zinc-800/30"
      )}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggle(task.id);
        }}
        disabled={disabled}
        className={cn(
          "w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors",
          task.completed
            ? "bg-primary-600 border-primary-600"
            : "border-zinc-300 dark:border-zinc-600 hover:border-primary-500"
        )}
      >
        {task.completed && <Check className="w-3 h-3 text-white" />}
      </button>
      <div className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", priorityColors[task.priority] || "bg-zinc-500")} />
      <span
        className={cn(
          "text-sm flex-1 truncate",
          task.completed ? "line-through text-zinc-500" : "text-zinc-700 dark:text-zinc-200"
        )}
      >
        {task.title}
      </span>
      {task.time && (
        <span className="flex items-center gap-1 text-[10px] text-blue-400 flex-shrink-0">
          <Clock className="w-3 h-3" />
          {task.time}
        </span>
      )}
    </div>
  );
}

function TimelineEventItem({ event }: { event: EventOccurrence }) {
  return (
    <div
      className="flex items-center gap-2 py-1.5 px-2 rounded-lg mb-1"
      style={{
        borderLeft: `3px solid ${event.color}`,
        backgroundColor: `${event.color}15`,
      }}
    >
      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200 truncate flex-1">{event.title}</span>
      <span className="text-[10px] text-zinc-500 flex-shrink-0 flex items-center gap-1">
        {event.startTime}–{event.endTime}
        {event.isRecurring && <Repeat className="w-2.5 h-2.5" />}
      </span>
    </div>
  );
}
