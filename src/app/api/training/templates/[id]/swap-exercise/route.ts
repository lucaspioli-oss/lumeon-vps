import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

// PATCH — permanently swap an exercise in a template
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id: templateId } = await params;

    const body = await request.json();
    const { workoutExerciseId, newExerciseId } = body as {
      workoutExerciseId: string;
      newExerciseId: string;
    };

    if (!workoutExerciseId || !newExerciseId) {
      return NextResponse.json(
        { error: "workoutExerciseId and newExerciseId are required" },
        { status: 400 }
      );
    }

    // Verify template belongs to user
    const template = await prisma.workoutTemplate.findFirst({
      where: { id: templateId, userId },
    });
    if (!template) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    // Verify the workout exercise belongs to this template
    const workoutExercise = await prisma.workoutExercise.findFirst({
      where: { id: workoutExerciseId, templateId },
    });
    if (!workoutExercise) {
      return NextResponse.json({ error: "Exercise not found in template" }, { status: 404 });
    }

    // Verify the new exercise exists
    const newExercise = await prisma.exercise.findUnique({
      where: { id: newExerciseId },
      select: { id: true, name: true, muscleGroup: true },
    });
    if (!newExercise) {
      return NextResponse.json({ error: "New exercise not found" }, { status: 404 });
    }

    // Update the workout exercise to point to the new exercise
    // Clear substitutions since the exercise changed
    const updated = await prisma.workoutExercise.update({
      where: { id: workoutExerciseId },
      data: {
        exerciseId: newExerciseId,
        substitutions: Prisma.JsonNull,
      },
      include: { exercise: true },
    });

    return NextResponse.json({
      ok: true,
      workoutExercise: updated,
    });
  } catch (error) {
    console.error("[Training] Error swapping template exercise:", error);
    return NextResponse.json({ error: "Failed to swap exercise" }, { status: 500 });
  }
}
