import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
  const session = await auth();
  if (!isAdmin(session?.user?.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const days = Math.min(Number(searchParams.get("days") || 30), 90);
  const page = searchParams.get("page") || undefined;
  const source = searchParams.get("source") || undefined;
  const device = searchParams.get("device") || undefined;
  const variant = searchParams.get("variant") || undefined;
  const experimentId = searchParams.get("experimentId") || undefined;

  const since = new Date();
  since.setDate(since.getDate() - days);

  const where: any = { createdAt: { gte: since } };
  if (page) where.page = page;
  if (source) where.source = source;
  if (device) where.device = device;
  if (variant) where.variant = variant;
  if (experimentId) where.experimentId = experimentId;

  const [allEvents, leads] = await Promise.all([
    prisma.lpEvent.findMany({ where, select: { sessionId: true, event: true, page: true, source: true, medium: true, campaign: true, content: true, term: true, device: true, variant: true, experimentId: true, value: true, createdAt: true } }),
    prisma.lpLead.findMany({ where: { createdAt: { gte: since }, ...(page ? { page } : {}), ...(source ? { source } : {}) }, select: { converted: true, source: true, createdAt: true } }),
  ]);

  // ── Group by session ──────────────────────────────────────────────
  const sessionMap = new Map<string, typeof allEvents>();
  for (const e of allEvents) {
    if (!sessionMap.has(e.sessionId)) sessionMap.set(e.sessionId, []);
    sessionMap.get(e.sessionId)!.push(e);
  }
  const sessions = [...sessionMap.values()];
  const totalSessions = sessions.length;

  // ── Funnel ───────────────────────────────────────────────────────
  const sawPricing = sessions.filter(s => s.some(e => e.event === "section_view" && safeVal(e.value)?.section === "pricing")).length;
  const ctaClicked = sessions.filter(s => s.some(e => e.event === "cta_click")).length;
  const checkoutOpened = sessions.filter(s => s.some(e => e.event === "checkout_open")).length;
  const purchased = sessions.filter(s => s.some(e => e.event === "checkout_complete")).length;

  const funnel = [
    { step: "Sessões", count: totalSessions, pct: 100 },
    { step: "Chegou ao Pricing", count: sawPricing, pct: pct(sawPricing, totalSessions) },
    { step: "Clicou Assinar", count: ctaClicked, pct: pct(ctaClicked, totalSessions) },
    { step: "Checkout Aberto", count: checkoutOpened, pct: pct(checkoutOpened, totalSessions) },
    { step: "Compra Concluída", count: purchased, pct: pct(purchased, totalSessions) },
  ];

  // ── Scroll depth ─────────────────────────────────────────────────
  const depthCounts: Record<number, number> = { 25: 0, 50: 0, 75: 0, 90: 0, 100: 0 };
  for (const s of sessions) {
    const depths = s.filter(e => e.event === "scroll_depth").map(e => safeVal(e.value)?.depth as number).filter(Boolean);
    for (const threshold of [25, 50, 75, 90, 100]) {
      if (depths.some(d => d >= threshold)) depthCounts[threshold]++;
    }
  }
  const scrollDepth = [25, 50, 75, 90, 100].map(d => ({ depth: d, count: depthCounts[d], pct: pct(depthCounts[d], totalSessions) }));

  // ── Sections ─────────────────────────────────────────────────────
  const sectionViewMap = new Map<string, Set<string>>();
  const sectionTimeMap = new Map<string, number[]>();
  for (const e of allEvents) {
    if (e.event === "section_view") {
      const sec = safeVal(e.value)?.section as string;
      if (sec) {
        if (!sectionViewMap.has(sec)) sectionViewMap.set(sec, new Set());
        sectionViewMap.get(sec)!.add(e.sessionId);
      }
    }
    if (e.event === "section_time") {
      const v = safeVal(e.value);
      const sec = v?.section as string;
      const secs = v?.seconds as number;
      if (sec && secs > 0) {
        if (!sectionTimeMap.has(sec)) sectionTimeMap.set(sec, []);
        sectionTimeMap.get(sec)!.push(secs);
      }
    }
  }
  const SECTION_ORDER = ["hero", "pain", "consolidation", "features", "mobile", "compare", "rewards", "compound", "proof", "pricing", "faq", "manifesto", "cta-final"];
  const sections = SECTION_ORDER.map(sec => {
    const views = sectionViewMap.get(sec)?.size || 0;
    const times = sectionTimeMap.get(sec) || [];
    const avgSeconds = times.length > 0 ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
    return { section: sec, views, pct: pct(views, totalSessions), avgSeconds };
  }).filter(s => s.views > 0 || SECTION_ORDER.includes(s.section));

  // ── Sources ──────────────────────────────────────────────────────
  const sourceMap = new Map<string, { sessions: number; conversions: number }>();
  for (const s of sessions) {
    const src = s[0]?.source || "direct";
    if (!sourceMap.has(src)) sourceMap.set(src, { sessions: 0, conversions: 0 });
    sourceMap.get(src)!.sessions++;
    if (s.some(e => e.event === "checkout_complete")) sourceMap.get(src)!.conversions++;
  }
  const sources = [...sourceMap.entries()]
    .map(([source, v]) => ({ source, ...v, pct: pct(v.sessions, totalSessions), convRate: pct(v.conversions, v.sessions) }))
    .sort((a, b) => b.sessions - a.sessions);

  // ── Plans ────────────────────────────────────────────────────────
  const planMap = new Map<string, number>();
  for (const e of allEvents.filter(e => e.event === "plan_select")) {
    const plan = safeVal(e.value)?.plan as string || "unknown";
    planMap.set(plan, (planMap.get(plan) || 0) + 1);
  }
  const planTotal = [...planMap.values()].reduce((a, b) => a + b, 0);
  const plans = [...planMap.entries()].map(([plan, count]) => ({ plan, count, pct: pct(count, planTotal) })).sort((a, b) => b.count - a.count);

  // ── Devices ──────────────────────────────────────────────────────
  const deviceMap = new Map<string, number>();
  for (const s of sessions) {
    const dev = s[0]?.device || "unknown";
    deviceMap.set(dev, (deviceMap.get(dev) || 0) + 1);
  }
  const devices = [...deviceMap.entries()].map(([device, count]) => ({ device, count, pct: pct(count, totalSessions) })).sort((a, b) => b.count - a.count);

  // ── CTAs ─────────────────────────────────────────────────────────
  const ctaMap = new Map<string, number>();
  for (const e of allEvents.filter(e => e.event === "cta_click")) {
    const cta = safeVal(e.value)?.cta as string || "unknown";
    ctaMap.set(cta, (ctaMap.get(cta) || 0) + 1);
  }
  const ctaTotal = [...ctaMap.values()].reduce((a, b) => a + b, 0);
  const ctas = [...ctaMap.entries()].map(([cta, count]) => ({ cta, count, pct: pct(count, ctaTotal) })).sort((a, b) => b.count - a.count);

  // ── Click heatmap ────────────────────────────────────────────────
  const clickBuckets = new Map<string, number>();
  for (const e of allEvents.filter(e => e.event === "click")) {
    const v = safeVal(e.value);
    if (v?.x != null && v?.y != null) {
      // Bucket to 5% grid
      const bx = Math.round((v.x as number) / 5) * 5;
      const by = Math.round((v.y as number) / 5) * 5;
      const key = `${bx},${by}`;
      clickBuckets.set(key, (clickBuckets.get(key) || 0) + 1);
    }
  }
  const clickHeatmap = [...clickBuckets.entries()]
    .map(([key, count]) => { const [x, y] = key.split(",").map(Number); return { x, y, count }; })
    .sort((a, b) => b.count - a.count)
    .slice(0, 200);

  // ── Daily trend ──────────────────────────────────────────────────
  const dailyMap = new Map<string, { sessions: Set<string>; convertedSessions: Set<string> }>();
  for (const e of allEvents) {
    const day = e.createdAt.toISOString().slice(0, 10);
    if (!dailyMap.has(day)) dailyMap.set(day, { sessions: new Set(), convertedSessions: new Set() });
    dailyMap.get(day)!.sessions.add(e.sessionId);
    if (e.event === "checkout_complete") dailyMap.get(day)!.convertedSessions.add(e.sessionId);
  }
  const daily = [...dailyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, v]) => ({ date, sessions: v.sessions.size, conversions: v.convertedSessions.size }));

  // ── Time to purchase ─────────────────────────────────────────────
  const timesToPurchase: number[] = [];
  for (const s of sessions) {
    const pageView = s.find(e => e.event === "page_view");
    const complete = s.find(e => e.event === "checkout_complete");
    if (pageView && complete) {
      const secs = Math.round((complete.createdAt.getTime() - pageView.createdAt.getTime()) / 1000);
      if (secs > 0) timesToPurchase.push(secs);
    }
  }
  const timeToPurchase = {
    avg: timesToPurchase.length > 0 ? Math.round(timesToPurchase.reduce((a, b) => a + b, 0) / timesToPurchase.length) : 0,
    under60s: timesToPurchase.filter(t => t < 60).length,
    under5m: timesToPurchase.filter(t => t >= 60 && t < 300).length,
    over5m: timesToPurchase.filter(t => t >= 300).length,
    total: timesToPurchase.length,
  };

  // ── Avg time on page ─────────────────────────────────────────────
  let avgTimeOnPage = 0;
  const sessionDurations: number[] = [];
  for (const s of sessions) {
    if (s.length < 2) continue;
    const sorted = s.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const dur = Math.round((sorted[sorted.length - 1].createdAt.getTime() - sorted[0].createdAt.getTime()) / 1000);
    if (dur > 5 && dur < 3600) sessionDurations.push(dur);
  }
  if (sessionDurations.length > 0) {
    avgTimeOnPage = Math.round(sessionDurations.reduce((a, b) => a + b, 0) / sessionDurations.length);
  }

  // ── KPIs ─────────────────────────────────────────────────────────
  const checkoutAbandoned = sessions.filter(s => s.some(e => e.event === "checkout_abandon")).length;
  const conversionRate = pct(purchased, totalSessions);
  const abandonRate = checkoutOpened > 0 ? pct(checkoutAbandoned, checkoutOpened) : 0;
  const topPlan = plans[0]?.plan || null;

  // ── Leads ────────────────────────────────────────────────────────
  const leadsTotal = leads.length;
  const leadsConverted = leads.filter(l => l.converted).length;

  // ── A/B Variants ─────────────────────────────────────────────────
  const variantMap = new Map<string, { sessions: number; conversions: number; experiment: string }>();
  for (const s of sessions) {
    const firstWithVariant = s.find(e => e.variant);
    if (!firstWithVariant) continue;
    const key = `${firstWithVariant.experimentId || "default"}::${firstWithVariant.variant}`;
    if (!variantMap.has(key)) variantMap.set(key, { sessions: 0, conversions: 0, experiment: firstWithVariant.experimentId || "default" });
    variantMap.get(key)!.sessions++;
    if (s.some(e => e.event === "checkout_complete")) variantMap.get(key)!.conversions++;
  }
  const variants = [...variantMap.entries()].map(([key, v]) => ({
    key,
    experiment: v.experiment,
    variant: key.split("::")[1],
    sessions: v.sessions,
    conversions: v.conversions,
    convRate: pct(v.conversions, v.sessions),
  }));

  // ── Campaigns breakdown ──────────────────────────────────────────
  const campaignMap = new Map<string, { source: string; medium: string; content: string; term: string; sessions: number; conversions: number; checkoutOpens: number }>();
  for (const s of sessions) {
    const first = s[0];
    const src = first?.source || "";
    const med = first?.medium || "";
    const camp = first?.campaign || "";
    const cont = first?.content || "";
    const trm = first?.term || "";
    const key = `${src}||${med}||${camp}||${cont}||${trm}`;
    if (!campaignMap.has(key)) campaignMap.set(key, { source: src, medium: med, content: cont, term: trm, sessions: 0, conversions: 0, checkoutOpens: 0 });
    const entry = campaignMap.get(key)!;
    entry.sessions++;
    if (s.some(e => e.event === "checkout_complete")) entry.conversions++;
    if (s.some(e => e.event === "checkout_open")) entry.checkoutOpens++;
  }
  const campaigns = [...campaignMap.entries()]
    .map(([key, v]) => ({
      campaign: key.split("||")[2] || "(direto)",
      source: v.source || "direct",
      medium: v.medium || "-",
      content: v.content || "-",
      term: v.term || "-",
      sessions: v.sessions,
      checkoutOpens: v.checkoutOpens,
      conversions: v.conversions,
      convRate: pct(v.conversions, v.sessions),
    }))
    .sort((a, b) => b.sessions - a.sessions);

  // ── Pages breakdown ──────────────────────────────────────────────
  const pageMap = new Map<string, number>();
  for (const s of sessions) {
    const pg = s[0]?.page || "unknown";
    pageMap.set(pg, (pageMap.get(pg) || 0) + 1);
  }
  const pages = [...pageMap.entries()].map(([page, count]) => ({ page, count, pct: pct(count, totalSessions) })).sort((a, b) => b.count - a.count);

  // ── A/B Comparison (LP A vs LP B por page) ───────────────────────
  const abPages = ["lp_a", "lp_b"];
  const abComparison = abPages.map((pg) => {
    const pgSessions = sessions.filter(s => s.some(e => e.page === pg));
    const pgTotal = pgSessions.length;
    const pgCheckoutOpens = pgSessions.filter(s => s.some(e => e.event === "checkout_open")).length;
    const pgConversions = pgSessions.filter(s => s.some(e => e.event === "checkout_complete")).length;
    const pgCtaClicks = pgSessions.filter(s => s.some(e => e.event === "cta_click")).length;
    return {
      page: pg,
      label: pg === "lp_a" ? "LP A" : "LP B",
      sessions: pgTotal,
      ctaClicks: pgCtaClicks,
      checkoutOpens: pgCheckoutOpens,
      conversions: pgConversions,
      ctaRate: pct(pgCtaClicks, pgTotal),
      checkoutOpenRate: pct(pgCheckoutOpens, pgTotal),
      conversionRate: pct(pgConversions, pgTotal),
    };
  });

  // ── Web Vitals (RUM) por país — p50/p75 de LCP e TTFB ────────────
  const vitalsByCountry = new Map<string, { lcp: number[]; ttfb: number[] }>();
  for (const e of allEvents) {
    if (e.event !== "web_vitals" || !e.value) continue;
    try {
      const v = JSON.parse(e.value) as { country?: string; lcp?: number; ttfb?: number };
      const key = v.country || "??";
      const bucket = vitalsByCountry.get(key) || { lcp: [], ttfb: [] };
      if (typeof v.lcp === "number" && v.lcp > 0 && v.lcp < 60_000) bucket.lcp.push(v.lcp);
      if (typeof v.ttfb === "number" && v.ttfb > 0 && v.ttfb < 60_000) bucket.ttfb.push(v.ttfb);
      vitalsByCountry.set(key, bucket);
    } catch { /* value inválido — ignora */ }
  }
  const percentile = (arr: number[], p: number): number | null => {
    if (!arr.length) return null;
    const sorted = [...arr].sort((a, b) => a - b);
    return Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]);
  };
  const webVitals = [...vitalsByCountry.entries()]
    .map(([country, v]) => ({
      country,
      samples: Math.max(v.lcp.length, v.ttfb.length),
      lcpP50: percentile(v.lcp, 50),
      lcpP75: percentile(v.lcp, 75),
      ttfbP50: percentile(v.ttfb, 50),
      ttfbP75: percentile(v.ttfb, 75),
    }))
    .filter((r) => r.samples >= 1)
    .sort((a, b) => b.samples - a.samples)
    .slice(0, 30);

  return NextResponse.json({
    overview: { totalSessions, conversionRate, checkoutAbandonRate: abandonRate, avgTimeOnPage, topPlan, purchased },
    webVitals,
    funnel,
    scrollDepth,
    sections,
    sources,
    plans,
    devices,
    ctas,
    clickHeatmap,
    daily,
    timeToPurchase,
    leads: { total: leadsTotal, converted: leadsConverted, conversionRate: pct(leadsConverted, leadsTotal) },
    variants,
    pages,
    campaigns,
    abComparison,
    filters: { days, page: page || null, source: source || null, device: device || null, variant: variant || null, experimentId: experimentId || null },
  });
  } catch (error) {
    console.error("[lp-analytics] Error:", error);
    return NextResponse.json({ error: "Erro interno", detail: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}

function pct(n: number, total: number) {
  if (!total) return 0;
  return Math.round((n / total) * 100 * 10) / 10;
}

function safeVal(val: string | null): Record<string, unknown> | null {
  if (!val) return null;
  try { return JSON.parse(val); } catch { return null; }
}
