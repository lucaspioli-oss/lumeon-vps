import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

// PATCH — swap an exercise in an active workout session
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id: sessionId } = await params;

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

    // Verify session belongs to user and is active
    const workoutSession = await prisma.workoutSession.findFirst({
      where: { id: sessionId, userId, status: "active" },
    });
    if (!workoutSession) {
      return NextResponse.json({ error: "Session not found or not active" }, { status: 404 });
    }

    // Verify the new exercise exists
    const newExercise = await prisma.exercise.findUnique({
      where: { id: newExerciseId },
      select: { id: true, name: true, muscleGroup: true },
    });
    if (!newExercise) {
      return NextResponse.json({ error: "Exercise not found" }, { status: 404 });
    }

    // Update any existing sets for this workoutExerciseId in this session
    // to point to the new exercise (so history is correct)
    await prisma.workoutSet.updateMany({
      where: {
        sessionId,
        workoutExerciseId,
      },
      data: {
        exerciseId: newExerciseId,
        exerciseName: newExercise.name,
      },
    });

    return NextResponse.json({
      ok: true,
      exerciseId: newExercise.id,
      exerciseName: newExercise.name,
      muscleGroup: newExercise.muscleGroup,
    });
  } catch (error) {
    console.error("[Training] Error swapping exercise in session:", error);
    return NextResponse.json({ error: "Failed to swap exercise" }, { status: 500 });
  }
}
