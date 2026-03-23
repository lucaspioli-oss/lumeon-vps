import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// GET — search exercise catalog
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const muscleGroup = searchParams.get("muscleGroup");
    const equipment = searchParams.get("equipment");
    const category = searchParams.get("category");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10)));
    const skip = (page - 1) * limit;

    // Normalize search query: NFD decompose, strip accents, lowercase
    const normalizedQuery = q
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    // Build where clause
    const where: Record<string, unknown> = {
      OR: [
        { isGlobal: true },
        { isGlobal: false, createdByUserId: userId },
      ],
    };

    if (normalizedQuery) {
      where.nameNormalized = { contains: normalizedQuery };
    }
    if (muscleGroup) {
      where.muscleGroup = muscleGroup;
    }
    if (equipment) {
      where.equipment = equipment;
    }
    if (category) {
      where.category = category;
    }

    const [exercises, total] = await Promise.all([
      prisma.exercise.findMany({
        where,
        orderBy: { name: "asc" },
        skip,
        take: limit,
      }),
      prisma.exercise.count({ where }),
    ]);

    return NextResponse.json({ exercises, total });
  } catch (error) {
    console.error("[Training] Error fetching exercises:", error);
    return NextResponse.json({ error: "Failed to load exercises" }, { status: 500 });
  }
}
