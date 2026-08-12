import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import {
  startServiceBroadcast,
  stopServiceBroadcast,
  getServiceBroadcastState,
  getPendingCount,
} from "@/lib/wa-service-broadcast";

export const dynamic = "force-dynamic";

// GET — status do broadcast + contagem de pendentes
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const state = getServiceBroadcastState();
    const pending = state.running ? null : await getPendingCount();
    return NextResponse.json({ ...state, pending });
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

// POST — { action: "start" | "stop" }
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { action } = await request.json();

    if (action === "start") {
      const result = startServiceBroadcast();
      if (!result.started) {
        const code = result.error === "whatsapp_not_connected" ? 400 : 409;
        return NextResponse.json({ error: result.error, ...getServiceBroadcastState() }, { status: code });
      }
      return NextResponse.json({ started: true, ...getServiceBroadcastState() });
    }

    if (action === "stop") {
      stopServiceBroadcast();
      return NextResponse.json({ stopping: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
