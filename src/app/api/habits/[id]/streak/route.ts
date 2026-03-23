import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getActiveDate } from "@/lib/server-date";
import { format } from "date-fns";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Buscar frequência do hábito
    const habit = await prisma.habit.findFirst({
      where: { id, userId: session.user.id },
      select: { dailyFrequency: true },
    });
    const freq = habit?.dailyFrequency ?? 1;

    const completions = await prisma.completion.findMany({
      where: { habitId: id, userId: session.user.id },
      orderBy: { date: "desc" },
    });

    // Filtrar apenas dias fully done (count >= freq)
    const fullyDone = completions.filter(c => (c.count ?? 1) >= freq);

    if (fullyDone.length === 0) {
      return NextResponse.json({ streak: 0 });
    }

    let streak = 0;
    const today = await getActiveDate(session.user.id);
    let currentDate = new Date(today + "T12:00:00");
    const yesterdayDate = new Date(today + "T12:00:00");
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = format(yesterdayDate, "yyyy-MM-dd");

    if (fullyDone[0].date !== today) {
      if (fullyDone[0].date !== yesterday) {
        return NextResponse.json({ streak: 0 });
      }
      currentDate.setDate(currentDate.getDate() - 1);
    }

    for (const completion of fullyDone) {
      const expectedDate = format(currentDate, "yyyy-MM-dd");
      if (completion.date === expectedDate) {
        streak++;
        currentDate.setDate(currentDate.getDate() - 1);
      } else {
        break;
      }
    }

    return NextResponse.json({ streak });
  } catch (error) {
    return NextResponse.json({ error: "Failed to calculate streak" }, { status: 500 });
  }
}
