import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";

// Simple in-memory cache for admin stats (60s TTL)
// Avoids re-running 57 heavy DB queries on every page open
let statsCache: { data: unknown; expiresAt: number } | null = null;
const CACHE_TTL_MS = 60_000;

function getCachedStats() {
  if (statsCache && Date.now() < statsCache.expiresAt) return statsCache.data;
  return null;
}
function setCachedStats(data: unknown) {
  statsCache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
}

export async function GET(request: NextRequest) {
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

    // Parse query params
    const searchParams = request.nextUrl.searchParams;
    const search = searchParams.get("search") || "";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const perPage = Math.min(100, Math.max(1, parseInt(searchParams.get("perPage") || "25")));
    const skip = (page - 1) * perPage;
    const forceRefresh = searchParams.get("refresh") === "1";

    // Return cached response for default view (no search, page 1) to avoid 57 DB queries per load
    if (!search && page === 1 && !forceRefresh) {
      const cached = getCachedStats();
      if (cached) return NextResponse.json(cached);
    }

    // Build user filter
    const userWhere = search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {};

    // Time boundaries
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = today.toISOString().split("T")[0];
    const sevenDaysAgo = new Date(today.getTime() - 7 * 86400000);
    const fourteenDaysAgo = new Date(today.getTime() - 14 * 86400000);
    const thirtyDaysAgo = new Date(today.getTime() - 30 * 86400000);
    const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split("T")[0];
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().split("T")[0];
    const fourteenDaysAgoStr = fourteenDaysAgo.toISOString().split("T")[0];
    const startOfMonthStr = startOfMonth.toISOString().split("T")[0];

    // All queries in parallel
    const [
      usersPage,
      totalUsers,
      aiUsageSummary,
      monthlyTotals,
      allTimeTotals,
      recentLogs,
      activeToday,
      active7d,
      dailyCostsRaw,
      pluggyByStatus,
      pluggyLastSync,
      pluggyDistinctRaw,
      allUsersForAbuse,
      active30d,
      totalHabits,
      completionsToday,
      adoptionRaw,
      _a1, _a2, _a3, _a4, _a5, _a6,
      habitCategories,
      dailyCompletionsRaw,
      topEngagedRaw,
      levelDistribution,
      transactionCount,
      transactionAvg,
      topCategoriesRaw,
      registered7d,
      registered30d,
      retention7dRaw,
      retention30dRaw,
      // ─── V2 NEW QUERIES ───
      dailyRegistrationsRaw,
      recentCompletionsRaw,
      recentTransactionsRaw,
      recentCheckInsRaw,
      recentTasksRaw,
      churnRiskRaw,
      completionsThisWeekRaw,
      completionsLastWeekRaw,
      activeThisWeek,
      activeLastWeek,
      registeredThisWeek,
      registeredLastWeek,
      totalTransactionsUsers,
      totalMealsUsers,
      totalCompletionsMonth,
      totalWaterEntries,
      heatmapRaw,
      usageDepthHabitsRaw,
      usageDepthCompletionsRaw,
      usageDepthTransactionsRaw,
    ] = await Promise.all([
      // 1. Paginated users with stats + extra fields
      prisma.user.findMany({
        where: userWhere,
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
          lastSeenAt: true,
          stats: {
            select: { totalXp: true, totalCoins: true, globalStreak: true, level: true, title: true },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: perPage,
      }),

      // 2. Total user count
      prisma.user.count({ where: userWhere }),

      // 3. AI usage grouped by user+type
      prisma.aiUsageLog.groupBy({
        by: ["userId", "type"],
        _count: { id: true },
        _sum: { inputTokens: true, outputTokens: true, costCents: true },
      }),

      // 4. Monthly AI totals
      prisma.aiUsageLog.aggregate({
        where: { createdAt: { gte: startOfMonth } },
        _sum: { inputTokens: true, outputTokens: true, costCents: true },
        _count: { id: true },
      }),

      // 5. All-time AI totals
      prisma.aiUsageLog.aggregate({
        _sum: { inputTokens: true, outputTokens: true, costCents: true },
        _count: { id: true },
      }),

      // 6. Recent AI logs
      prisma.aiUsageLog.findMany({
        take: 50,
        orderBy: { createdAt: "desc" },
        select: {
          id: true, userId: true, type: true, inputTokens: true, outputTokens: true,
          costCents: true, createdAt: true,
          user: { select: { name: true, email: true } },
        },
      }),

      // 7-8. Active users
      prisma.user.count({ where: { lastSeenAt: { gte: today } } }),
      prisma.user.count({ where: { lastSeenAt: { gte: sevenDaysAgo } } }),

      // 9. Daily AI costs
      prisma.$queryRaw`
        SELECT DATE("createdAt") as date, SUM("costCents") as "costCents"
        FROM "AiUsageLog" WHERE "createdAt" >= ${thirtyDaysAgo}
        GROUP BY DATE("createdAt") ORDER BY date ASC
      ` as Promise<{ date: Date; costCents: number }[]>,

      // 10-12. Pluggy (distinct users moved here from post-Promise.all)
      prisma.pluggyItem.groupBy({ by: ["status"], _count: { id: true } }),
      prisma.pluggyItem.findFirst({
        where: { lastSyncAt: { not: null } },
        orderBy: { lastSyncAt: "desc" },
        select: { lastSyncAt: true },
      }),
      prisma.$queryRaw`SELECT COUNT(DISTINCT "userId")::int as count FROM "PluggyItem"` as Promise<{ count: number }[]>,

      // 13. Abuse detection (was 12) — limit to 500 most recent users (no need to scan all)
      prisma.user.findMany({
        select: { id: true, name: true, email: true, createdAt: true, stats: { select: { totalXp: true } } },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),

      // 13. Active 30d
      prisma.user.count({ where: { lastSeenAt: { gte: thirtyDaysAgo } } }),

      // 14-15. Habits/completions
      prisma.habit.count(),
      prisma.completion.count({ where: { date: todayStr } }),

      // 16-22. Feature adoption — single query instead of 7 separate findMany+distinct
      prisma.$queryRaw`
        SELECT
          (SELECT COUNT(DISTINCT "userId") FROM "Habit")::int           AS habits,
          (SELECT COUNT(DISTINCT "userId") FROM "Transaction")::int     AS transactions,
          (SELECT COUNT(DISTINCT "userId") FROM "Meal")::int            AS meals,
          (SELECT COUNT(DISTINCT "userId") FROM "Task")::int            AS tasks,
          (SELECT COUNT(DISTINCT "userId") FROM "WaterIntake")::int     AS water,
          (SELECT COUNT(DISTINCT "userId") FROM "Reminder")::int        AS reminders,
          (SELECT COUNT(DISTINCT "userId") FROM "PomodoroState")::int   AS pomodoro
      ` as Promise<{ habits: number; transactions: number; meals: number; tasks: number; water: number; reminders: number; pomodoro: number }[]>,
      // Placeholders to keep array indices stable (16-22 → now 1 query + 6 nulls)
      Promise.resolve(null),
      Promise.resolve(null),
      Promise.resolve(null),
      Promise.resolve(null),
      Promise.resolve(null),
      Promise.resolve(null),

      // 23. Habit categories
      prisma.habit.groupBy({ by: ["category"], _count: { id: true }, orderBy: { _count: { id: "desc" } } }),

      // 24. Daily completions 30d
      prisma.$queryRaw`
        SELECT date, COUNT(*)::int as count FROM "Completion"
        WHERE date >= ${thirtyDaysAgoStr} GROUP BY date ORDER BY date ASC
      ` as Promise<{ date: string; count: number }[]>,

      // 25. Top 10 engaged
      prisma.$queryRaw`
        SELECT c."userId", u.name, u.email, COUNT(*)::int as completions,
          COALESCE(s.level, 1) as level, COALESCE(s."globalStreak", 0) as streak
        FROM "Completion" c
        JOIN "User" u ON u.id = c."userId"
        LEFT JOIN "UserStats" s ON s."userId" = c."userId"
        WHERE c.date >= ${startOfMonthStr}
        GROUP BY c."userId", u.name, u.email, s.level, s."globalStreak"
        ORDER BY completions DESC LIMIT 10
      ` as Promise<{ userId: string; name: string | null; email: string; completions: number; level: number; streak: number }[]>,

      // 26. Level distribution
      prisma.userStats.groupBy({ by: ["level"], _count: { id: true }, orderBy: { level: "asc" } }),

      // 27-28. Transactions
      prisma.transaction.count(),
      prisma.transaction.aggregate({ where: { type: "expense" }, _avg: { amount: true } }),

      // 29. Top 5 expense categories
      prisma.$queryRaw`
        SELECT cat.name, cat.emoji, COUNT(*)::int as count
        FROM "Transaction" t JOIN "Category" cat ON cat.id = t."categoryId"
        WHERE t.type = 'expense' GROUP BY cat.name, cat.emoji ORDER BY count DESC LIMIT 5
      ` as Promise<{ name: string; emoji: string; count: number }[]>,

      // 30-31. Registrations
      prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
      prisma.user.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),

      // 32-33. Retention
      prisma.$queryRaw`
        SELECT COUNT(*)::int as count FROM "User"
        WHERE "createdAt" >= ${sevenDaysAgo} AND "createdAt" < ${today}
          AND "lastSeenAt" IS NOT NULL AND "lastSeenAt" > "createdAt" + interval '1 day'
      ` as Promise<{ count: number }[]>,
      prisma.$queryRaw`
        SELECT COUNT(*)::int as count FROM "User"
        WHERE "createdAt" >= ${thirtyDaysAgo} AND "createdAt" < ${today}
          AND "lastSeenAt" IS NOT NULL AND "lastSeenAt" > "createdAt" + interval '1 day'
      ` as Promise<{ count: number }[]>,

      // ─── V2: DAILY REGISTRATIONS (user growth chart) ───
      // 34
      prisma.$queryRaw`
        SELECT DATE("createdAt") as date, COUNT(*)::int as count
        FROM "User" WHERE "createdAt" >= ${thirtyDaysAgo}
        GROUP BY DATE("createdAt") ORDER BY date ASC
      ` as Promise<{ date: Date; count: number }[]>,

      // ─── V2: ACTIVITY FEED ───
      // 35. Recent completions
      prisma.$queryRaw`
        SELECT 'completion' as type, c."createdAt", u.name as "userName", u.email,
          h.name as detail, h.icon
        FROM "Completion" c
        JOIN "User" u ON u.id = c."userId"
        JOIN "Habit" h ON h.id = c."habitId"
        ORDER BY c."createdAt" DESC LIMIT 15
      ` as Promise<{ type: string; createdAt: Date; userName: string | null; email: string; detail: string; icon: string }[]>,

      // 36. Recent transactions
      prisma.$queryRaw`
        SELECT 'transaction' as type, t."createdAt", u.name as "userName", u.email,
          CONCAT(t.type, ':', CAST(t.amount AS TEXT)) as detail, '' as icon
        FROM "Transaction" t
        JOIN "User" u ON u.id = t."userId"
        ORDER BY t."createdAt" DESC LIMIT 15
      ` as Promise<{ type: string; createdAt: Date; userName: string | null; email: string; detail: string; icon: string }[]>,

      // 37. Recent check-ins
      prisma.$queryRaw`
        SELECT 'checkin' as type, d."checkInAt" as "createdAt", u.name as "userName",
          u.email, d.date as detail, '' as icon
        FROM "Day" d
        JOIN "User" u ON u.id = d."userId"
        WHERE d."checkInAt" IS NOT NULL
        ORDER BY d."checkInAt" DESC LIMIT 10
      ` as Promise<{ type: string; createdAt: Date; userName: string | null; email: string; detail: string; icon: string }[]>,

      // 38. Recent completed tasks
      prisma.$queryRaw`
        SELECT 'task' as type, t."completedAt" as "createdAt", u.name as "userName",
          u.email, t.title as detail, '' as icon
        FROM "Task" t
        JOIN "User" u ON u.id = t."userId"
        WHERE t.completed = true AND t."completedAt" IS NOT NULL
        ORDER BY t."completedAt" DESC LIMIT 10
      ` as Promise<{ type: string; createdAt: Date; userName: string | null; email: string; detail: string; icon: string }[]>,

      // ─── V2: CHURN RISK ───
      // 39. Active 8-30d ago but NOT in last 7d
      prisma.$queryRaw`
        SELECT u.id, u.name, u.email, u."lastSeenAt",
          COALESCE(s.level, 1) as level, COALESCE(s."globalStreak", 0) as streak
        FROM "User" u
        LEFT JOIN "UserStats" s ON s."userId" = u.id
        WHERE u."lastSeenAt" >= ${thirtyDaysAgo}
          AND u."lastSeenAt" < ${sevenDaysAgo}
        ORDER BY u."lastSeenAt" DESC LIMIT 10
      ` as Promise<{ id: string; name: string | null; email: string; lastSeenAt: Date; level: number; streak: number }[]>,

      // ─── V2: WEEK-OVER-WEEK COMPARISONS ───
      // 40. Completions this week (last 7d)
      prisma.$queryRaw`
        SELECT COUNT(*)::int as count FROM "Completion"
        WHERE date >= ${sevenDaysAgoStr}
      ` as Promise<{ count: number }[]>,

      // 41. Completions last week (8-14d ago)
      prisma.$queryRaw`
        SELECT COUNT(*)::int as count FROM "Completion"
        WHERE date >= ${fourteenDaysAgoStr} AND date < ${sevenDaysAgoStr}
      ` as Promise<{ count: number }[]>,

      // 42. Active users this week
      prisma.user.count({ where: { lastSeenAt: { gte: sevenDaysAgo } } }),

      // 43. Active users last week (8-14d ago, approximation)
      prisma.user.count({
        where: { lastSeenAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo } },
      }),

      // 44. Registered this week
      prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),

      // 45. Registered last week
      prisma.user.count({
        where: { createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo } },
      }),

      // ─── V2: USAGE DEPTH ───
      // 46. Total transactions from users who have transactions
      prisma.transaction.count(),

      // 47. Total meals from users who have meals
      prisma.meal.count(),

      // 48. Total completions this month
      prisma.$queryRaw`
        SELECT COUNT(*)::int as count FROM "Completion" WHERE date >= ${startOfMonthStr}
      ` as Promise<{ count: number }[]>,

      // 49. Total water entries
      prisma.waterIntake.count(),

      // ─── V2: ACTIVITY HEATMAP ───
      // 50. Heatmap: hour x day-of-week from completions
      prisma.$queryRaw`
        SELECT
          EXTRACT(DOW FROM "createdAt")::int as dow,
          EXTRACT(HOUR FROM "createdAt")::int as hour,
          COUNT(*)::int as count
        FROM "Completion"
        WHERE "createdAt" >= ${thirtyDaysAgo}
        GROUP BY dow, hour ORDER BY dow, hour
      ` as Promise<{ dow: number; hour: number; count: number }[]>,

      // 51-53. Avg habits per user, avg completions per user, avg transactions per user
      prisma.$queryRaw`
        SELECT AVG(cnt)::float as avg FROM (
          SELECT COUNT(*)::int as cnt FROM "Habit" GROUP BY "userId"
        ) sub
      ` as Promise<{ avg: number | null }[]>,

      prisma.$queryRaw`
        SELECT AVG(cnt)::float as avg FROM (
          SELECT COUNT(*)::int as cnt FROM "Completion"
          WHERE date >= ${startOfMonthStr} GROUP BY "userId"
        ) sub
      ` as Promise<{ avg: number | null }[]>,

      prisma.$queryRaw`
        SELECT AVG(cnt)::float as avg FROM (
          SELECT COUNT(*)::int as cnt FROM "Transaction" GROUP BY "userId"
        ) sub
      ` as Promise<{ avg: number | null }[]>,
    ]);

    // ─── Build per-user AI usage map ───
    const usageByUser = new Map<
      string,
      Record<string, { count: number; inputTokens: number; outputTokens: number; costCents: number }>
    >();
    for (const row of aiUsageSummary) {
      if (!usageByUser.has(row.userId)) usageByUser.set(row.userId, {});
      const userMap = usageByUser.get(row.userId)!;
      userMap[row.type] = {
        count: row._count.id,
        inputTokens: row._sum.inputTokens ?? 0,
        outputTokens: row._sum.outputTokens ?? 0,
        costCents: row._sum.costCents ?? 0,
      };
    }

    // ─── Feature adoption (from combined query) ───
    type AdoptionRow = { habits: number; transactions: number; meals: number; tasks: number; water: number; reminders: number; pomodoro: number };
    const adoption: AdoptionRow = (adoptionRaw as AdoptionRow[])[0] ?? { habits: 0, transactions: 0, meals: 0, tasks: 0, water: 0, reminders: 0, pomodoro: 0 };
    // Suppress unused warnings for placeholder variables
    void _a1; void _a2; void _a3; void _a4; void _a5; void _a6;

    // ─── Abuse detection ───
    const abuseFlags: { userId: string; email: string; name: string | null; flags: string[] }[] = [];
    for (const u of allUsersForAbuse) {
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
        if (u.stats.totalXp / daysSinceCreation > 500) flags.push("suspicious_xp_rate");
      }
      if (flags.length > 0) abuseFlags.push({ userId: u.id, email: u.email, name: u.name, flags });
    }

    // ─── Format daily costs ───
    const dailyCosts = ((dailyCostsRaw as { date: Date; costCents: number }[]) || []).map((row) => ({
      date: row.date instanceof Date ? row.date.toISOString().split("T")[0] : String(row.date),
      costCents: Number(row.costCents) || 0,
    }));

    // ─── Pluggy stats ───
    const pluggyStatusMap: Record<string, number> = {};
    for (const row of pluggyByStatus) pluggyStatusMap[row.status] = row._count.id;
    const pluggyTotalUsers = Number((pluggyDistinctRaw as { count: number }[])[0]?.count ?? 0);

    // ─── Format daily completions ───
    const dailyCompletions = ((dailyCompletionsRaw as { date: string; count: number }[]) || []).map((row) => ({
      date: String(row.date), count: Number(row.count) || 0,
    }));

    // ─── Level distribution ranges ───
    const levelRanges = [
      { label: "1-5", min: 1, max: 5 }, { label: "6-10", min: 6, max: 10 },
      { label: "11-20", min: 11, max: 20 }, { label: "21-50", min: 21, max: 50 },
      { label: "50+", min: 51, max: 9999 },
    ];
    const levelDist = levelRanges.map((range) => ({
      label: range.label,
      count: levelDistribution.filter((l) => l.level >= range.min && l.level <= range.max)
        .reduce((sum, l) => sum + l._count.id, 0),
    }));

    // ─── Top engaged ───
    const topEngaged = ((topEngagedRaw as { userId: string; name: string | null; email: string; completions: number; level: number; streak: number }[]) || []).map((row) => ({
      userId: row.userId, name: row.name, email: row.email,
      completions: Number(row.completions), level: Number(row.level), streak: Number(row.streak),
    }));

    // ─── Retention ───
    const returned7d = ((retention7dRaw as { count: number }[]) || [])[0]?.count ?? 0;
    const returned30d = ((retention30dRaw as { count: number }[]) || [])[0]?.count ?? 0;

    const totalUsersCount = await prisma.user.count();
    // Exclui usuários de teste (família/cortesia) das métricas de assinatura.
    const activeSubscribersCount = await prisma.user.count({ where: { planStatus: "active", isTestUser: false } });

    // Subscription breakdown by planStatus
    const planBreakdownRaw = await prisma.user.groupBy({ by: ["planStatus"], _count: true, where: { isTestUser: false } });
    const planBreakdown: Record<string, number> = {};
    for (const row of planBreakdownRaw) {
      planBreakdown[row.planStatus || "none"] = row._count;
    }
    const canceledRenewalCount = await prisma.user.count({ where: { canceledRenewal: true, planStatus: "active", isTestUser: false } });

    // ─── V2: Daily registrations (user growth) ───
    const dailyRegistrations = ((dailyRegistrationsRaw as { date: Date; count: number }[]) || []).map((row) => ({
      date: row.date instanceof Date ? row.date.toISOString().split("T")[0] : String(row.date),
      count: Number(row.count) || 0,
    }));

    // ─── V2: Activity feed — merge & sort ───
    type FeedItem = { type: string; createdAt: Date; userName: string | null; email: string; detail: string; icon: string };
    const allFeedItems = [
      ...((recentCompletionsRaw as FeedItem[]) || []),
      ...((recentTransactionsRaw as FeedItem[]) || []),
      ...((recentCheckInsRaw as FeedItem[]) || []),
      ...((recentTasksRaw as FeedItem[]) || []),
    ]
      .filter((item) => item.createdAt)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 20)
      .map((item) => ({
        type: item.type,
        createdAt: new Date(item.createdAt).toISOString(),
        userName: item.userName,
        email: item.email,
        detail: item.detail || "",
        icon: item.icon || "",
      }));

    // ─── V2: Churn risk ───
    const churnRisk = ((churnRiskRaw as { id: string; name: string | null; email: string; lastSeenAt: Date; level: number; streak: number }[]) || []).map((row) => ({
      id: row.id, name: row.name, email: row.email,
      lastSeenAt: new Date(row.lastSeenAt).toISOString(),
      level: Number(row.level), streak: Number(row.streak),
    }));

    // ─── V2: Week-over-week ───
    const compThisWeek = ((completionsThisWeekRaw as { count: number }[]) || [])[0]?.count ?? 0;
    const compLastWeek = ((completionsLastWeekRaw as { count: number }[]) || [])[0]?.count ?? 0;

    const wow = {
      completions: { current: Number(compThisWeek), previous: Number(compLastWeek) },
      activeUsers: { current: activeThisWeek, previous: activeLastWeek },
      registrations: { current: registeredThisWeek, previous: registeredLastWeek },
    };

    // ─── V2: Usage depth ───
    const avgHabitsPerUser = ((usageDepthHabitsRaw as { avg: number | null }[]) || [])[0]?.avg ?? 0;
    const avgCompletionsPerUser = ((usageDepthCompletionsRaw as { avg: number | null }[]) || [])[0]?.avg ?? 0;
    const avgTransactionsPerUser = ((usageDepthTransactionsRaw as { avg: number | null }[]) || [])[0]?.avg ?? 0;

    const usageDepth = {
      avgHabitsPerUser: Number(avgHabitsPerUser) || 0,
      avgCompletionsPerUserMonth: Number(avgCompletionsPerUser) || 0,
      avgTransactionsPerUser: Number(avgTransactionsPerUser) || 0,
      totalMeals: totalMealsUsers,
      totalWaterEntries: totalWaterEntries,
      totalCompletionsMonth: Number(((totalCompletionsMonth as { count: number }[]) || [])[0]?.count ?? 0),
    };

    // ─── V2: Heatmap ───
    const heatmap = ((heatmapRaw as { dow: number; hour: number; count: number }[]) || []).map((row) => ({
      dow: Number(row.dow), hour: Number(row.hour), count: Number(row.count),
    }));

    // ─── V2: Per-user detail (for expanded rows) ───
    const userIds = usersPage.map((u) => u.id);
    const [userHabitCounts, userCompletionCounts, userTransactionCounts, userModules] = await Promise.all([
      prisma.habit.groupBy({ by: ["userId"], where: { userId: { in: userIds } }, _count: { id: true } }),
      prisma.$queryRaw`
        SELECT "userId", COUNT(*)::int as count FROM "Completion"
        WHERE "userId" = ANY(${userIds}) AND date >= ${startOfMonthStr}
        GROUP BY "userId"
      ` as Promise<{ userId: string; count: number }[]>,
      prisma.transaction.groupBy({ by: ["userId"], where: { userId: { in: userIds } }, _count: { id: true } }),
      prisma.$queryRaw`
        SELECT u.id as "userId",
          (EXISTS(SELECT 1 FROM "Habit" h WHERE h."userId" = u.id))::bool as has_habits,
          (EXISTS(SELECT 1 FROM "Transaction" t WHERE t."userId" = u.id))::bool as has_finance,
          (EXISTS(SELECT 1 FROM "Meal" m WHERE m."userId" = u.id))::bool as has_meals,
          (EXISTS(SELECT 1 FROM "Task" tk WHERE tk."userId" = u.id))::bool as has_tasks,
          (EXISTS(SELECT 1 FROM "WaterIntake" w WHERE w."userId" = u.id))::bool as has_water,
          (EXISTS(SELECT 1 FROM "Reminder" r WHERE r."userId" = u.id))::bool as has_reminders
        FROM "User" u WHERE u.id = ANY(${userIds})
      ` as Promise<{ userId: string; has_habits: boolean; has_finance: boolean; has_meals: boolean; has_tasks: boolean; has_water: boolean; has_reminders: boolean }[]>,
    ]);

    // Build per-user detail maps
    const habitCountMap = new Map<string, number>();
    for (const r of userHabitCounts) habitCountMap.set(r.userId, r._count.id);

    const completionCountMap = new Map<string, number>();
    for (const r of (userCompletionCounts as { userId: string; count: number }[])) {
      completionCountMap.set(r.userId, Number(r.count));
    }

    const transactionCountMap = new Map<string, number>();
    for (const r of userTransactionCounts) transactionCountMap.set(r.userId, r._count.id);

    const modulesMap = new Map<string, string[]>();
    for (const r of (userModules as { userId: string; has_habits: boolean; has_finance: boolean; has_meals: boolean; has_tasks: boolean; has_water: boolean; has_reminders: boolean }[])) {
      const mods: string[] = [];
      if (r.has_habits) mods.push("habits");
      if (r.has_finance) mods.push("finance");
      if (r.has_meals) mods.push("meals");
      if (r.has_tasks) mods.push("tasks");
      if (r.has_water) mods.push("water");
      if (r.has_reminders) mods.push("reminders");
      modulesMap.set(r.userId, mods);
    }

    const responseData = {
      users: usersPage.map((u) => ({
        ...u,
        aiUsage: usageByUser.get(u.id) || {},
        habitCount: habitCountMap.get(u.id) ?? 0,
        completionsMonth: completionCountMap.get(u.id) ?? 0,
        transactionCount: transactionCountMap.get(u.id) ?? 0,
        modules: modulesMap.get(u.id) || [],
      })),
      totalUsers, activeSubscribersCount, planBreakdown, canceledRenewalCount, page, perPage,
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
      activeToday, active7d, active30d, dailyCosts,
      pluggyStats: {
        total: pluggyTotalUsers,
        totalItems: Object.values(pluggyStatusMap).reduce((a, b) => a + b, 0),
        byStatus: pluggyStatusMap,
        lastSync: pluggyLastSync?.lastSyncAt?.toISOString() || null,
      },
      abuseFlags, recentLogs,
      totalHabits, completionsToday,
      featureAdoption: {
        total: totalUsersCount,
        habits: Number(adoption.habits),
        transactions: Number(adoption.transactions),
        meals: Number(adoption.meals),
        tasks: Number(adoption.tasks),
        water: Number(adoption.water),
        reminders: Number(adoption.reminders),
        pomodoro: Number(adoption.pomodoro),
        openFinance: pluggyTotalUsers,
      },
      habitCategories: habitCategories.map((h) => ({ category: h.category, count: h._count.id })),
      dailyCompletions, topEngaged, levelDistribution: levelDist,
      financeSummary: {
        totalTransactions: transactionCount, avgAmount: transactionAvg._avg.amount ?? 0,
        topCategories: ((topCategoriesRaw as { name: string; emoji: string; count: number }[]) || []).map((r) => ({
          name: r.name, emoji: r.emoji, count: Number(r.count),
        })),
      },
      retention: { registered7d, registered30d, returned7d: Number(returned7d), returned30d: Number(returned30d) },
      dailyRegistrations,
      activityFeed: allFeedItems,
      churnRisk,
      wow,
      usageDepth,
      heatmap,
    };

    // Cache default view (no search, page 1) for 60s to avoid re-running 57 queries
    if (!search && page === 1) setCachedStats(responseData);

    return NextResponse.json(responseData);
  } catch (error) {
    console.error("[Admin Stats] Error:", error);
    return NextResponse.json({ error: "Failed to fetch admin stats" }, { status: 500 });
  }
}
