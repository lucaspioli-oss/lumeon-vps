import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // SEGURANÇA: Usa data do servidor
    const date = getServerDate();

    const existing = await prisma.day.findFirst({
      where: { date, userId: session.user.id, status: "active" },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "No active check-in found for today" },
        { status: 404 }
      );
    }

    // Verifica se não tem completions hoje (hábitos marcados)
    const completionsToday = await prisma.completion.count({
      where: { userId: session.user.id, date },
    });

    if (completionsToday > 0) {
      return NextResponse.json(
        { error: "Cannot cancel check-in with completed habits. Uncheck habits first." },
        { status: 400 }
      );
    }

    const day = await prisma.day.update({
      where: { id: existing.id },
      data: {
        status: "pending",
        checkInAt: null,
      },
    });

    return NextResponse.json(day);
  } catch (error) {
    console.error("Error canceling check-in:", error);
    return NextResponse.json(
      { error: "Failed to cancel check-in" },
      { status: 500 }
    );
  }
}
