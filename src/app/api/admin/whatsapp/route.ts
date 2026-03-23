import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import {
  connectWhatsApp,
  disconnectWhatsApp,
  getConnectionState,
  getLatestQR,
  getConnectedInfo,
} from "@/lib/whatsapp";

// GET - status + QR code
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const state = getConnectionState();
    const qr = getLatestQR();
    const info = getConnectedInfo();

    return NextResponse.json({
      state,
      qr,
      number: info.number,
      name: info.name,
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

// POST - connect / disconnect
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { action } = await request.json();

    if (action === "connect") {
      // Try reconnecting with existing session first (no QR needed)
      await connectWhatsApp(false);
      // Wait for connection or QR (poll up to 10s)
      let qr: string | null = null;
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 500));
        if (getConnectionState() === "open") break;
        qr = getLatestQR();
        if (qr) break;
      }
      const state = getConnectionState();
      const info = getConnectedInfo();
      return NextResponse.json({ state, qr: qr || getLatestQR(), number: info.number, name: info.name });
    }

    if (action === "reconnect") {
      // Force fresh connection — clears session and generates new QR
      await connectWhatsApp(true);
      let qr: string | null = null;
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 500));
        qr = getLatestQR();
        if (qr || getConnectionState() === "open") break;
      }
      const state = getConnectionState();
      const info = getConnectedInfo();
      return NextResponse.json({ state, qr: qr || getLatestQR(), number: info.number, name: info.name });
    }

    if (action === "disconnect") {
      await disconnectWhatsApp();
      return NextResponse.json({ state: "disconnected", qr: null, number: null, name: null });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
