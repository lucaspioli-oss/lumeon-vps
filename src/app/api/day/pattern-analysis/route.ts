import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

/**
 * Analisa padrões de check-in/check-out do usuário nos últimos 14 dias.
 * Se o padrão real diverge >1h do horário configurado, sugere atualização.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    const [recentDays, settings] = await Promise.all([
      prisma.day.findMany({
        where: {
          userId,
          checkInAt: { not: null },
          checkOutAt: { not: null },
          status: "completed",
        },
        orderBy: { date: "desc" },
        take: 14,
        select: { checkInAt: true, checkOutAt: true },
      }),
      prisma.settings.findUnique({
        where: { userId },
        select: { checkInTime: true, checkOutTime: true },
      }),
    ]);

    // Precisa de pelo menos 5 dias com dados completos
    if (recentDays.length < 5) {
      return NextResponse.json({ hasSuggestion: false, reason: "insufficient_data" });
    }

    const configuredCheckIn = settings?.checkInTime ?? "06:00";
    const configuredCheckOut = settings?.checkOutTime ?? "22:00";

    // Calcular média de check-in e check-out em minutos desde meia-noite
    let totalCheckInMinutes = 0;
    let totalCheckOutMinutes = 0;

    for (const day of recentDays) {
      const checkIn = day.checkInAt!;
      totalCheckInMinutes += checkIn.getHours() * 60 + checkIn.getMinutes();

      const checkOut = day.checkOutAt!;
      totalCheckOutMinutes += checkOut.getHours() * 60 + checkOut.getMinutes();
    }

    const avgCheckInMinutes = Math.round(totalCheckInMinutes / recentDays.length);
    const avgCheckOutMinutes = Math.round(totalCheckOutMinutes / recentDays.length);

    // Converter para HH:MM
    const avgCheckIn = `${String(Math.floor(avgCheckInMinutes / 60)).padStart(2, "0")}:${String(avgCheckInMinutes % 60).padStart(2, "0")}`;
    const avgCheckOut = `${String(Math.floor(avgCheckOutMinutes / 60)).padStart(2, "0")}:${String(avgCheckOutMinutes % 60).padStart(2, "0")}`;

    // Calcular desvio em minutos
    const configCheckInMinutes = parseTimeToMinutes(configuredCheckIn);
    const configCheckOutMinutes = parseTimeToMinutes(configuredCheckOut);

    const checkInDiff = Math.abs(avgCheckInMinutes - configCheckInMinutes);
    const checkOutDiff = Math.abs(avgCheckOutMinutes - configCheckOutMinutes);

    // Sugere mudança se desvio > 60 minutos em qualquer um
    const hasSuggestion = checkInDiff > 60 || checkOutDiff > 60;

    return NextResponse.json({
      hasSuggestion,
      daysAnalyzed: recentDays.length,
      configured: {
        checkIn: configuredCheckIn,
        checkOut: configuredCheckOut,
      },
      actual: {
        checkIn: avgCheckIn,
        checkOut: avgCheckOut,
      },
      suggestedCheckIn: checkInDiff > 60 ? avgCheckIn : configuredCheckIn,
      suggestedCheckOut: checkOutDiff > 60 ? avgCheckOut : configuredCheckOut,
    });
  } catch (error) {
    console.error("Error analyzing day patterns:", error);
    return NextResponse.json({ error: "Failed to analyze patterns" }, { status: 500 });
  }
}

function parseTimeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
