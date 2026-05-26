"use client";

import { useState, useMemo } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Activity, CheckCircle2, LogIn, LogOut, ListChecks, ChevronDown } from "lucide-react";
import { format } from "date-fns";
import type { HabitWithProgress, Completion, Day } from "@/types";

interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  completedAt?: Date | string | null;
}

interface ActivityFeedCardProps {
  habits: HabitWithProgress[];
  tasksToday: TaskItem[];
  completionsToday: Completion[];
  day: Day | null;
  today: string;
}

interface FeedItem {
  id: string;
  icon: React.ReactNode;
  text: string;
  time: string;
  color: string;
  sortTime: number;
}

export function ActivityFeedCard({ habits, tasksToday, completionsToday, day, today }: ActivityFeedCardProps) {
  const t = useTranslations("dashboard");
  const [expanded, setExpanded] = useState(false);

  const feedItems = useMemo<FeedItem[]>(() => {
    const items: FeedItem[] = [];

    // Check-in
    if (day?.checkInAt) {
      const checkInDate = new Date(day.checkInAt);
      items.push({
        id: "checkin",
        icon: <LogIn className="w-3.5 h-3.5" />,
        text: t("activityFeed.checkInDone"),
        time: format(checkInDate, "HH:mm"),
        color: "text-green-400",
        sortTime: checkInDate.getTime(),
      });
    }

    // Check-out
    if (day?.checkOutAt) {
      const checkOutDate = new Date(day.checkOutAt);
      items.push({
        id: "checkout",
        icon: <LogOut className="w-3.5 h-3.5" />,
        text: t("activityFeed.checkOutDone"),
        time: format(checkOutDate, "HH:mm"),
        color: "text-blue-400",
        sortTime: checkOutDate.getTime(),
      });
    }

    // Habit completions
    const habitMap = new Map(habits.map((h) => [h.id, h]));
    completionsToday.forEach((completion) => {
      const habit = habitMap.get(completion.habitId);
      if (habit) {
        const createdAt = new Date(completion.createdAt);
        items.push({
          id: `habit-${completion.id}`,
          icon: <CheckCircle2 className="w-3.5 h-3.5" />,
          text: `${habit.icon} ${habit.name}`,
          time: format(createdAt, "HH:mm"),
          color: "text-primary-400",
          sortTime: createdAt.getTime(),
        });
      }
    });

    // Task completions
    tasksToday
      .filter((t) => t.completed && t.completedAt)
      .forEach((task) => {
        const completedAt = new Date(task.completedAt!);
        items.push({
          id: `task-${task.id}`,
          icon: <ListChecks className="w-3.5 h-3.5" />,
          text: task.title,
          time: format(completedAt, "HH:mm"),
          color: "text-blue-400",
          sortTime: completedAt.getTime(),
        });
      });

    // Sort by time descending (most recent first)
    items.sort((a, b) => b.sortTime - a.sortTime);
    return items;
  }, [habits, tasksToday, completionsToday, day, t]);

  const displayItems = expanded ? feedItems : feedItems.slice(0, 6);
  const hasMore = feedItems.length > 6;

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <Activity className="w-5 h-5 text-primary-500" />
        <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{t("activityFeed.title")}</h3>
        {feedItems.length > 0 && (
          <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-auto">{feedItems.length}</span>
        )}
      </div>

      {feedItems.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400 text-center py-4">
          {t("activityFeed.empty")}
        </p>
      ) : (
        <>
          <div className="space-y-0">
            {displayItems.map((item, index) => (
              <div key={item.id} className="flex items-start gap-3 py-1.5">
                {/* Timeline line + dot */}
                <div className="flex flex-col items-center flex-shrink-0 mt-0.5">
                  <div className={`${item.color}`}>{item.icon}</div>
                  {index < displayItems.length - 1 && (
                    <div className="w-px h-full min-h-[16px] bg-zinc-200 dark:bg-zinc-700 mt-1" />
                  )}
                </div>
                {/* Content */}
                <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                  <span className="text-sm text-zinc-700 dark:text-zinc-300 truncate">{item.text}</span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-500 flex-shrink-0">{item.time}</span>
                </div>
              </div>
            ))}
          </div>

          {hasMore && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-1 text-xs text-primary-400 hover:text-primary-300 transition-colors mt-2 mx-auto"
            >
              {expanded ? t("activityFeed.showLess") : t("activityFeed.showMore", { count: feedItems.length - 6 })}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
            </button>
          )}
        </>
      )}
    </Card>
  );
}
