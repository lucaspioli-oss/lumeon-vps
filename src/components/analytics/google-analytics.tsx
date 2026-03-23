"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, Suspense } from "react";

const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

declare global {
  interface Window {
    dataLayer: unknown[];
  }
}

/** Dispara evento GA4 */
export function gtagEvent(eventName: string, params?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const gtag = (window as unknown as Record<string, unknown>).gtag;
  if (typeof gtag !== "function") return;
  (gtag as (...args: unknown[]) => void)("event", eventName, params);
}

function PageViewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!GA_ID) return;
    const gtag = (window as unknown as Record<string, unknown>).gtag;
    if (typeof gtag !== "function") return;
    (gtag as (...args: unknown[]) => void)("event", "page_view", {
      page_path: pathname + (searchParams.toString() ? "?" + searchParams.toString() : ""),
    });
  }, [pathname, searchParams]);

  return null;
}

export function GoogleAnalytics() {
  useEffect(() => {
    if (!GA_ID) return;
    if ((window as unknown as Record<string, unknown>).gtag) return;

    // Inicializa dataLayer + gtag
    window.dataLayer = window.dataLayer || [];
    const initScript = document.createElement("script");
    initScript.innerHTML = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}',{send_page_view:false});`;
    document.head.appendChild(initScript);

    // Carrega o script principal do GA4
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.appendChild(script);
  }, []);

  if (!GA_ID) return null;

  return (
    <Suspense fallback={null}>
      <PageViewTracker />
    </Suspense>
  );
}
