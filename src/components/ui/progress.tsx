"use client";

import { cn } from "@/lib/utils";

interface ProgressProps {
  value: number;
  max?: number;
  className?: string;
  barClassName?: string;
  showLabel?: boolean;
}

export function Progress({ value, max = 100, className, barClassName, showLabel }: ProgressProps) {
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100);

  return (
    <div className={cn("relative", className)}>
      <div className="h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full bg-primary-500 rounded-full transition-all duration-500 ease-out",
            percentage >= 80 && "shadow-[0_0_8px_var(--glow-primary)]",
            percentage >= 100 && "shadow-[0_0_12px_var(--glow-primary-intense)]",
            barClassName
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
      {showLabel && (
        <span className="absolute right-0 -top-5 text-xs text-zinc-500">{Math.round(percentage)}%</span>
      )}
    </div>
  );
}
