import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

// POST — get max weight for a list of exercise IDs
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    const body = await request.json();
    const { exerciseIds } = body as { exerciseIds: string[] };

    if (!exerciseIds?.length) {
      return NextResponse.json({ prs: [] });
    }

    // Get max weight per exercise from completed sets
    const results = await prisma.workoutSet.groupBy({
      by: ["exerciseId"],
      where: {
        session: { userId, status: "completed" },
        exerciseId: { in: exerciseIds },
        weightKg: { not: null },
        isWarmup: false,
      },
      _max: { weightKg: true },
    });

    const prs = results
      .filter((r) => r.exerciseId && r._max.weightKg != null)
      .map((r) => ({
        exerciseId: r.exerciseId!,
        maxWeightKg: r._max.weightKg!,
      }));

    return NextResponse.json({ prs });
  } catch (error) {
    console.error("[Training] Error fetching PRs:", error);
    return NextResponse.json({ error: "Failed to fetch PRs" }, { status: 500 });
  }
}
