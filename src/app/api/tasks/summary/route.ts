import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getTodayString } from "@/lib/utils";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date") || getTodayString();

    const tasks = await prisma.task.findMany({
      where: {
        userId: session.user.id,
        date,
      },
    });

    const totalToday = tasks.length;
    const completedToday = tasks.filter((t) => t.completed).length;
    const pendingToday = totalToday - completedToday;

    return NextResponse.json({
      totalToday,
      completedToday,
      pendingToday,
    });
  } catch (error) {
    console.error("Error fetching task summary:", error);
    return NextResponse.json({ error: "Failed to fetch summary" }, { status: 500 });
  }
}
