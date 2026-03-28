import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerDate } from "@/lib/server-date";
import { getCheckInMessage } from "@/lib/time-messages";
import { touchLastSeen } from "@/lib/last-seen";
import { checkBadges } from "@/lib/badges";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    touchLastSeen(session.user.id);

    // Guard: rejeita check-in se já há um dia ativo (qualquer data)
    const anyActive = await prisma.day.findFirst({
      where: { userId: session.user.id, status: "active" },
    });
    if (anyActive) {
      return NextResponse.json(
        { error: "Faça check-out do dia atual primeiro" },
        { status: 409 }
      );
    }

    // SEGURANÇA: Ignora data do cliente, usa data do servidor
    const date = getServerDate();

    const existing = await prisma.day.findFirst({
      where: { date, userId: session.user.id }
    });

    let day;
    if (existing) {
      day = await prisma.day.update({
        where: { id: existing.id },
        data: {
          checkInAt: new Date(),
          status: "active",
        },
      });
    } else {
      day = await prisma.day.create({
        data: {
          date,
          userId: session.user.id,
          checkInAt: new Date(),
          status: "active",
        },
      });
    }

    // Gera mensagem IA baseada no horário configurado vs horário real
    const [settings, stats] = await Promise.all([
      prisma.settings.findUnique({ where: { userId: session.user.id } }),
      prisma.userStats.findFirst({ where: { userId: session.user.id } }),
    ]);
    const checkInTime = settings?.checkInTime || "06:00";
    const now = new Date();
    const [timeMessage, newBadges] = await Promise.all([
      getCheckInMessage(now, checkInTime, {
        streak: stats?.globalStreak ?? 0,
        level: stats?.level ?? 1,
        title: stats?.title ?? "Iniciante",
      }),
      checkBadges(session.user.id, "checkin"),
    ]);

    return NextResponse.json({ ...day, timeMessage, newBadges: newBadges.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })) });
  } catch (error) {
    return NextResponse.json({ error: "Failed to check in" }, { status: 500 });
  }
}
