import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/mobile-analytics?days=30&event=paywall_viewed
 *
 * Dashboard admin dos eventos críticos mobile (paywall, IAP, onboarding,
 * quota signals). Paridade conceitual com /api/admin/lp-analytics — mesmo
 * formato de funil para consumo no admin/mobile-analytics page.
 *
 * Retorna:
 *  - funnel: paywall_viewed → iap_buy_clicked → iap_purchase_completed
 *  - byEvent: count por evento (top 20)
 *  - byAppVersion: count por versão para ver adoção
 *  - timeline: agregado diário
 */
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!isAdmin(session?.user?.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const days = Math.min(Math.max(Number(searchParams.get("days") || 30), 1), 90);
  const eventFilter = searchParams.get("event") || undefined;

  const since = new Date();
  since.setDate(since.getDate() - days);

  const where: any = { createdAt: { gte: since } };
  if (eventFilter) where.event = eventFilter;

  const rows = await prisma.mobileEvent.findMany({
    where,
    select: {
      id: true,
      sessionId: true,
      event: true,
      userId: true,
      appVersion: true,
      platform: true,
      locale: true,
      properties: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });

  // ── Funil paywall → IAP click → purchase completed ──────────────
  const sessionsBySession = new Map<string, typeof rows>();
  for (const r of rows) {
    if (!sessionsBySession.has(r.sessionId)) sessionsBySession.set(r.sessionId, []);
    sessionsBySession.get(r.sessionId)!.push(r);
  }
  const sessions = [...sessionsBySession.values()];
  const totalSessions = sessions.length;
  const paywallViewed = sessions.filter(s => s.some(e => e.event === "paywall_viewed")).length;
  const buyClicked = sessions.filter(s => s.some(e => e.event === "iap_buy_clicked")).length;
  const purchased = sessions.filter(s => s.some(e => e.event === "iap_purchase_completed")).length;

  const funnel = [
    { step: "Sessões com evento", count: totalSessions, pct: 100 },
    { step: "Viu Paywall", count: paywallViewed, pct: pct(paywallViewed, totalSessions) },
    { step: "Clicou Comprar", count: buyClicked, pct: pct(buyClicked, totalSessions) },
    { step: "Compra Concluída", count: purchased, pct: pct(purchased, totalSessions) },
  ];

  // ── Counts por evento (top 20) ──────────────────────────────────
  const byEventMap = new Map<string, number>();
  for (const r of rows) byEventMap.set(r.event, (byEventMap.get(r.event) || 0) + 1);
  const byEvent = [...byEventMap.entries()]
    .map(([event, count]) => ({ event, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  // ── Counts por app version ──────────────────────────────────────
  const byVersionMap = new Map<string, number>();
  for (const r of rows) {
    const v = r.appVersion || "unknown";
    byVersionMap.set(v, (byVersionMap.get(v) || 0) + 1);
  }
  const byAppVersion = [...byVersionMap.entries()]
    .map(([version, count]) => ({ version, count }))
    .sort((a, b) => b.count - a.count);

  // ── Timeline (eventos/dia) ──────────────────────────────────────
  const dayMap = new Map<string, number>();
  for (const r of rows) {
    const d = r.createdAt.toISOString().slice(0, 10);
    dayMap.set(d, (dayMap.get(d) || 0) + 1);
  }
  const timeline = [...dayMap.entries()]
    .map(([day, count]) => ({ day, count }))
    .sort((a, b) => a.day.localeCompare(b.day));

  return NextResponse.json({
    totalEvents: rows.length,
    totalSessions,
    funnel,
    byEvent,
    byAppVersion,
    timeline,
    sample: rows.slice(0, 50),
  });
}

function pct(n: number, total: number): number {
  if (!total) return 0;
  return Math.round((n / total) * 1000) / 10;
}
