import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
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
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    
    const existing = await prisma.habit.findFirst({
      where: { id, userId: session.user.id }
    });
    if (!existing) {
      return NextResponse.json({ error: "Habit not found" }, { status: 404 });
    }

    const habit = await prisma.habit.update({
      where: { id },
      data: {
        name: body.name,
        icon: body.icon,
        monthlyGoal: body.monthlyGoal,
        dailyFrequency: body.dailyFrequency !== undefined ? body.dailyFrequency : undefined,
        category: body.category !== undefined ? body.category : undefined,
        time: body.time !== undefined ? (body.time || null) : undefined,
      },
    });
    return NextResponse.json(habit);
  } catch (error) {
    return NextResponse.json({ error: "Failed to update habit" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
