import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";
import { requireActivePlan } from "@/lib/require-plan";

// GET — fetch session history
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const days = parseInt(request.nextUrl.searchParams.get("days") || "7");
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);
    const startDateStr = startDate.toISOString().split("T")[0];

    const sessions = await prisma.workSession.findMany({
      where: {
        userId: session.user.id,
        date: { gte: startDateStr },
      },
      orderBy: { startedAt: "desc" },
    });

    // Build daily summary
    const dailyMap = new Map<string, { totalWork: number; totalRest: number; sessions: number }>();
    for (const s of sessions) {
      const existing = dailyMap.get(s.date) || { totalWork: 0, totalRest: 0, sessions: 0 };
      existing.totalWork += s.workSeconds;
      existing.totalRest += s.restSeconds;
      existing.sessions += 1;
      dailyMap.set(s.date, existing);
    }

    const dailySummary = Array.from(dailyMap.entries())
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => b.date.localeCompare(a.date));

    return NextResponse.json({ sessions, dailySummary, today: getServerDate() });
  } catch (error) {
    console.error("Error fetching work sessions:", error);
    return NextResponse.json({ error: "Failed to fetch sessions" }, { status: 500 });
  }
}

// POST — create new session (start shift)
export async function POST() {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const date = getServerDate();

    const workSession = await prisma.workSession.create({
      data: {
        userId: session.user.id,
        date,
        startedAt: new Date(),
        status: "active",
      },
    });

    return NextResponse.json(workSession);
  } catch (error) {
    console.error("Error creating work session:", error);
    return NextResponse.json({ error: "Failed to create session" }, { status: 500 });
  }
}

// DELETE — delete a session
export async function DELETE(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const sessionId = request.nextUrl.searchParams.get("id");
    if (!sessionId) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }

    const existing = await prisma.workSession.findFirst({
      where: { id: sessionId, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    await prisma.workSession.delete({ where: { id: sessionId } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting work session:", error);
    return NextResponse.json({ error: "Failed to delete session" }, { status: 500 });
  }
}

// PUT — end session (end shift)
export async function PUT(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const { sessionId, workSeconds, restSeconds } = body;

    if (!sessionId) {
      return NextResponse.json({ error: "sessionId required" }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.workSession.findFirst({
      where: { id: sessionId, userId: session.user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const workSession = await prisma.workSession.update({
      where: { id: sessionId },
      data: {
        workSeconds: workSeconds ?? 0,
        restSeconds: restSeconds ?? 0,
        endedAt: new Date(),
        status: "completed",
      },
    });

    return NextResponse.json(workSession);
  } catch (error) {
    console.error("Error ending work session:", error);
    return NextResponse.json({ error: "Failed to end session" }, { status: 500 });
  }
}
