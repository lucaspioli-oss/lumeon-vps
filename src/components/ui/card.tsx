"use client";

import { cn } from "@/lib/utils";
import { HTMLAttributes } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "elevated" | "flat" | "interactive";
}

export function Card({ className, variant = "default", children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl overflow-hidden",
        {
          "bg-white dark:bg-surface-card border border-zinc-200 dark:border-slate-700/60 shadow-sm":
            variant === "default",
          "bg-white dark:bg-surface-elevated border border-zinc-200 dark:border-slate-700/60 shadow-md":
            variant === "elevated",
          "bg-zinc-50 dark:bg-surface-card/50 border-0":
            variant === "flat",
          "bg-white dark:bg-surface-card border border-zinc-200 dark:border-slate-700/60 shadow-sm cursor-pointer hover:shadow-md hover:border-primary-300 dark:hover:border-primary-700 transition-all duration-200":
            variant === "interactive",
        },
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("px-4 py-3 border-b border-zinc-100 dark:border-slate-700/60 min-h-[48px] flex items-center", className)} {...props}>
      {children}
    </div>
  );
}

export function CardContent({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("p-4 break-words", className)} {...props}>
      {children}
    </div>
  );
}
