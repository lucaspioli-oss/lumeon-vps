import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { normalizeDueTime, normalizeRecurrence } from "@/lib/validations/reminders";
import { requireActivePlan } from "@/lib/require-plan";

// GET — lista lembretes ativos ou histórico
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const history = searchParams.get("history") === "true";

    if (history) {
      // Histórico: resolvidos + excluídos
      const reminders = await prisma.reminder.findMany({
        where: {
          userId: session.user.id,
          OR: [
            { resolved: true },
            { deletedAt: { not: null } },
          ],
        },
        orderBy: { updatedAt: "desc" },
      });
      return NextResponse.json(reminders);
    }

    // Ativos: não resolvidos e não excluídos
    const reminders = await prisma.reminder.findMany({
      where: {
        userId: session.user.id,
        resolved: false,
        deletedAt: null,
      },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    });

    return NextResponse.json(reminders);
  } catch (error) {
    return NextResponse.json({ error: "Failed to load reminders" }, { status: 500 });
  }
}

// POST — cria lembrete
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const { title, note, amount, dueDate, dueTime, recurrence, urgent } = body;

    if (!title || typeof title !== "string" || title.trim().length === 0) {
      return NextResponse.json({ error: "Titulo obrigatorio" }, { status: 400 });
    }

    // Validate dueDate format if provided
    let validDueDate: string | null = null;
    if (dueDate && typeof dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      validDueDate = dueDate;
    }

    const reminder = await prisma.reminder.create({
      data: {
        title: title.trim(),
        note: note?.trim() || null,
        amount: amount && Number(amount) > 0 ? Number(amount) : null,
        dueDate: validDueDate,
        dueTime: normalizeDueTime(dueTime, !!validDueDate),
        recurrence: normalizeRecurrence(recurrence, !!validDueDate),
        urgent: urgent === true,
        userId: session.user.id,
      },
    });

    return NextResponse.json(reminder);
  } catch (error) {
    return NextResponse.json({ error: "Failed to create reminder" }, { status: 500 });
  }
}
