"use client";

import { WEEKDAY_LABELS } from "@/lib/constants";

interface WeekdaySelectorProps {
  value: number[];
  onChange: (days: number[]) => void;
  disabled?: boolean;
}

export function WeekdaySelector({ value, onChange, disabled }: WeekdaySelectorProps) {
  const toggle = (day: number) => {
    if (disabled) return;
    if (value.includes(day)) {
      if (value.length === 1) return; // ao menos 1 dia
      onChange(value.filter((d) => d !== day));
    } else {
      onChange([...value, day].sort());
    }
  };

  return (
    <div className="flex gap-1.5">
      {WEEKDAY_LABELS.map((day) => {
        const selected = value.includes(day.value);
        return (
          <button
            key={day.value}
            type="button"
            onClick={() => toggle(day.value)}
            disabled={disabled}
            className={`
              w-9 h-9 rounded-full text-xs font-semibold transition-all
              ${selected
                ? "bg-primary-600 text-white shadow-sm shadow-primary-600/30"
                : "bg-zinc-800 text-zinc-500 hover:bg-zinc-700 hover:text-zinc-300"
              }
              ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
            `}
          >
            {day.short}
          </button>
        );
      })}
    </div>
  );
}
