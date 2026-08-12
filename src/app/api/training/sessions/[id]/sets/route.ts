import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

// POST — add set to session
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id } = await params;

    // Verify session belongs to user
    const workoutSession = await prisma.workoutSession.findFirst({
      where: { id, userId },
    });
    if (!workoutSession) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await request.json();
    const { workoutExerciseId, exerciseName, exerciseId, setNumber, reps, weightKg, durationSec, isWarmup, isDropset } = body;

    if (!exerciseName || typeof exerciseName !== "string") {
      return NextResponse.json({ error: "Nome do exercicio obrigatorio" }, { status: 400 });
    }
    if (setNumber === undefined || typeof setNumber !== "number") {
      return NextResponse.json({ error: "Numero da serie obrigatorio" }, { status: 400 });
    }

    const set = await prisma.workoutSet.create({
      data: {
        sessionId: id,
        workoutExerciseId: workoutExerciseId || null,
        exerciseName: exerciseName.trim(),
        exerciseId: exerciseId || null,
        setNumber,
        reps: reps ?? null,
        weightKg: weightKg ?? null,
        durationSec: durationSec ?? null,
        isWarmup: isWarmup ?? false,
        isDropset: isDropset ?? false,
      },
    });

    return NextResponse.json(set);
  } catch (error) {
    console.error("[Training] Error adding set:", error);
    return NextResponse.json({ error: "Failed to add set" }, { status: 500 });
  }
}

// PUT — update existing set
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id } = await params;

    // Verify session belongs to user
    const workoutSession = await prisma.workoutSession.findFirst({
      where: { id, userId },
    });
    if (!workoutSession) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await request.json();
    const { setId, reps, weightKg, durationSec, isWarmup, isDropset } = body;

    if (!setId || typeof setId !== "string") {
      return NextResponse.json({ error: "ID da serie obrigatorio" }, { status: 400 });
    }

    // Verify set belongs to this session
    const existingSet = await prisma.workoutSet.findFirst({
      where: { id: setId, sessionId: id },
    });
    if (!existingSet) {
      return NextResponse.json({ error: "Set not found" }, { status: 404 });
    }

    const updated = await prisma.workoutSet.update({
      where: { id: setId },
      data: {
        ...(reps !== undefined && { reps }),
        ...(weightKg !== undefined && { weightKg }),
        ...(durationSec !== undefined && { durationSec }),
        ...(isWarmup !== undefined && { isWarmup }),
        ...(isDropset !== undefined && { isDropset }),
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("[Training] Error updating set:", error);
    return NextResponse.json({ error: "Failed to update set" }, { status: 500 });
  }
}

// DELETE — remove set
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id } = await params;

    // Verify session belongs to user
    const workoutSession = await prisma.workoutSession.findFirst({
      where: { id, userId },
    });
    if (!workoutSession) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await request.json();
    const { setId } = body;

    if (!setId || typeof setId !== "string") {
      return NextResponse.json({ error: "ID da serie obrigatorio" }, { status: 400 });
    }

    // Verify set belongs to this session
    const existingSet = await prisma.workoutSet.findFirst({
      where: { id: setId, sessionId: id },
    });
    if (!existingSet) {
      return NextResponse.json({ error: "Set not found" }, { status: 404 });
    }

    await prisma.workoutSet.delete({
      where: { id: setId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Training] Error deleting set:", error);
    return NextResponse.json({ error: "Failed to delete set" }, { status: 500 });
  }
}
