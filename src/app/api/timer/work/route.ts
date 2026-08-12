import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Read-only: do NOT write here. The GET is polled for cross-device
    // revalidation, and an upsert would bump updatedAt on every poll,
    // breaking the client's change-detection. The row is created on first PUT.
    const state = await prisma.workTimerState.findUnique({
      where: { userId: session.user.id },
    });

    if (!state) {
      return NextResponse.json({
        elapsed: 0,
        running: false,
        startedAt: null,
        mode: "idle",
        restElapsed: 0,
        restStartedAt: null,
        sessionId: null,
        updatedAt: null,
      });
    }

    return NextResponse.json({
      elapsed: state.elapsed,
      running: state.running,
      startedAt: state.startedAt ? Number(state.startedAt) : null,
      mode: state.mode,
      restElapsed: state.restElapsed,
      restStartedAt: state.restStartedAt ? Number(state.restStartedAt) : null,
      sessionId: state.sessionId,
      updatedAt: state.updatedAt.getTime(),
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch timer state" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const startedAt = body.startedAt != null ? BigInt(body.startedAt) : null;
    const restStartedAt = body.restStartedAt != null ? BigInt(body.restStartedAt) : null;

    const state = await prisma.workTimerState.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        elapsed: body.elapsed ?? 0,
        running: body.running ?? false,
        startedAt,
        mode: body.mode ?? "idle",
        restElapsed: body.restElapsed ?? 0,
        restStartedAt,
        sessionId: body.sessionId ?? null,
      },
      update: {
        elapsed: body.elapsed ?? 0,
        running: body.running ?? false,
        startedAt,
        mode: body.mode ?? "idle",
        restElapsed: body.restElapsed ?? 0,
        restStartedAt,
        sessionId: body.sessionId ?? null,
      },
    });

    return NextResponse.json({
      elapsed: state.elapsed,
      running: state.running,
      startedAt: state.startedAt ? Number(state.startedAt) : null,
      mode: state.mode,
      restElapsed: state.restElapsed,
      restStartedAt: state.restStartedAt ? Number(state.restStartedAt) : null,
      sessionId: state.sessionId,
      updatedAt: state.updatedAt.getTime(),
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to update timer state" }, { status: 500 });
  }
}
