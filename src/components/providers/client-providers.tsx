"use client";

import { type ReactNode, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SWRConfig } from "swr";
import { ThemeProvider } from "@/contexts/theme-context";
import { PomodoroProvider } from "@/contexts/pomodoro-context";
import { WorkTimerProvider } from "@/contexts/work-timer-context";
import { TabProvider } from "@/contexts/tab-context";
import { PresenceProvider } from "@/contexts/presence-context";
import { FloatingPomodoroWidget } from "@/components/tools/floating-pomodoro-widget";
import { VoiceFab } from "@/components/voice/voice-fab";
import { GamificationModals } from "@/components/gamification/gamification-modals";
import { TutorialProvider } from "@/contexts/tutorial-context";
import { TutorialOverlay } from "@/components/tutorial/tutorial-overlay";
import { ErrorReporter } from "@/components/error-reporter";
import { ReactivateNotificationsModal } from "@/components/notifications/reactivate-modal";

const swrFetcher = (url: string) => fetch(url).then((r) => {
  if (r.status === 403) {
    r.clone().json().then(b => {
      if (b?.code === "PLAN_INACTIVE") window.location.href = "/assinatura";
    }).catch(() => {});
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
});

export function ClientProviders({ children, userId }: { children: ReactNode; userId?: string | null }) {
  const pathname = usePathname();
  const isIsolatedPage = pathname === "/" || pathname === "/welcome" || pathname.startsWith("/welcome-") || pathname.startsWith("/quiz") || pathname.startsWith("/homepage") || pathname === "/bem-vindo";

  // Global fetch interceptor: redirect to /assinatura on 403 PLAN_INACTIVE
  useEffect(() => {
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      const res = await originalFetch(...args);
      if (res.status === 403) {
        try {
          const cloned = res.clone();
          const body = await cloned.json();
          if (body?.code === "PLAN_INACTIVE") {
            window.location.href = "/assinatura";
          }
        } catch { /* not json */ }
      }
      return res;
    };
    return () => { window.fetch = originalFetch; };
  }, []);

  return (
    <SWRConfig value={{
      fetcher: swrFetcher,
      revalidateOnFocus: false,
      dedupingInterval: 30000,
      keepPreviousData: true,
    }}>
      <ErrorReporter />
      <ThemeProvider>
        <PresenceProvider userId={userId}>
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
                    <ReactivateNotificationsModal />
                  </>
                )}
              </TutorialProvider>
            </WorkTimerProvider>
          </PomodoroProvider>
        </TabProvider>
        </PresenceProvider>
      </ThemeProvider>
    </SWRConfig>
  );
}
