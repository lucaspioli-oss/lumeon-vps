"use client";

import { cn } from "@/lib/utils";

interface OnboardingStepProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function OnboardingStep({
  title,
  subtitle,
  children,
}: OnboardingStepProps) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className={cn("text-lg font-bold text-zinc-100")}>{title}</h3>
        {subtitle && (
          <p className="text-sm text-zinc-400 mt-1">{subtitle}</p>
        )}
      </div>
      {children}
    </div>
  );
}
