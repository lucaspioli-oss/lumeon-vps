import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getActiveDate } from "@/lib/server-date";
import { touchLastSeen } from "@/lib/last-seen";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    touchLastSeen(session.user.id);

    // Usa dia lógico (active day ou data do calendário)
    const date = await getActiveDate(session.user.id);

    const day = await prisma.day.findFirst({
      where: { date, userId: session.user.id }
    });
    return NextResponse.json(day);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch day" }, { status: 500 });
  }
}
