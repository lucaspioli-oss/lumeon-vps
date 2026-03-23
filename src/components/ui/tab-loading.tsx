"use client";

import { DotSpinner } from "@/components/ui/dot-spinner";

export function TabLoading() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <DotSpinner size="lg" />
    </div>
  );
}
