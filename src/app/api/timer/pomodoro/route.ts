import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

function serialize(state: {
  phase: string;
  status: string;
  currentCycle: number;
  endTimestamp: bigint | null;
  pausedRemaining: number | null;
  completedToday: number;
  completedDate: string | null;
  workDuration: number;
  shortBreakDuration: number;
  longBreakDuration: number;
  cyclesBeforeLongBreak: number;
}) {
  return {
    phase: state.phase,
    status: state.status,
    currentCycle: state.currentCycle,
    endTimestamp: state.endTimestamp ? Number(state.endTimestamp) : null,
    pausedRemaining: state.pausedRemaining,
    completedToday: state.completedToday,
    completedDate: state.completedDate,
    workDuration: state.workDuration,
    shortBreakDuration: state.shortBreakDuration,
    longBreakDuration: state.longBreakDuration,
    cyclesBeforeLongBreak: state.cyclesBeforeLongBreak,
  };
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const state = await prisma.pomodoroState.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id },
      update: {},
    });

    return NextResponse.json(serialize(state));
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch pomodoro state" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const endTimestamp = body.endTimestamp != null ? BigInt(body.endTimestamp) : null;

    const data = {
      phase: body.phase ?? "work",
      status: body.status ?? "idle",
      currentCycle: body.currentCycle ?? 1,
      endTimestamp,
      pausedRemaining: body.pausedRemaining ?? null,
      completedToday: body.completedToday ?? 0,
      completedDate: body.completedDate ?? null,
      workDuration: body.workDuration ?? 25,
      shortBreakDuration: body.shortBreakDuration ?? 5,
      longBreakDuration: body.longBreakDuration ?? 15,
      cyclesBeforeLongBreak: body.cyclesBeforeLongBreak ?? 4,
    };

    const state = await prisma.pomodoroState.upsert({
      where: { userId: session.user.id },
      create: { userId: session.user.id, ...data },
      update: data,
    });

    return NextResponse.json(serialize(state));
  } catch (error) {
    return NextResponse.json({ error: "Failed to update pomodoro state" }, { status: 500 });
  }
}
