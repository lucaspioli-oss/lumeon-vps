import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; subtaskId: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { id, subtaskId } = await params;

    // Verificar que a task pertence ao user
    const task = await prisma.task.findFirst({
      where: { id, userId: session.user.id },
    });
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const subtask = await prisma.subtask.findFirst({
      where: { id: subtaskId, taskId: id },
    });
    if (!subtask) {
      return NextResponse.json({ error: "Subtask not found" }, { status: 404 });
    }

    const updated = await prisma.subtask.update({
      where: { id: subtaskId },
      data: { completed: !subtask.completed },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error toggling subtask:", error);
    return NextResponse.json({ error: "Failed to toggle subtask" }, { status: 500 });
  }
}
