import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const { sessionId, page, events, duration } = await request.json();

    if (!sessionId || !Array.isArray(events)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    await prisma.lpSessionReplay.upsert({
      where: { sessionId: String(sessionId).slice(0, 64) },
      create: {
        sessionId: String(sessionId).slice(0, 64),
        page: String(page || "lp12").slice(0, 32),
        events: JSON.stringify(events).slice(0, 500000),
        duration: Number(duration) || 0,
      },
      update: {
        events: JSON.stringify(events).slice(0, 500000),
        duration: Number(duration) || 0,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[lp-replay] Error:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
