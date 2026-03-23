import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getPoolStatus, getPoolCapacity } from "@/lib/whatsapp-pool";
import { getConnectionState, getConnectedInfo } from "@/lib/whatsapp";
import { prisma } from "@/lib/db";

async function checkAdmin() {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return null;
  }
  return session;
}

// GET — Full system metrics dashboard
export async function GET() {
  const session = await checkAdmin();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  // Gather all metrics
  const waState = getConnectionState();
  const waInfo = getConnectedInfo();
  const poolStatus = getPoolStatus();
  const poolCapacity = getPoolCapacity();

  // Get in-memory metrics (latencies only — counters replaced by DB below)
  let metricsData = null;
  try {
    const { getMetrics } = await import("@/lib/metrics");
    metricsData = getMetrics();
  } catch {}

  // ── Persistent counters from DB (survive restarts) ────────────────
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    notifSentTotal,
    notifFailedTotal,
    notifSentToday,
    notifFailedToday,
    voiceRequestsTotal,
    voiceRequestsToday,
    voiceTtsTotal,
  ] = await Promise.all([
    prisma.notificationLog.count({ where: { status: "sent" } }),
    prisma.notificationLog.count({ where: { status: { in: ["failed", "error"] } } }),
    prisma.notificationLog.count({ where: { status: "sent", createdAt: { gte: today } } }),
    prisma.notificationLog.count({ where: { status: { in: ["failed", "error"] }, createdAt: { gte: today } } }),
    prisma.aiUsageLog.count({ where: { type: "voice_process" } }),
    prisma.aiUsageLog.count({ where: { type: "voice_process", createdAt: { gte: today } } }),
    prisma.aiUsageLog.count({ where: { type: "voice_tts" } }),
  ]);

  // whatsapp_messages_sent/failed: NotificationLog is the source of truth for WA
  // Disconnections remain in-memory (no persistent store for connection events)
  const dbCounters: Record<string, number> = {
    notifications_sent_total: notifSentTotal,
    notifications_failed_total: notifFailedTotal,
    notifications_sent_today: notifSentToday,
    notifications_failed_today: notifFailedToday,
    whatsapp_messages_sent_total: notifSentTotal,
    whatsapp_messages_failed_total: notifFailedTotal,
    whatsapp_messages_sent_today: notifSentToday,
    voice_requests_total: voiceRequestsTotal,
    voice_requests_today: voiceRequestsToday,
    voice_tts_total: voiceTtsTotal,
    // disconnects stay in-memory — no persistent event log for connection state changes
    whatsapp_disconnects_total: metricsData?.counters?.["whatsapp_disconnects_total"] ?? 0,
    voice_errors_total: metricsData?.counters?.["voice_errors_total"] ?? 0,
    voice_rate_limited_total: metricsData?.counters?.["voice_rate_limited_total"] ?? 0,
  };

  // Memory usage
  const mem = process.memoryUsage();

  return NextResponse.json({
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),

    whatsapp: {
      primary: {
        state: waState,
        number: waInfo.number,
        name: waInfo.name,
      },
      pool: {
        totalNumbers: poolStatus.numbers.length,
        connected: poolStatus.totalConnected,
        messagesToday: poolStatus.totalMessages,
        capacity: poolCapacity,
        numbers: poolStatus.numbers,
      },
    },

    system: {
      memory: {
        heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
        rssMB: Math.round(mem.rss / 1024 / 1024),
        externalMB: Math.round(mem.external / 1024 / 1024),
      },
      uptime: Math.round(process.uptime()),
      nodeVersion: process.version,
      pid: process.pid,
    },

    metrics: {
      ...metricsData,
      counters: dbCounters,
    },
  });
}
