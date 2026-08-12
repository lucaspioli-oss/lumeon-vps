import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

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
    const habit = await prisma.habit.findFirst({ 
      where: { id, userId: session.user.id } 
    });
    if (!habit) {
      return NextResponse.json({ error: "Habit not found" }, { status: 404 });
    }
    return NextResponse.json(habit);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch habit" }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { id } = await params;
    const body = await request.json();
    
    const existing = await prisma.habit.findFirst({
      where: { id, userId: session.user.id }
    });
    if (!existing) {
      return NextResponse.json({ error: "Habit not found" }, { status: 404 });
    }

    const category = body.category !== undefined ? body.category : existing.category;
    const time = body.time !== undefined ? (body.time || null) : undefined;

    // Remédios exigem horário
    if (category === "medicine" && time === null) {
      return NextResponse.json(
        { error: "Horário é obrigatório para remédios" },
        { status: 400 }
      );
    }

    // Weekdays
    const weekdays = body.weekdays !== undefined
      ? (Array.isArray(body.weekdays) && body.weekdays.length < 7 ? JSON.stringify(body.weekdays) : null)
      : undefined;

    // Auto-calcular meta mensal se weekdays mudou e monthlyGoal não foi fornecido
    let monthlyGoal = body.monthlyGoal;
    if (body.weekdays !== undefined && !body.monthlyGoal) {
      const days = Array.isArray(body.weekdays) && body.weekdays.length < 7 ? body.weekdays : null;
      monthlyGoal = days ? Math.round(days.length * 4.33) : 30;
    }

    const habit = await prisma.habit.update({
      where: { id },
      data: {
        name: body.name,
        icon: body.icon,
        monthlyGoal,
        dailyFrequency: body.dailyFrequency !== undefined ? body.dailyFrequency : undefined,
        category: body.category !== undefined ? body.category : undefined,
        time,
        weekdays,
        notes: body.notes !== undefined ? (body.notes || null) : undefined,
        tag: body.tag !== undefined ? (body.tag || null) : undefined,
      },
    });

    return NextResponse.json({
      ...habit,
      weekdays: habit.weekdays ? JSON.parse(habit.weekdays) : null,
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to update habit" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { id } = await params;
    
    const existing = await prisma.habit.findFirst({
      where: { id, userId: session.user.id }
    });
    if (!existing) {
      return NextResponse.json({ error: "Habit not found" }, { status: 404 });
    }

    await prisma.habit.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Failed to delete habit" }, { status: 500 });
  }
}
