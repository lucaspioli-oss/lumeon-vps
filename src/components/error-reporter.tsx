"use client";

import { useEffect } from "react";

// Evita enviar o mesmo erro múltiplas vezes por sessão
const reported = new Set<string>();

function isExtensionError(message: string, stack?: string): boolean {
  const s = `${message} ${stack || ""}`;
  return s.includes("chrome-extension://") || s.includes("moz-extension://") || s.includes("safari-extension://");
}

function report(message: string, stack?: string) {
  if (isExtensionError(message, stack)) return;
  const key = `${message}::${(stack || "").slice(0, 100)}`;
  if (reported.has(key)) return;
  reported.add(key);

  try {
    navigator.sendBeacon(
      "/api/errors/client",
      JSON.stringify({
        message,
        stack,
        page: window.location.pathname,
        browser: navigator.userAgent.slice(0, 200),
      })
    );
  } catch {
    // silencioso — não crashar por causa do reporter
  }
}

export function ErrorReporter() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      report(event.message, event.error?.stack);
    };

    const onUnhandled = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const message = reason instanceof Error
        ? reason.message
        : String(reason ?? "Unhandled rejection");
      report(message, reason instanceof Error ? reason.stack : undefined);
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandled);

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandled);
    };
  }, []);

  return null;
}
