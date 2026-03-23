import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// POST — search exercise catalog (for substitution lookup)
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const body = await request.json();
    const { query, muscleGroup, limit: rawLimit, exerciseNames } = body as {
      query?: string;
      muscleGroup?: string;
      limit?: number;
      exerciseNames?: string[];
    };

    const limit = Math.min(20, Math.max(1, rawLimit ?? 10));

    // Mode 1: Find exercises by exact names (for substitution suggestions)
    if (exerciseNames && Array.isArray(exerciseNames) && exerciseNames.length > 0) {
      const exercises = await prisma.exercise.findMany({
        where: {
          name: { in: exerciseNames },
          OR: [
            { isGlobal: true },
            { isGlobal: false, createdByUserId: userId },
          ],
        },
        take: limit,
        orderBy: { name: "asc" },
      });
      return NextResponse.json({ exercises });
    }

    // Mode 2: Search by query string
    if (!query || typeof query !== "string" || query.trim().length === 0) {
      return NextResponse.json({ exercises: [] });
    }

    const normalizedQuery = query
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

    const where: Record<string, unknown> = {
      nameNormalized: { contains: normalizedQuery },
      OR: [
        { isGlobal: true },
        { isGlobal: false, createdByUserId: userId },
      ],
    };

    if (muscleGroup && typeof muscleGroup === "string") {
      where.muscleGroup = muscleGroup;
    }

    const exercises = await prisma.exercise.findMany({
      where,
      take: limit,
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ exercises });
  } catch (error) {
    console.error("[Training] Error searching exercises:", error);
    return NextResponse.json({ error: "Failed to search exercises" }, { status: 500 });
  }
}
