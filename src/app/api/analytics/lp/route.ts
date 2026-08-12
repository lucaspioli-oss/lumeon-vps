import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const ALLOWED_EVENTS = new Set([
  "page_view", "scroll_depth", "section_view", "section_time",
  "cta_click", "plan_select", "checkout_open", "checkout_complete",
  "checkout_abandon", "checkout_start", "checkout_submit", "checkout_error",
  "video_play", "click", "lead_captured", "time_to_purchase",
  "web_vitals",
]);

const MAX_EVENTS_PER_BATCH = 100;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, events } = body;

    if (!sessionId || !Array.isArray(events) || events.length === 0) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const slice = events.slice(0, MAX_EVENTS_PER_BATCH);

    // CAPI: ViewContent server-side para o primeiro page_view da sessão (dedup via eventId)
    const hasPageView = slice.some((e: any) => e.event === "page_view");
    if (hasPageView) {
      const pv = slice.find((e: any) => e.event === "page_view");
      const vcEventId = pv?.value?.viewContentEventId || `vc_${sessionId}_${Date.now()}`;
      const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || null;
      const clientUa = request.headers.get("user-agent") || null;
      import("@/lib/fb-capi").then(({ sendFbCapiViewContent }) => {
        sendFbCapiViewContent({
          fbp: pv?.fbp || null,
          fbc: pv?.fbc || null,
          clientIp,
          clientUa,
          page: pv?.page || "lp",
          eventId: String(vcEventId),
          sourceUrl: pv?.landingPage ? `https://lumeonapp.com${pv.landingPage}` : undefined,
        }).catch(() => {});
      });
    }

    // RUM: anota o país do visitante nos eventos web_vitals (o client não sabe
    // o próprio país; aqui o IP resolve com cache). Falha → segue sem país.
    let vitalsCountry: string | null = null;
    if (slice.some((e: any) => e.event === "web_vitals")) {
      try {
        const { detectCountry } = await import("@/lib/geo");
        vitalsCountry = await detectCountry(request.headers);
      } catch { /* segue sem país */ }
    }

    await prisma.lpEvent.createMany({
      data: slice
        .filter((e: any) => e.event && ALLOWED_EVENTS.has(e.event))
        .map((e: any) => ({
          sessionId: String(sessionId).slice(0, 64),
          event: String(e.event),
          page: String(e.page || "lp12").slice(0, 32),
          variant: e.variant ? String(e.variant).slice(0, 8) : null,
          experimentId: e.experimentId ? String(e.experimentId).slice(0, 64) : null,
          source: e.source ? String(e.source).slice(0, 64) : null,
          medium: e.medium ? String(e.medium).slice(0, 64) : null,
          campaign: e.campaign ? String(e.campaign).slice(0, 128) : null,
          content: e.content ? String(e.content).slice(0, 128) : null,
          term: e.term ? String(e.term).slice(0, 128) : null,
          referrer: e.referrer ? String(e.referrer).slice(0, 256) : null,
          landingPage: e.landingPage ? String(e.landingPage).slice(0, 128) : null,
          device: e.device ? String(e.device).slice(0, 16) : null,
          trafficType: e.trafficType ? String(e.trafficType).slice(0, 16) : null,
          value:
            e.event === "web_vitals" && vitalsCountry
              ? JSON.stringify({ ...(e.value || {}), country: vitalsCountry }).slice(0, 1024)
              : e.value ? JSON.stringify(e.value).slice(0, 1024) : null,
        })),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[lp-analytics] Error:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
