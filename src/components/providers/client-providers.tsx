"use client";

import { type ReactNode } from "react";
import { PomodoroProvider } from "@/contexts/pomodoro-context";
import { WorkTimerProvider } from "@/contexts/work-timer-context";
import { TabProvider } from "@/contexts/tab-context";
import { FloatingPomodoroWidget } from "@/components/tools/floating-pomodoro-widget";

export function ClientProviders({ children }: { children: ReactNode }) {
  return (
    <TabProvider>
      <PomodoroProvider>
        <WorkTimerProvider>
          {children}
          <FloatingPomodoroWidget />
        </WorkTimerProvider>
      </PomodoroProvider>
    </TabProvider>
  );
}
