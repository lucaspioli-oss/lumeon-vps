import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const state = await prisma.workTimerState.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id },
      update: {},
    });

    return NextResponse.json({
      elapsed: state.elapsed,
      running: state.running,
      startedAt: state.startedAt ? Number(state.startedAt) : null,
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch timer state" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const startedAt = body.startedAt != null ? BigInt(body.startedAt) : null;

    const state = await prisma.workTimerState.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        elapsed: body.elapsed ?? 0,
        running: body.running ?? false,
        startedAt,
      },
      update: {
        elapsed: body.elapsed ?? 0,
        running: body.running ?? false,
        startedAt,
      },
    });

    return NextResponse.json({
      elapsed: state.elapsed,
      running: state.running,
      startedAt: state.startedAt ? Number(state.startedAt) : null,
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to update timer state" }, { status: 500 });
  }
}
