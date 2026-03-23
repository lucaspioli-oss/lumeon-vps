import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

// Risk thresholds per day (total sends from bot number)
const RISK = {
  safe: 50,
  caution: 100,
  warning: 200,
};

// Per-user daily threshold
const USER_RISK = {
  caution: 5,
  warning: 10,
};

export async function GET() {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const since7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const since14d = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const since30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  // ── 1. Per-user stats ──────────────────────────────────────────────
  const [logs24h, logs7d, logsTotal, logsDaily, categoryLogs, userSettings] = await Promise.all([
    prisma.notificationLog.groupBy({
      by: ["userId"],
      where: { status: "sent", sentAt: { gte: since24h } },
      _count: { id: true },
    }),
    prisma.notificationLog.groupBy({
      by: ["userId"],
      where: { status: "sent", sentAt: { gte: since7d } },
      _count: { id: true },
    }),
    prisma.notificationLog.groupBy({
      by: ["userId"],
      where: { status: "sent" },
      _count: { id: true },
    }),
    // Daily volume last 14 days (raw)
    prisma.notificationLog.findMany({
      where: { status: "sent", sentAt: { gte: since14d } },
      select: { sentAt: true },
    }),
    // Category breakdown last 7 days
    prisma.notificationLog.groupBy({
      by: ["category"],
      where: { status: "sent", sentAt: { gte: since7d } },
      _count: { id: true },
    }),
    // User info + whatsapp phone
    prisma.settings.findMany({
      where: { whatsappOptIn: true },
      select: {
        userId: true,
        whatsappPhone: true,
        whatsappVerified: true,
        user: { select: { name: true, email: true } },
      },
    }),
  ]);

  // Build maps
  const map24h = new Map(logs24h.map((r) => [r.userId, r._count.id]));
  const map7d = new Map(logs7d.map((r) => [r.userId, r._count.id]));
  const mapTotal = new Map(logsTotal.map((r) => [r.userId, r._count.id]));

  // All userIds that have any log
  const allUserIds = new Set([
    ...map24h.keys(),
    ...map7d.keys(),
    ...mapTotal.keys(),
  ]);

  // Fetch user info for IDs not in settings
  const settingsUserIds = new Set(userSettings.map((s) => s.userId));
  const missingIds = [...allUserIds].filter((id) => !settingsUserIds.has(id));
  const missingUsers =
    missingIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: missingIds } },
          select: { id: true, name: true, email: true },
        })
      : [];
  const missingMap = new Map(missingUsers.map((u) => [u.id, u]));

  // Build per-user rows
  const users = [...allUserIds].map((userId) => {
    const s = userSettings.find((x) => x.userId === userId);
    const u = missingMap.get(userId);
    const total24h = map24h.get(userId) || 0;
    const total7d = map7d.get(userId) || 0;
    const totalAll = mapTotal.get(userId) || 0;
    const avg7d = Math.round((total7d / 7) * 10) / 10;

    let risk: "safe" | "caution" | "warning" | "danger" = "safe";
    if (total24h > USER_RISK.warning) risk = "danger";
    else if (total24h > USER_RISK.caution) risk = "warning";
    else if (total24h >= USER_RISK.caution) risk = "caution";

    return {
      userId,
      name: s?.user?.name || u?.name || "Desconhecido",
      email: s?.user?.email || u?.email || "",
      phone: s?.whatsappPhone || null,
      verified: s?.whatsappVerified || false,
      optIn: !!s,
      total24h,
      total7d,
      totalAll,
      avg7d,
      risk,
    };
  });

  users.sort((a, b) => b.total7d - a.total7d);

  // ── 2. Daily volume chart ──────────────────────────────────────────
  const dailyMap = new Map<string, number>();
  for (let i = 0; i < 14; i++) {
    const d = new Date(since14d);
    d.setDate(d.getDate() + i);
    dailyMap.set(d.toISOString().slice(0, 10), 0);
  }
  for (const log of logsDaily) {
    const key = log.sentAt.toISOString().slice(0, 10);
    if (dailyMap.has(key)) dailyMap.set(key, (dailyMap.get(key) || 0) + 1);
  }
  const daily = [...dailyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, count]) => ({ date, count }));

  // ── 3. Totals ──────────────────────────────────────────────────────
  const total24hAll = logs24h.reduce((a, b) => a + b._count.id, 0);
  const total7dAll = logs7d.reduce((a, b) => a + b._count.id, 0);

  // Avg daily from users who have opt-in (last 30 days)
  const logsLast30 = await prisma.notificationLog.count({
    where: { status: "sent", sentAt: { gte: since30d } },
  });
  const avgDaily30 = Math.round((logsLast30 / 30) * 10) / 10;

  // Registered users with opt-in
  const registeredCount = await prisma.settings.count({
    where: { whatsappOptIn: true, whatsappVerified: true },
  });
  const avgPerUser =
    registeredCount > 0
      ? Math.round((total7dAll / 7 / registeredCount) * 10) / 10
      : 0;

  // ── 4. Global risk ─────────────────────────────────────────────────
  let globalRisk: "safe" | "caution" | "warning" | "danger" = "safe";
  if (total24hAll > RISK.warning) globalRisk = "danger";
  else if (total24hAll > RISK.caution) globalRisk = "warning";
  else if (total24hAll >= RISK.safe) globalRisk = "caution";

  // ── 5. Category breakdown ──────────────────────────────────────────
  const categories = categoryLogs
    .map((c) => ({ category: c.category || "other", count: c._count.id }))
    .sort((a, b) => b.count - a.count);

  return NextResponse.json({
    summary: {
      total24h: total24hAll,
      total7d: total7dAll,
      avgDaily30,
      avgPerUser,
      registeredCount,
      globalRisk,
    },
    users,
    daily,
    categories,
    thresholds: { safe: RISK.safe, caution: RISK.caution, warning: RISK.warning },
  });
}
