import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const habits = await prisma.habit.findMany({
      where: { userId: session.user.id },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json(
      habits.map((h) => ({
        ...h,
        weekdays: h.weekdays ? JSON.parse(h.weekdays) : null,
      }))
    );
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch habits" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();

    // Novo hábito vai pro final da lista
    const lastHabit = await prisma.habit.findFirst({
      where: { userId: session.user.id },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const nextPosition = (lastHabit?.position ?? -1) + 1;

    const category = body.category || "general";
    const time = body.time || null;

    // Remédios exigem horário
    if (category === "medicine" && !time) {
      return NextResponse.json(
        { error: "Horário é obrigatório para remédios" },
        { status: 400 }
      );
    }

    // Auto-calcular meta mensal baseado nos dias da semana
    const weekdays: number[] | null = body.weekdays && Array.isArray(body.weekdays) && body.weekdays.length < 7
      ? body.weekdays
      : null;
    const monthlyGoal = body.monthlyGoal
      || (weekdays ? Math.round(weekdays.length * 4.33) : 30);

    const habit = await prisma.habit.create({
      data: {
        name: body.name,
        icon: body.icon || "🎯",
        monthlyGoal,
        dailyFrequency: body.dailyFrequency || 1,
        category,
        time,
        weekdays: weekdays ? JSON.stringify(weekdays) : null,
        notes: body.notes || null,
        tag: body.tag || null,
        position: nextPosition,
        userId: session.user.id,
      },
    });

    return NextResponse.json({
      ...habit,
      weekdays: habit.weekdays ? JSON.parse(habit.weekdays) : null,
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to create habit" }, { status: 500 });
  }
}
