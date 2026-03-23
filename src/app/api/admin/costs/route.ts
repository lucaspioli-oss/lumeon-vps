import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true },
    });

    if (!isAdmin(currentUser?.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);

    const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split("T")[0];

    const [
      // AI costs
      aiAllTime,
      aiMonth,
      aiDailyRaw,
      aiPerUserRaw,
      aiByTypeRaw,
      // Render costs
      renderAllTime,
      renderMonth,
      renderDailyRaw,
      renderPerUserRaw,
      // Combined per-user (for the unified table)
      allUsers,
      // Manual costs
      manualAllTime,
      manualMonth,
      manualDailyRaw,
      manualCosts,
    ] = await Promise.all([
      // 1. AI all-time
      prisma.aiUsageLog.aggregate({
        _sum: { costCents: true },
        _count: { id: true },
      }),

      // 2. AI this month
      prisma.aiUsageLog.aggregate({
        where: { createdAt: { gte: startOfMonth } },
        _sum: { costCents: true },
        _count: { id: true },
      }),

      // 3. AI daily costs 30d
      prisma.$queryRaw`
        SELECT DATE("createdAt") as date, SUM("costCents")::int as "costCents"
        FROM "AiUsageLog"
        WHERE "createdAt" >= ${thirtyDaysAgo}
        GROUP BY DATE("createdAt")
        ORDER BY date ASC
      ` as Promise<{ date: Date; costCents: number }[]>,

      // 4. AI per user
      prisma.$queryRaw`
        SELECT a."userId", u.name, u.email,
          COUNT(*)::int as calls,
          SUM(a."costCents")::int as "costCents"
        FROM "AiUsageLog" a
        JOIN "User" u ON u.id = a."userId"
        GROUP BY a."userId", u.name, u.email
        ORDER BY "costCents" DESC
      ` as Promise<{ userId: string; name: string | null; email: string; calls: number; costCents: number }[]>,

      // 5. AI by type
      prisma.$queryRaw`
        SELECT type, COUNT(*)::int as calls, SUM("costCents")::int as "costCents"
        FROM "AiUsageLog"
        GROUP BY type
        ORDER BY "costCents" DESC
      ` as Promise<{ type: string; calls: number; costCents: number }[]>,

      // 6. Render all-time
      prisma.renderJob.aggregate({
        _sum: { costCents: true },
        _count: { id: true },
      }),

      // 7. Render this month
      prisma.renderJob.aggregate({
        where: { createdAt: { gte: startOfMonth } },
        _sum: { costCents: true },
        _count: { id: true },
      }),

      // 8. Render daily costs 30d
      prisma.$queryRaw`
        SELECT DATE("createdAt") as date, SUM("costCents")::int as "costCents"
        FROM "RenderJob"
        WHERE "createdAt" >= ${thirtyDaysAgo}
        GROUP BY DATE("createdAt")
        ORDER BY date ASC
      ` as Promise<{ date: Date; costCents: number }[]>,

      // 9. Render per user
      prisma.$queryRaw`
        SELECT r."userId", u.name, u.email,
          COUNT(*)::int as renders,
          SUM(r."costCents")::int as "costCents"
        FROM "RenderJob" r
        JOIN "User" u ON u.id = r."userId"
        WHERE r."userId" IS NOT NULL
        GROUP BY r."userId", u.name, u.email
        ORDER BY "costCents" DESC
      ` as Promise<{ userId: string; name: string | null; email: string; renders: number; costCents: number }[]>,

      // 10. All users (for unified table)
      prisma.user.findMany({
        select: { id: true, name: true, email: true },
      }),

      // 11. Manual costs all-time
      prisma.manualCost.aggregate({
        _sum: { costCents: true },
        _count: { id: true },
      }),

      // 12. Manual costs this month
      prisma.manualCost.aggregate({
        where: { date: { startsWith: monthStr } },
        _sum: { costCents: true },
        _count: { id: true },
      }),

      // 13. Manual costs daily 30d
      prisma.$queryRaw`
        SELECT date, SUM("costCents")::int as "costCents"
        FROM "ManualCost"
        WHERE date >= ${thirtyDaysAgoStr}
        GROUP BY date
        ORDER BY date ASC
      ` as Promise<{ date: string; costCents: number }[]>,

      // 14. All manual costs
      prisma.manualCost.findMany({
        orderBy: { date: "desc" },
      }),
    ]);

    // Format daily data
    const formatDaily = (raw: { date: Date; costCents: number }[]) =>
      (raw || []).map((r) => ({
        date: r.date instanceof Date ? r.date.toISOString().split("T")[0] : String(r.date),
        costCents: Number(r.costCents) || 0,
      }));

    const aiDaily = formatDaily(aiDailyRaw as { date: Date; costCents: number }[]);
    const renderDaily = formatDaily(renderDailyRaw as { date: Date; costCents: number }[]);

    // Manual daily (already string dates)
    const manualDaily = ((manualDailyRaw as { date: string; costCents: number }[]) || []).map((r) => ({
      date: String(r.date),
      costCents: Number(r.costCents) || 0,
    }));

    // Merge daily costs into combined timeline
    const dailyMap = new Map<string, { ai: number; render: number; manual: number }>();
    for (const d of aiDaily) {
      if (!dailyMap.has(d.date)) dailyMap.set(d.date, { ai: 0, render: 0, manual: 0 });
      dailyMap.get(d.date)!.ai = d.costCents;
    }
    for (const d of renderDaily) {
      if (!dailyMap.has(d.date)) dailyMap.set(d.date, { ai: 0, render: 0, manual: 0 });
      dailyMap.get(d.date)!.render = d.costCents;
    }
    for (const d of manualDaily) {
      if (!dailyMap.has(d.date)) dailyMap.set(d.date, { ai: 0, render: 0, manual: 0 });
      dailyMap.get(d.date)!.manual = d.costCents;
    }
    const combinedDaily = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, costs]) => ({
        date,
        aiCents: costs.ai,
        renderCents: costs.render,
        manualCents: costs.manual,
        totalCents: costs.ai + costs.render + costs.manual,
      }));

    // Build unified per-user table
    const aiPerUser = (aiPerUserRaw as { userId: string; name: string | null; email: string; calls: number; costCents: number }[]) || [];
    const renderPerUser = (renderPerUserRaw as { userId: string; name: string | null; email: string; renders: number; costCents: number }[]) || [];

    const userCostMap = new Map<string, {
      userId: string;
      name: string | null;
      email: string;
      aiCalls: number;
      aiCostCents: number;
      renders: number;
      renderCostCents: number;
    }>();

    for (const u of aiPerUser) {
      userCostMap.set(u.userId, {
        userId: u.userId,
        name: u.name,
        email: u.email,
        aiCalls: Number(u.calls),
        aiCostCents: Number(u.costCents) || 0,
        renders: 0,
        renderCostCents: 0,
      });
    }

    for (const u of renderPerUser) {
      const existing = userCostMap.get(u.userId);
      if (existing) {
        existing.renders = Number(u.renders);
        existing.renderCostCents = Number(u.costCents) || 0;
      } else {
        userCostMap.set(u.userId, {
          userId: u.userId,
          name: u.name,
          email: u.email,
          aiCalls: 0,
          aiCostCents: 0,
          renders: Number(u.renders),
          renderCostCents: Number(u.costCents) || 0,
        });
      }
    }

    const perUser = Array.from(userCostMap.values())
      .map((u) => ({
        ...u,
        totalCostCents: u.aiCostCents + u.renderCostCents,
      }))
      .sort((a, b) => b.totalCostCents - a.totalCostCents);

    // AI by type
    const aiByType = ((aiByTypeRaw as { type: string; calls: number; costCents: number }[]) || []).map((r) => ({
      type: r.type,
      calls: Number(r.calls),
      costCents: Number(r.costCents) || 0,
    }));

    const aiAllTimeCents = aiAllTime._sum.costCents ?? 0;
    const renderAllTimeCents = renderAllTime._sum.costCents ?? 0;
    const aiMonthCents = aiMonth._sum.costCents ?? 0;
    const renderMonthCents = renderMonth._sum.costCents ?? 0;
    const manualAllTimeCents = manualAllTime._sum.costCents ?? 0;
    const manualMonthCents = manualMonth._sum.costCents ?? 0;

    // Fetch OpenAI credit balance (non-blocking, best-effort)
    let openaiBalance: { total: number; used: number; available: number } | null = null;
    try {
      const openaiKey = process.env.OPENAI_API_KEY;
      if (openaiKey) {
        const balRes = await fetch("https://api.openai.com/dashboard/billing/credit_grants", {
          headers: { Authorization: `Bearer ${openaiKey}` },
          signal: AbortSignal.timeout(5000),
        });
        if (balRes.ok) {
          const balData = await balRes.json();
          openaiBalance = {
            total: balData.total_granted ?? 0,
            used: balData.total_used ?? 0,
            available: balData.total_available ?? 0,
          };
        }
      }
    } catch {
      // silently ignore — balance is optional
    }

    return NextResponse.json({
      totals: {
        allTime: {
          ai: aiAllTimeCents,
          render: renderAllTimeCents,
          manual: manualAllTimeCents,
          total: aiAllTimeCents + renderAllTimeCents,
        },
        month: {
          ai: aiMonthCents,
          render: renderMonthCents,
          manual: manualMonthCents,
          total: aiMonthCents + renderMonthCents,
        },
        aiCalls: aiAllTime._count.id,
        aiCallsMonth: aiMonth._count.id,
        renders: renderAllTime._count.id,
        rendersMonth: renderMonth._count.id,
      },
      combinedDaily,
      perUser,
      aiByType,
      manualCosts,
      totalUsers: allUsers.length,
      openaiBalance,
    });
  } catch (error) {
    console.error("[Admin Costs] Error:", error);
    return NextResponse.json({ error: "Failed to fetch cost data" }, { status: 500 });
  }
}
