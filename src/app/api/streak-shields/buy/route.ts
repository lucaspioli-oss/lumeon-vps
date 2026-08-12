import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS, SHIELD_WEEKLY_LIMIT } from "@/lib/constants";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { requireActivePlan } from "@/lib/require-plan";

function getISOWeek(date: Date): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4);
  const weekNum = 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
  return `${d.getFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const cost = REWARDS.STREAK_SHIELD.coins;

    const stats = await prisma.userStats.findUnique({
      where: { userId: session.user.id },
    });

    if (!stats) {
      return NextResponse.json({ error: "Stats not found" }, { status: 404 });
    }

    if (stats.totalCoins < cost) {
      return NextResponse.json(
        { error: "Moedas insuficientes", required: cost, available: stats.totalCoins },
        { status: 400 }
      );
    }

    // Verifica limite semanal
    const currentWeek = getISOWeek(new Date());
    const boughtThisWeek = stats.shieldWeekStart === currentWeek ? stats.shieldsBoughtThisWeek : 0;

    if (boughtThisWeek >= SHIELD_WEEKLY_LIMIT) {
      return NextResponse.json(
        { error: "Limite semanal atingido", limit: SHIELD_WEEKLY_LIMIT, bought: boughtThisWeek },
        { status: 400 }
      );
    }

    const updated = await prisma.userStats.update({
      where: { userId: session.user.id },
      data: {
        totalCoins: { decrement: cost },
        streakShields: { increment: 1 },
        shieldsBoughtThisWeek: boughtThisWeek + 1,
        shieldWeekStart: currentWeek,
      },
    });

    logAudit({ userId: session.user.id, action: "shield_buy", amount: -cost, field: "totalCoins", before: stats.totalCoins, after: stats.totalCoins - cost, source: "shield_buy", detail: `Shield comprado (-${cost} coins)`, snapshot: true }).catch(() => {});

    const newBadges = await checkBadges(session.user.id, "shield", { shieldJustBought: true });

    return NextResponse.json({
      streakShields: updated.streakShields,
      totalCoins: updated.totalCoins,
      boughtThisWeek: boughtThisWeek + 1,
      weeklyLimit: SHIELD_WEEKLY_LIMIT,
      newBadges: newBadges.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("Error buying streak shield:", error);
    return NextResponse.json({ error: "Failed to buy streak shield" }, { status: 500 });
  }
}
