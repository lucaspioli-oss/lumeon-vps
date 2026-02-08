import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const habits = await prisma.habit.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(habits);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch habits" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const habit = await prisma.habit.create({
      data: {
        name: body.name,
        icon: body.icon || "🎯",
        monthlyGoal: body.monthlyGoal || 30,
        dailyFrequency: body.dailyFrequency || 1,
        category: body.category || "general",
        time: body.time || null,
        userId: session.user.id,
      },
    });
    return NextResponse.json(habit);
  } catch (error) {
    return NextResponse.json({ error: "Failed to create habit" }, { status: 500 });
  }
}
