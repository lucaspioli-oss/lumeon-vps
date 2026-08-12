import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();

    // Batch reorder: { items: [{ id, position }] }
    if (body.items && Array.isArray(body.items)) {
      await prisma.$transaction(
        body.items.map((item: { id: string; position: number }) =>
          prisma.task.update({
            where: { id: item.id, userId: session.user.id },
            data: { position: item.position },
          })
        )
      );
      return NextResponse.json({ success: true });
    }

    // Single-item reorder (retrocompatível): { taskId, newDate, newPosition }
    const { taskId, newDate, newPosition } = body;

    const task = await prisma.task.findFirst({
      where: { id: taskId, userId: session.user.id },
    });

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    await prisma.task.update({
      where: { id: taskId },
      data: {
        date: newDate,
        position: newPosition,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error reordering task:", error);
    return NextResponse.json({ error: "Failed to reorder task" }, { status: 500 });
  }
}
