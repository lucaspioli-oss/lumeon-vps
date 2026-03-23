import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";

// ─── Types ───────────────────────────────────────────────────

interface LogAuditParams {
  userId: string;
  action: string;
  amount?: number;
  field?: string;
  before?: number;
  after?: number;
  source: string;
  detail?: string;
  snapshot?: boolean;
}

interface AnomalyFlag {
  userId: string;
  email: string;
  name: string | null;
  flags: string[];
}

interface RollbackResult {
  success: boolean;
  restoredFrom: Date;
  changes: string[];
}

// ─── logAudit — fire-and-forget audit logger ─────────────────

export async function logAudit(params: LogAuditParams): Promise<void> {
  try {
    let snapshotData: Record<string, unknown> | undefined;

    if (params.snapshot) {
      const stats = await prisma.userStats.findUnique({
        where: { userId: params.userId },
      });
      if (stats) {
        snapshotData = {
          totalXp: stats.totalXp,
          totalCoins: stats.totalCoins,
          globalStreak: stats.globalStreak,
          level: stats.level,
          title: stats.title,
          bestStreak: stats.bestStreak,
          perfectStreak: stats.perfectStreak,
          streakShields: stats.streakShields,
          shieldedDates: stats.shieldedDates,
          shieldsBoughtThisWeek: stats.shieldsBoughtThisWeek,
          shieldWeekStart: stats.shieldWeekStart,
        };
      }
    }

    await prisma.auditLog.create({
      data: {
        userId: params.userId,
        action: params.action,
        amount: params.amount ?? 0,
        field: params.field ?? null,
        before: params.before ?? null,
        after: params.after ?? null,
        source: params.source,
        detail: params.detail ?? null,
        snapshot: snapshotData ? (snapshotData as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
    });
  } catch (err) {
    console.error("[audit] Failed to log:", err);
  }
}

// ─── rollbackUser — restore UserStats from snapshot ──────────

export async function rollbackUser(
  userId: string,
  targetDate: Date
): Promise<RollbackResult> {
  // Find the most recent snapshot BEFORE targetDate
  const snapshotLog = await prisma.auditLog.findFirst({
    where: {
      userId,
      snapshot: { not: Prisma.JsonNull },
      createdAt: { lt: targetDate },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!snapshotLog || !snapshotLog.snapshot) {
    throw new Error("Nenhum snapshot encontrado antes da data especificada");
  }

  const snapshot = snapshotLog.snapshot as Record<string, unknown>;
  const changes: string[] = [];

  // Get current state for the rollback audit log
  const currentStats = await prisma.userStats.findUnique({
    where: { userId },
  });

  if (!currentStats) {
    throw new Error("UserStats não encontrado");
  }

  // Restore UserStats
  await prisma.userStats.update({
    where: { userId },
    data: {
      totalXp: (snapshot.totalXp as number) ?? 0,
      totalCoins: (snapshot.totalCoins as number) ?? 0,
      globalStreak: (snapshot.globalStreak as number) ?? 0,
      level: (snapshot.level as number) ?? 1,
      title: (snapshot.title as string) ?? "Iniciante",
      bestStreak: (snapshot.bestStreak as number) ?? 0,
      perfectStreak: (snapshot.perfectStreak as number) ?? 0,
      streakShields: (snapshot.streakShields as number) ?? 0,
      shieldedDates: (snapshot.shieldedDates as string) ?? "[]",
      shieldsBoughtThisWeek: (snapshot.shieldsBoughtThisWeek as number) ?? 0,
      shieldWeekStart: (snapshot.shieldWeekStart as string) ?? null,
    },
  });

  changes.push(
    `XP: ${currentStats.totalXp} → ${snapshot.totalXp}`,
    `Coins: ${currentStats.totalCoins} → ${snapshot.totalCoins}`,
    `Level: ${currentStats.level} → ${snapshot.level}`,
    `Streak: ${currentStats.globalStreak} → ${snapshot.globalStreak}`,
    `Shields: ${currentStats.streakShields} → ${snapshot.streakShields}`
  );

  // Remove badges earned after targetDate
  const badgesRemoved = await prisma.userBadge.deleteMany({
    where: {
      userId,
      unlockedAt: { gte: targetDate },
    },
  });
  if (badgesRemoved.count > 0) {
    changes.push(`Badges removidos: ${badgesRemoved.count}`);
  }

  // Remove room purchases after targetDate
  const roomsRemoved = await prisma.userRoomPurchase.deleteMany({
    where: {
      userId,
      purchasedAt: { gte: targetDate },
    },
  });
  if (roomsRemoved.count > 0) {
    changes.push(`Compras de quarto removidas: ${roomsRemoved.count}`);
  }

  // Remove character purchases after targetDate
  const charsRemoved = await prisma.userCharacterPurchase.deleteMany({
    where: {
      userId,
      purchasedAt: { gte: targetDate },
    },
  });
  if (charsRemoved.count > 0) {
    changes.push(`Compras de personagem removidas: ${charsRemoved.count}`);
  }

  // Log the rollback action itself
  await logAudit({
    userId,
    action: "admin_rollback",
    source: "admin",
    detail: `Rollback para ${snapshotLog.createdAt.toISOString()}. Mudanças: ${changes.join("; ")}`,
    snapshot: true,
  });

  return {
    success: true,
    restoredFrom: snapshotLog.createdAt,
    changes,
  };
}

// ─── rollbackAll — mass restore all users from snapshots ─────

interface MassRollbackResult {
  success: boolean;
  totalUsers: number;
  restored: number;
  skipped: number;
  errors: number;
  details: { userId: string; email: string; name: string | null; status: "restored" | "skipped" | "error"; reason?: string }[];
}

export async function rollbackAll(targetDate: Date): Promise<MassRollbackResult> {
  // Get all users that have stats
  const allStats = await prisma.userStats.findMany({
    include: { user: { select: { email: true, name: true } } },
  });

  const result: MassRollbackResult = {
    success: true,
    totalUsers: allStats.length,
    restored: 0,
    skipped: 0,
    errors: 0,
    details: [],
  };

  for (const stats of allStats) {
    try {
      // Find snapshot before targetDate for this user
      const snapshotLog = await prisma.auditLog.findFirst({
        where: {
          userId: stats.userId,
          snapshot: { not: Prisma.JsonNull },
          createdAt: { lt: targetDate },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!snapshotLog || !snapshotLog.snapshot) {
        result.skipped++;
        result.details.push({
          userId: stats.userId,
          email: stats.user.email,
          name: stats.user.name,
          status: "skipped",
          reason: "Sem snapshot antes da data",
        });
        continue;
      }

      // Check if anything changed after targetDate for this user
      const logsAfter = await prisma.auditLog.count({
        where: { userId: stats.userId, createdAt: { gte: targetDate } },
      });

      if (logsAfter === 0) {
        result.skipped++;
        result.details.push({
          userId: stats.userId,
          email: stats.user.email,
          name: stats.user.name,
          status: "skipped",
          reason: "Sem alterações após a data",
        });
        continue;
      }

      // Rollback this user
      await rollbackUser(stats.userId, targetDate);
      result.restored++;
      result.details.push({
        userId: stats.userId,
        email: stats.user.email,
        name: stats.user.name,
        status: "restored",
        reason: `${logsAfter} ações revertidas`,
      });
    } catch (err) {
      result.errors++;
      result.details.push({
        userId: stats.userId,
        email: stats.user.email,
        name: stats.user.name,
        status: "error",
        reason: err instanceof Error ? err.message : "Erro desconhecido",
      });
    }
  }

  return result;
}

// ─── detectAnomalies — flag suspicious changes ───────────────

export async function detectAnomalies(since?: Date): Promise<AnomalyFlag[]> {
  const cutoff = since ?? new Date(Date.now() - 24 * 60 * 60 * 1000); // last 24h

  const suspiciousLogs = await prisma.auditLog.findMany({
    where: {
      createdAt: { gte: cutoff },
      OR: [
        // XP gain > 100 in a single action
        { action: "xp_earn", amount: { gt: 100 } },
        // Coins gain > 50 in a single action
        { action: "coins_earn", amount: { gt: 50 } },
      ],
    },
    include: {
      user: { select: { email: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  // Group by user
  const userMap = new Map<string, AnomalyFlag>();

  for (const log of suspiciousLogs) {
    const existing = userMap.get(log.userId);
    const flag = `${log.action}: ${log.amount > 0 ? "+" : ""}${log.amount} (${log.source}) em ${log.createdAt.toISOString()}`;

    if (existing) {
      existing.flags.push(flag);
    } else {
      userMap.set(log.userId, {
        userId: log.userId,
        email: log.user.email,
        name: log.user.name,
        flags: [flag],
      });
    }
  }

  // Check for too many badges in a day
  const badgeCounts = await prisma.$queryRaw<
    { userId: string; cnt: bigint }[]
  >`
    SELECT "userId", COUNT(*) as cnt
    FROM "UserBadge"
    WHERE "unlockedAt" >= ${cutoff}
    GROUP BY "userId"
    HAVING COUNT(*) > 20
  `;

  for (const row of badgeCounts) {
    const user = await prisma.user.findUnique({
      where: { id: row.userId },
      select: { email: true, name: true },
    });
    const flag = `badges_bulk: ${Number(row.cnt)} badges desbloqueados desde ${cutoff.toISOString()}`;
    const existing = userMap.get(row.userId);
    if (existing) {
      existing.flags.push(flag);
    } else {
      userMap.set(row.userId, {
        userId: row.userId,
        email: user?.email ?? "unknown",
        name: user?.name ?? null,
        flags: [flag],
      });
    }
  }

  // Check for negative coin balances
  const negativeCoinUsers = await prisma.userStats.findMany({
    where: { totalCoins: { lt: 0 } },
    include: { user: { select: { email: true, name: true } } },
  });

  for (const stats of negativeCoinUsers) {
    const flag = `negative_coins: saldo ${stats.totalCoins} coins`;
    const existing = userMap.get(stats.userId);
    if (existing) {
      existing.flags.push(flag);
    } else {
      userMap.set(stats.userId, {
        userId: stats.userId,
        email: stats.user.email,
        name: stats.user.name,
        flags: [flag],
      });
    }
  }

  return Array.from(userMap.values());
}
