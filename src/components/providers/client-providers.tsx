"use client";

import { type ReactNode, useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { SWRConfig } from "swr";
import { ThemeProvider } from "@/contexts/theme-context";
import { PomodoroProvider } from "@/contexts/pomodoro-context";
import { WorkTimerProvider } from "@/contexts/work-timer-context";
import { TabProvider } from "@/contexts/tab-context";
import { PresenceProvider } from "@/contexts/presence-context";
import { TutorialProvider } from "@/contexts/tutorial-context";
import { ErrorReporter } from "@/components/error-reporter";

// Widgets do app (overlays/fabs client-only): next/dynamic com ssr:false faz o
// código deles só ser BAIXADO quando renderizam — páginas isoladas (LPs) nunca
// pagam esses chunks. Pro app, montam alguns ms após a hidratação (são
// overlays — imperceptível).
const FloatingPomodoroWidget = dynamic(
  () => import("@/components/tools/floating-pomodoro-widget").then((m) => m.FloatingPomodoroWidget),
  { ssr: false },
);
const VoiceFab = dynamic(
  () => import("@/components/voice/voice-fab").then((m) => m.VoiceFab),
  { ssr: false },
);
const GamificationModals = dynamic(
  () => import("@/components/gamification/gamification-modals").then((m) => m.GamificationModals),
  { ssr: false },
);
const TutorialOverlay = dynamic(
  () => import("@/components/tutorial/tutorial-overlay").then((m) => m.TutorialOverlay),
  { ssr: false },
);
const ReactivateNotificationsModal = dynamic(
  () => import("@/components/notifications/reactivate-modal").then((m) => m.ReactivateNotificationsModal),
  { ssr: false },
);
const SpecialAwardWatcher = dynamic(
  () => import("@/components/gamification/special-award-watcher").then((m) => m.SpecialAwardWatcher),
  { ssr: false },
);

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
  // Páginas isoladas: LPs e fluxos públicos que não montam os widgets do app.
  // Inclui as LPs internacionais (/es, /en) e variantes — antes elas montavam
  // os overlays do app pra visitante anônimo à toa.
  const isIsolatedPage =
    pathname === "/" ||
    pathname === "/welcome" ||
    pathname.startsWith("/welcome-") ||
    pathname.startsWith("/quiz") ||
    pathname.startsWith("/homepage") ||
    pathname === "/institucional" ||
    pathname === "/bem-vindo" ||
    pathname === "/es" || pathname === "/en" ||
    pathname === "/2" || pathname === "/es2" || pathname === "/en2" ||
    pathname === "/es3" || pathname === "/en3" ||
    pathname.startsWith("/familia");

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
            <WorkTimerProvider userId={userId}>
              <TutorialProvider>
                {children}
                {!isIsolatedPage && (
                  <>
                    <FloatingPomodoroWidget />
                    <VoiceFab />
                    <GamificationModals />
                    <TutorialOverlay />
                    <ReactivateNotificationsModal />
                    <SpecialAwardWatcher />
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
