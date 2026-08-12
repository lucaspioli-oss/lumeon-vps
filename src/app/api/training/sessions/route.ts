import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

// GET — list user's sessions
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const status = searchParams.get("status");

    const where: Record<string, unknown> = { userId };

    if (date) {
      where.date = date;
    }
    if (status && ["active", "completed", "abandoned"].includes(status)) {
      where.status = status;
    }

    const limitParam = parseInt(searchParams.get("limit") || "0", 10);
    const take = limitParam > 0 ? Math.min(limitParam, 100) : undefined;

    const sessions = await prisma.workoutSession.findMany({
      where,
      include: {
        sets: {
          orderBy: [{ exerciseName: "asc" }, { setNumber: "asc" }],
        },
      },
      orderBy: { startedAt: "desc" },
      ...(take ? { take } : {}),
    });

    return NextResponse.json({ sessions });
  } catch (error) {
    console.error("[Training] Error fetching sessions:", error);
    return NextResponse.json({ error: "Failed to load sessions" }, { status: 500 });
  }
}

// POST — start new workout session
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    const body = await request.json();
    const { templateId, templateName } = body;

    const now = new Date();
    const date = now.toISOString().split("T")[0];

    // If templateId provided, fetch template name
    let resolvedTemplateName = templateName || null;
    if (templateId && !resolvedTemplateName) {
      const template = await prisma.workoutTemplate.findFirst({
        where: { id: templateId, userId },
        select: { name: true },
      });
      resolvedTemplateName = template?.name || null;
    }

    const workoutSession = await prisma.workoutSession.create({
      data: {
        userId,
        templateId: templateId || null,
        templateName: resolvedTemplateName,
        date,
        startedAt: now,
        status: "active",
      },
      include: {
        sets: true,
      },
    });

    return NextResponse.json({ session: workoutSession });
  } catch (error) {
    console.error("[Training] Error creating session:", error);
    return NextResponse.json({ error: "Failed to start session" }, { status: 500 });
  }
}
