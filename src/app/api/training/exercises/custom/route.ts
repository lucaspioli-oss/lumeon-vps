import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// POST — create user-custom exercise
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const body = await request.json();
    const { name, muscleGroup, equipment, category } = body;

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json({ error: "Nome do exercicio obrigatorio" }, { status: 400 });
    }
    if (!muscleGroup || typeof muscleGroup !== "string" || muscleGroup.trim().length === 0) {
      return NextResponse.json({ error: "Grupo muscular obrigatorio" }, { status: 400 });
    }

    // Normalize: NFD decompose, strip accents, lowercase
    const nameNormalized = name
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    const exercise = await prisma.exercise.create({
      data: {
        name: name.trim(),
        nameNormalized,
        muscleGroup: muscleGroup.trim(),
        equipment: equipment?.trim() || "nenhum",
        category: category?.trim() || "musculacao",
        isGlobal: false,
        createdByUserId: userId,
      },
    });

    return NextResponse.json(exercise);
  } catch (error) {
    console.error("[Training] Error creating custom exercise:", error);
    return NextResponse.json({ error: "Failed to create exercise" }, { status: 500 });
  }
}
