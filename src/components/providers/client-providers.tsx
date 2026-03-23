"use client";

import { type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SWRConfig } from "swr";
import { ThemeProvider } from "@/contexts/theme-context";
import { PomodoroProvider } from "@/contexts/pomodoro-context";
import { WorkTimerProvider } from "@/contexts/work-timer-context";
import { TabProvider } from "@/contexts/tab-context";
import { FloatingPomodoroWidget } from "@/components/tools/floating-pomodoro-widget";
import { VoiceFab } from "@/components/voice/voice-fab";
import { GamificationModals } from "@/components/gamification/gamification-modals";
import { TutorialProvider } from "@/contexts/tutorial-context";
import { TutorialOverlay } from "@/components/tutorial/tutorial-overlay";
import { ErrorReporter } from "@/components/error-reporter";

const swrFetcher = (url: string) => fetch(url).then((r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
});

export function ClientProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isIsolatedPage = pathname === "/" || pathname === "/welcome" || pathname.startsWith("/welcome-") || pathname.startsWith("/quiz") || pathname.startsWith("/homepage") || pathname === "/bem-vindo";

  return (
    <SWRConfig value={{
      fetcher: swrFetcher,
      revalidateOnFocus: false,
      dedupingInterval: 30000,
      keepPreviousData: true,
    }}>
      <ErrorReporter />
      <ThemeProvider>
        <TabProvider>
          <PomodoroProvider>
            <WorkTimerProvider>
              <TutorialProvider>
                {children}
                {!isIsolatedPage && (
                  <>
                    <FloatingPomodoroWidget />
                    <VoiceFab />
                    <GamificationModals />
                    <TutorialOverlay />
                  </>
                )}
              </TutorialProvider>
            </WorkTimerProvider>
          </PomodoroProvider>
        </TabProvider>
      </ThemeProvider>
    </SWRConfig>
  );
}
