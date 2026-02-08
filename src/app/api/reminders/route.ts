import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

// GET — lista lembretes ativos
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const reminders = await prisma.reminder.findMany({
      where: { userId: session.user.id, resolved: false },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(reminders);
  } catch (error) {
    return NextResponse.json({ error: "Failed to load reminders" }, { status: 500 });
  }
}

// POST — cria lembrete
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { title, note, amount } = body;

    if (!title || typeof title !== "string" || title.trim().length === 0) {
      return NextResponse.json({ error: "Titulo obrigatorio" }, { status: 400 });
    }

    const reminder = await prisma.reminder.create({
      data: {
        title: title.trim(),
        note: note?.trim() || null,
        amount: amount && Number(amount) > 0 ? Number(amount) : null,
        userId: session.user.id,
      },
    });

    return NextResponse.json(reminder);
  } catch (error) {
    return NextResponse.json({ error: "Failed to create reminder" }, { status: 500 });
  }
}
