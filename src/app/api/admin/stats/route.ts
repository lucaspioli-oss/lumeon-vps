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

    // 1. All users with stats
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        stats: {
          select: {
            totalXp: true,
            totalCoins: true,
            globalStreak: true,
            level: true,
            title: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // 2. AI usage per user (grouped)
    const aiUsageSummary = await prisma.aiUsageLog.groupBy({
      by: ["userId", "type"],
      _count: { id: true },
      _sum: { inputTokens: true, outputTokens: true, costCents: true },
    });

    // 3. Monthly totals
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const monthlyTotals = await prisma.aiUsageLog.aggregate({
      where: { createdAt: { gte: startOfMonth } },
      _sum: { inputTokens: true, outputTokens: true, costCents: true },
      _count: { id: true },
    });

    // 4. All-time totals
    const allTimeTotals = await prisma.aiUsageLog.aggregate({
      _sum: { inputTokens: true, outputTokens: true, costCents: true },
      _count: { id: true },
    });

    // 5. Build per-user usage map
    const usageByUser = new Map<
      string,
      Record<string, { count: number; inputTokens: number; outputTokens: number; costCents: number }>
    >();

    for (const row of aiUsageSummary) {
      if (!usageByUser.has(row.userId)) {
        usageByUser.set(row.userId, {});
      }
      const userMap = usageByUser.get(row.userId)!;
      userMap[row.type] = {
        count: row._count.id,
        inputTokens: row._sum.inputTokens ?? 0,
        outputTokens: row._sum.outputTokens ?? 0,
        costCents: row._sum.costCents ?? 0,
      };
    }

    // 6. Abuse detection flags
    const abuseFlags: { userId: string; email: string; name: string | null; flags: string[] }[] = [];

    for (const u of users) {
      const flags: string[] = [];
      const usage = usageByUser.get(u.id);

      if (usage) {
        const totalOps = Object.values(usage).reduce((sum, v) => sum + v.count, 0);
        const totalCost = Object.values(usage).reduce((sum, v) => sum + v.costCents, 0);
        if (totalOps > 50) flags.push("high_ai_usage");
        if (totalCost > 100) flags.push("high_cost");
      }

      if (u.stats) {
        const daysSinceCreation = Math.max(1, (Date.now() - u.createdAt.getTime()) / 86400000);
        const xpPerDay = u.stats.totalXp / daysSinceCreation;
        if (xpPerDay > 500) flags.push("suspicious_xp_rate");
      }

      if (flags.length > 0) {
        abuseFlags.push({ userId: u.id, email: u.email, name: u.name, flags });
      }
    }

    // 7. Recent AI logs (last 50)
    const recentLogs = await prisma.aiUsageLog.findMany({
      take: 50,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        userId: true,
        type: true,
        inputTokens: true,
        outputTokens: true,
        costCents: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    });

    return NextResponse.json({
      users: users.map((u) => ({
        ...u,
        aiUsage: usageByUser.get(u.id) || {},
      })),
      monthlyTotals: {
        count: monthlyTotals._count.id,
        inputTokens: monthlyTotals._sum.inputTokens ?? 0,
        outputTokens: monthlyTotals._sum.outputTokens ?? 0,
        costCents: monthlyTotals._sum.costCents ?? 0,
      },
      allTimeTotals: {
        count: allTimeTotals._count.id,
        inputTokens: allTimeTotals._sum.inputTokens ?? 0,
        outputTokens: allTimeTotals._sum.outputTokens ?? 0,
        costCents: allTimeTotals._sum.costCents ?? 0,
      },
      abuseFlags,
      recentLogs,
    });
  } catch (error) {
    console.error("[Admin Stats] Error:", error);
    return NextResponse.json({ error: "Failed to fetch admin stats" }, { status: 500 });
  }
}
