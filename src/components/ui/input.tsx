"use client";

import { forwardRef, InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, ...props }, ref) => {
    return (
      <div className="space-y-1">
        {label && (
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 break-words">
            {label}
          </label>
        )}
        <input
          ref={ref}
          className={cn(
            "w-full px-4 py-2 rounded-xl border transition-colors min-h-[40px]",
            "bg-white dark:bg-surface-elevated",
            "border-zinc-300 dark:border-slate-600",
            "text-zinc-900 dark:text-zinc-100",
            "placeholder-zinc-400 dark:placeholder-zinc-500",
            "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent",
            error && "border-red-500 focus:ring-red-500",
            className
          )}
          {...props}
        />
        {error && <p className="text-sm text-red-500 break-words">{error}</p>}
      </div>
    );
  }
);

Input.displayName = "Input";
