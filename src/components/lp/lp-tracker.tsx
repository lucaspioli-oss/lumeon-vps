"use client";

import { useEffect, useRef, useCallback } from "react";
import { fbq } from "@/components/analytics/facebook-pixel";

const SCROLL_THRESHOLDS = [25, 50, 75, 90, 100];
const BATCH_INTERVAL_MS = 10_000;
const REPLAY_SAMPLE_RATE = 0.1; // 10% das sessões
const MOUSEMOVE_THROTTLE_MS = 100;

export interface LpTrackerProps {
  page: string;
  variant?: string;
  experimentId?: string;
}

type TrafficType = "paid" | "organic" | "direct";

function classifyTrafficType(
  source?: string,
  medium?: string,
  referrer?: string
): TrafficType {
  const src = (source || "").toLowerCase();
  const med = (medium || "").toLowerCase();
  const ref = (referrer || "").toLowerCase();

  // Paid: UTM medium ou source indicam tráfego pago
  if (/cpc|ppc|paid|social|display|cpm|retargeting/.test(med)) return "paid";
  if (/google|facebook|instagram|tiktok|youtube|fb|meta|taboola|outbrain/.test(src)) return "paid";

  // Organic: referrer de buscador sem UTM pago
  if (!source && !medium && ref && /google\.|bing\.|yahoo\.|duckduckgo\.|ecosia\./.test(ref)) return "organic";

  // Direct: sem UTM e sem referrer de buscador
  return "direct";
}

interface EventPayload {
  event: string;
  page: string;
  variant?: string;
  experimentId?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
  referrer?: string;
  landingPage?: string;
  device?: string;
  trafficType?: TrafficType;
  value?: Record<string, unknown>;
  fbp?: string;
  fbc?: string;
}

interface ReplayPoint {
  t: number;
  type: "move" | "click" | "scroll";
  x: number;
  y: number;
}

function getSessionId(): string {
  // Lê de sessionStorage OU localStorage (para sobreviver ao redirect do hosted checkout)
  let id = sessionStorage.getItem("lp_sid") || localStorage.getItem("lp_session_id");
  if (!id) {
    id = Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
  // Salva em ambos para garantir persistência
  sessionStorage.setItem("lp_sid", id);
  localStorage.setItem("lp_session_id", id);
  return id;
}

function getDevice(): string {
  const w = window.innerWidth;
  if (w < 768) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

function parseUTMs(): { source?: string; medium?: string; campaign?: string; content?: string; term?: string } {
  const params = new URLSearchParams(window.location.search);
  return {
    source: params.get("utm_source") ?? undefined,
    medium: params.get("utm_medium") ?? undefined,
    campaign: params.get("utm_campaign") ?? undefined,
    content: params.get("utm_content") ?? undefined,
    term: params.get("utm_term") ?? undefined,
  };
}

function scrollPct(): number {
  const el = document.documentElement;
  const scrollable = el.scrollHeight - el.clientHeight;
  if (!scrollable) return 0;
  return Math.round((window.scrollY / scrollable) * 100);
}

function clickRelPos(e: MouseEvent): { x: number; y: number } {
  const totalH = document.body.scrollHeight;
  const x = Math.round((e.clientX / window.innerWidth) * 100);
  const y = Math.round(((e.clientY + window.scrollY) / totalH) * 100);
  return { x, y };
}

export function LpTracker({ page, variant, experimentId }: LpTrackerProps) {
  const sessionId = useRef("");
  const queue = useRef<EventPayload[]>([]);
  const utms = useRef<ReturnType<typeof parseUTMs>>({});
  const reachedThresholds = useRef(new Set<number>());
  const sectionEnterTimes = useRef(new Map<string, number>());
  const isReplaySession = useRef(false);
  const replayBuffer = useRef<ReplayPoint[]>([]);
  const pageStartTs = useRef(Date.now());
  const checkoutOpen = useRef(false);
  const flushed = useRef(false);

  const basePayload = useCallback(
    (): Omit<EventPayload, "event"> => {
      const ref = document.referrer || undefined;
      const fbp = document.cookie.match(/_fbp=([^;]*)/)?.[1] || undefined;
      const fbc = document.cookie.match(/_fbc=([^;]*)/)?.[1] || undefined;
      return {
        page,
        variant,
        experimentId,
        ...utms.current,
        referrer: ref,
        landingPage: window.location.pathname,
        device: getDevice(),
        fbp,
        fbc,
        trafficType: classifyTrafficType(utms.current.source, utms.current.medium, ref),
      };
    },
    [page, variant, experimentId]
  );

  const enqueue = useCallback(
    (event: string, value?: Record<string, unknown>) => {
      queue.current.push({ event, ...basePayload(), ...(value ? { value } : {}) });
    },
    [basePayload]
  );

  const flush = useCallback(async (final = false) => {
    if (flushed.current && final) return;
    if (queue.current.length === 0) return;
    const events = [...queue.current];
    queue.current = [];
    if (final) flushed.current = true;
    try {
      await fetch("/api/analytics/lp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sessionId.current, events }),
        keepalive: true,
      });
    } catch {
      // silent
    }
  }, []);

  const flushReplay = useCallback(async () => {
    if (!isReplaySession.current || replayBuffer.current.length === 0) return;
    const events = [...replayBuffer.current];
    replayBuffer.current = [];
    try {
      await fetch("/api/analytics/lp-replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionId.current,
          page,
          events,
          duration: Math.round((Date.now() - pageStartTs.current) / 1000),
        }),
        keepalive: true,
      });
    } catch {
      // silent
    }
  }, [page]);

  useEffect(() => {
    sessionId.current = getSessionId();
    utms.current = parseUTMs();
    isReplaySession.current = Math.random() < REPLAY_SAMPLE_RATE;

    // ── page_view — flush imediato para garantir registro mesmo se sair rápido
    const viewEventId = `vc_${sessionId.current}_${Date.now()}`;
    enqueue("page_view", { viewContentEventId: viewEventId });
    flush();

    // ── Batch flush interval ────────────────────────────────────────
    const batchTimer = setInterval(() => flush(), BATCH_INTERVAL_MS);

    // ── Web Vitals (RUM) — velocidade real percebida pelo visitante ──
    // TTFB/FCP/LCP por sessão; o país é anotado server-side na ingestão.
    // Envia UMA vez, quando o LCP estabiliza (página oculta ou após 10s).
    let vitalsSent = false;
    let lcpMs = 0;
    let lcpObserver: PerformanceObserver | null = null;
    try {
      lcpObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) lcpMs = last.startTime;
      });
      lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
    } catch { /* browser sem suporte (Safari antigo) — segue só com TTFB/FCP */ }

    const sendVitals = () => {
      if (vitalsSent) return;
      vitalsSent = true;
      try { lcpObserver?.disconnect(); } catch { /* noop */ }
      try {
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        const fcpEntry = performance.getEntriesByType("paint").find((p) => p.name === "first-contentful-paint");
        const conn = (navigator as unknown as { connection?: { effectiveType?: string } }).connection?.effectiveType;
        const vitals: Record<string, unknown> = {};
        if (nav) {
          vitals.ttfb = Math.round(nav.responseStart);
          if (nav.domContentLoadedEventEnd > 0) vitals.dom = Math.round(nav.domContentLoadedEventEnd);
          if (nav.loadEventEnd > 0) vitals.load = Math.round(nav.loadEventEnd);
        }
        if (fcpEntry) vitals.fcp = Math.round(fcpEntry.startTime);
        if (lcpMs > 0) vitals.lcp = Math.round(lcpMs);
        if (conn) vitals.conn = conn;
        if (vitals.ttfb != null || vitals.lcp != null) {
          enqueue("web_vitals", vitals);
          flush();
        }
      } catch { /* silent */ }
    };
    const vitalsTimer = setTimeout(sendVitals, 10_000);
    const onVitalsHide = () => {
      if (document.visibilityState === "hidden") sendVitals();
    };
    document.addEventListener("visibilitychange", onVitalsHide);

    // ── Scroll depth + replay scroll ────────────────────────────────
    const onScroll = () => {
      const pct = scrollPct();
      for (const threshold of SCROLL_THRESHOLDS) {
        if (pct >= threshold && !reachedThresholds.current.has(threshold)) {
          reachedThresholds.current.add(threshold);
          enqueue("scroll_depth", { depth: threshold });
          // Envia para o Facebook Pixel nos marcos de engajamento
          if (threshold === 50 || threshold === 75 || threshold === 100) {
            fbq("trackCustom", "LPEngaged", { depth: threshold });
          }
        }
      }
      if (isReplaySession.current) {
        const totalH = document.body.scrollHeight;
        const y = Math.round(((window.scrollY + window.innerHeight / 2) / totalH) * 100);
        replayBuffer.current.push({ t: Date.now() - pageStartTs.current, type: "scroll", x: 50, y });
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // ── Click heatmap + replay ──────────────────────────────────────
    const onClick = (e: MouseEvent) => {
      const pos = clickRelPos(e);
      enqueue("click", pos);
      if (isReplaySession.current) {
        replayBuffer.current.push({ t: Date.now() - pageStartTs.current, type: "click", ...pos });
      }
    };
    window.addEventListener("click", onClick, { passive: true });

    // ── Mousemove replay (sampled sessions only, throttled) ──────────
    let lastMove = 0;
    const onMouseMove = (e: MouseEvent) => {
      if (!isReplaySession.current) return;
      const now = Date.now();
      if (now - lastMove < MOUSEMOVE_THROTTLE_MS) return;
      lastMove = now;
      const totalH = document.body.scrollHeight;
      const x = Math.round((e.clientX / window.innerWidth) * 100);
      const y = Math.round(((e.clientY + window.scrollY) / totalH) * 100);
      replayBuffer.current.push({ t: now - pageStartTs.current, type: "move", x, y });
    };
    window.addEventListener("mousemove", onMouseMove, { passive: true });

    // ── Section IntersectionObserver ────────────────────────────────
    const sections = document.querySelectorAll<HTMLElement>("section[id]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const sectionId = entry.target.id;
          if (entry.isIntersecting) {
            sectionEnterTimes.current.set(sectionId, Date.now());
            enqueue("section_view", { section: sectionId });
            // Seção de preços → sinal de alta intenção para o Facebook
            if (sectionId === "pricing" || sectionId === "planos" || sectionId === "preco") {
              fbq("trackCustom", "LPViewPricing");
            }
          } else {
            const enterAt = sectionEnterTimes.current.get(sectionId);
            if (enterAt) {
              const seconds = Math.round((Date.now() - enterAt) / 1000);
              if (seconds >= 2) enqueue("section_time", { section: sectionId, seconds });
              sectionEnterTimes.current.delete(sectionId);
            }
          }
        }
      },
      { threshold: 0.05 }
    );
    sections.forEach((s) => observer.observe(s));

    // ── Checkout abandon ────────────────────────────────────────────
    const onBeforeUnload = () => {
      if (checkoutOpen.current) enqueue("checkout_abandon");
      flush(true);
      flushReplay();
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      clearInterval(batchTimer);
      clearTimeout(vitalsTimer);
      document.removeEventListener("visibilitychange", onVitalsHide);
      try { lcpObserver?.disconnect(); } catch { /* noop */ }
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("click", onClick);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("beforeunload", onBeforeUnload);
      observer.disconnect();
      flush();
    };
  }, [enqueue, flush, flushReplay]);

  // ── Expose API global para a landing page chamar ─────────────────
  useEffect(() => {
    (window as any).__lpTracker = {
      track: enqueue,
      flush,
      setCheckoutOpen: (open: boolean) => {
        checkoutOpen.current = open;
      },
      getSessionId: () => sessionId.current,
      getUTMs: () => utms.current,
    };
    return () => {
      delete (window as any).__lpTracker;
    };
  }, [enqueue, flush]);

  return null;
}

// ── Helpers para a LP chamar o tracker ─────────────────────────────
export function lpTrack(event: string, value?: Record<string, unknown>) {
  if (typeof window !== "undefined" && (window as any).__lpTracker) {
    (window as any).__lpTracker.track(event, value);
  }
}

export function lpSetCheckoutOpen(open: boolean) {
  if (typeof window !== "undefined" && (window as any).__lpTracker) {
    (window as any).__lpTracker.setCheckoutOpen(open);
  }
}
