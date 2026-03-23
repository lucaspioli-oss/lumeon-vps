import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// GET — get exercise load history
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const { searchParams } = new URL(request.url);
    const exerciseId = searchParams.get("exerciseId");
    const limit = Math.min(20, Math.max(1, parseInt(searchParams.get("limit") || "3", 10)));

    if (!exerciseId) {
      return NextResponse.json({ error: "exerciseId obrigatorio" }, { status: 400 });
    }

    // Find the last N distinct session dates where this exercise was done
    const recentSets = await prisma.workoutSet.findMany({
      where: {
        exerciseId,
        session: {
          userId,
          status: "completed",
        },
      },
      select: {
        setNumber: true,
        reps: true,
        weightKg: true,
        session: {
          select: { date: true },
        },
      },
      orderBy: { completedAt: "desc" },
    });

    // Group by distinct session dates
    const dateMap = new Map<string, { setNumber: number; reps: number | null; weightKg: number | null }[]>();
    const orderedDates: string[] = [];

    for (const set of recentSets) {
      const date = set.session.date;
      if (!dateMap.has(date)) {
        if (orderedDates.length >= limit) break;
        dateMap.set(date, []);
        orderedDates.push(date);
      }
      dateMap.get(date)!.push({
        setNumber: set.setNumber,
        reps: set.reps,
        weightKg: set.weightKg,
      });
    }

    // Sort sets within each date by setNumber
    const history = orderedDates.map(date => ({
      date,
      sets: dateMap.get(date)!.sort((a, b) => a.setNumber - b.setNumber),
    }));

    return NextResponse.json({ history });
  } catch (error) {
    console.error("[Training] Error fetching history:", error);
    return NextResponse.json({ error: "Failed to load history" }, { status: 500 });
  }
}
