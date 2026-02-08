import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";
import { getCheckInMessage } from "@/lib/time-messages";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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

    // Gera mensagem baseada no horário configurado vs horário real
    const settings = await prisma.settings.findUnique({
      where: { userId: session.user.id },
    });
    const checkInTime = settings?.checkInTime || "06:00";
    const now = new Date();
    const timeMessage = getCheckInMessage(now, checkInTime);

    return NextResponse.json({ ...day, timeMessage });
  } catch (error) {
    return NextResponse.json({ error: "Failed to check in" }, { status: 500 });
  }
}
