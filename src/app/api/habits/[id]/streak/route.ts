import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getTodayString, formatDate } from "@/lib/utils";
import { auth } from "@/lib/auth";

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

    const completions = await prisma.completion.findMany({
      where: { habitId: id, userId: session.user.id },
      orderBy: { date: "desc" },
    });

    if (completions.length === 0) {
      return NextResponse.json({ streak: 0 });
    }

    let streak = 0;
    let currentDate = new Date();
    const today = getTodayString();

    if (completions[0].date !== today) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      if (completions[0].date !== formatDate(yesterday)) {
        return NextResponse.json({ streak: 0 });
      }
      currentDate = yesterday;
    }

    for (const completion of completions) {
      const expectedDate = formatDate(currentDate);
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
