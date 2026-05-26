"use client";

import { useTranslations } from "next-intl";
import { HabitCard } from "./habit-card";
import { SortableList } from "@/components/ui/sortable-list";
import type { HabitWithProgress } from "@/types";

interface HabitListProps {
  habits: HabitWithProgress[];
  onToggle: (habitId: string, action: "increment" | "undo") => void;
  onReorder?: (reorderedHabits: HabitWithProgress[]) => void;
  disabled?: boolean;
  serverDate?: string;
}

export function HabitList({ habits, onToggle, onReorder, disabled, serverDate }: HabitListProps) {
  const t = useTranslations("habits");

  if (habits.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-zinc-500 dark:text-zinc-400">{t("emptyTitle")}</p>
        <p className="text-sm text-zinc-400 dark:text-zinc-500 mt-1">
          {t("emptySubtitle")}
        </p>
      </div>
    );
  }

  if (onReorder) {
    return (
      <SortableList
        items={habits}
        onReorder={onReorder}
        renderItem={(habit, dragHandleProps) => (
          <HabitCard
            key={habit.id}
            habit={habit}
            onToggle={onToggle}
            disabled={disabled}
            serverDate={serverDate}
            dragHandleProps={dragHandleProps}
          />
        )}
      />
    );
  }

  return (
    <div className="space-y-3">
      {habits.map((habit) => (
        <HabitCard key={habit.id} habit={habit} onToggle={onToggle} disabled={disabled} serverDate={serverDate} />
      ))}
    </div>
  );
}
