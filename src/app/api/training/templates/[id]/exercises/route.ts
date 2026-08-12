import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

// POST — bulk replace exercises in template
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

    const existing = await prisma.workoutTemplate.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await request.json();
    const { exercises } = body;

    if (!exercises || !Array.isArray(exercises) || exercises.length === 0) {
      return NextResponse.json({ error: "Adicione pelo menos um exercicio" }, { status: 400 });
    }

    // Delete existing exercises and create new ones in a transaction
    await prisma.$transaction([
      prisma.workoutExercise.deleteMany({
        where: { templateId: id },
      }),
      ...exercises.map((ex: {
        exerciseId: string;
        position: number;
        targetSets?: number;
        targetReps?: string;
        targetRestSec?: number;
        notes?: string;
        supersetGroup?: string;
      }) =>
        prisma.workoutExercise.create({
          data: {
            templateId: id,
            exerciseId: ex.exerciseId,
            position: ex.position ?? 0,
            targetSets: ex.targetSets ?? 3,
            targetReps: String(ex.targetReps ?? "12"),
            targetRestSec: ex.targetRestSec ?? 60,
            notes: ex.notes || null,
            supersetGroup: ex.supersetGroup || null,
          },
        })
      ),
    ]);

    // Fetch updated exercises
    const updatedExercises = await prisma.workoutExercise.findMany({
      where: { templateId: id },
      include: { exercise: true },
      orderBy: { position: "asc" },
    });

    return NextResponse.json(updatedExercises);
  } catch (error) {
    console.error("[Training] Error replacing exercises:", error);
    return NextResponse.json({ error: "Failed to update exercises" }, { status: 500 });
  }
}
