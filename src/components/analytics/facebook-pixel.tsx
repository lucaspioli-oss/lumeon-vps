"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, Suspense } from "react";
import { useSession, SessionProvider } from "next-auth/react";
import { captureUtms } from "@/lib/utm";

declare global {
  interface Window {
    fbq: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue: unknown[][];
      loaded: boolean;
      version: string;
      push: (...args: unknown[]) => void;
    };
    _fbq: unknown;
  }
}

export const FB_PIXEL_ID = "1898513530799746";

export const PLAN_PRICES: Record<string, number> = {
  monthly: 29.9,
  quarterly: 74.9,
  annual: 238.8,
};

/** Dispara evento do Facebook Pixel */
export function fbq(
  type: "track" | "trackCustom",
  event: string,
  params?: Record<string, unknown>,
  options?: { eventID?: string }
) {
  if (typeof window === "undefined") return;
  if (typeof window.fbq !== "function") return;
  if (options?.eventID) {
    window.fbq(type, event, params ?? {}, options);
  } else if (params) {
    window.fbq(type, event, params);
  } else {
    window.fbq(type, event);
  }
}

// Hash SHA256 client-side para Advanced Matching
async function sha256(value: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(value.toLowerCase().trim());
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// Componente interno que rastreia mudanças de rota
function PageViewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    fbq("track", "PageView");
  }, [pathname, searchParams]);

  // Ouve eventos de gamificação para sinais de qualidade ao Meta
  useEffect(() => {
    const onLevelUp = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      fbq("trackCustom", "LevelUp", { level: detail?.level, title: detail?.title });
    };
    window.addEventListener("level-up", onLevelUp);
    return () => window.removeEventListener("level-up", onLevelUp);
  }, []);

  return null;
}

/** Wrapper com SessionProvider para uso no layout raiz */
export function FacebookPixelWrapper() {
  return (
    <SessionProvider>
      <FacebookPixel />
    </SessionProvider>
  );
}

/** Componente interno que usa useSession */
export function FacebookPixel() {
  const sessionResult = useSession?.(); const session = sessionResult?.data ?? null;

  useEffect(() => {
    // Captura UTMs + fbclid -> _fbc da URL
    captureUtms();

    if (typeof window.fbq === "function") {
      // Pixel ja inicializado - se tiver sessao, envia Advanced Matching via init
      if (session?.user?.email) {
        sha256(session.user.email).then(hashedEmail => {
          window.fbq("init", FB_PIXEL_ID, { em: hashedEmail, external_id: hashedEmail });
        });
      }
      return;
    }

    const script = document.createElement("script");
    script.innerHTML = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${FB_PIXEL_ID}');fbq('track','PageView');`;
    document.head.appendChild(script);

    // Advanced Matching: se usuario logado, re-init com dados hashados + external_id
    if (session?.user?.email) {
      sha256(session.user.email).then(hashedEmail => {
        if (typeof window.fbq === "function") {
          window.fbq("init", FB_PIXEL_ID, { em: hashedEmail, external_id: hashedEmail });
        }
      });
    }
  }, [session?.user?.email]);

  return (
    <Suspense fallback={null}>
      <PageViewTracker />
    </Suspense>
  );
}
