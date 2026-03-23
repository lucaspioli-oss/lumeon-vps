import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import {
  getPoolStatus,
  addPoolNumber,
  removePoolNumber,
  togglePoolNumber,
  getPoolNumberQR,
  reconnectPoolNumber,
  getPoolCapacity,
} from "@/lib/whatsapp-pool";

async function checkAdmin() {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return null;
  }
  return session;
}

// GET — List all pool numbers and their status
export async function GET() {
  const session = await checkAdmin();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const status = getPoolStatus();
  const capacity = getPoolCapacity();

  return NextResponse.json({ ...status, capacity });
}

// POST — Add a new pool number or perform action on existing
export async function POST(request: NextRequest) {
  const session = await checkAdmin();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  const body = await request.json();
  const { action } = body;

  switch (action) {
    case "add": {
      const label = body.label || `Número ${Date.now()}`;
      const id = await addPoolNumber(label);
      const qr = getPoolNumberQR(id);
      return NextResponse.json({ ok: true, id, qr });
    }

    case "remove": {
      if (!body.numberId) return NextResponse.json({ error: "numberId required" }, { status: 400 });
      await removePoolNumber(body.numberId);
      return NextResponse.json({ ok: true });
    }

    case "toggle": {
      if (!body.numberId) return NextResponse.json({ error: "numberId required" }, { status: 400 });
      await togglePoolNumber(body.numberId, body.enabled !== false);
      return NextResponse.json({ ok: true });
    }

    case "reconnect": {
      if (!body.numberId) return NextResponse.json({ error: "numberId required" }, { status: 400 });
      await reconnectPoolNumber(body.numberId);
      // Wait a moment for QR to generate
      await new Promise((r) => setTimeout(r, 3000));
      const qr = getPoolNumberQR(body.numberId);
      return NextResponse.json({ ok: true, qr });
    }

    case "qr": {
      if (!body.numberId) return NextResponse.json({ error: "numberId required" }, { status: 400 });
      const qr = getPoolNumberQR(body.numberId);
      return NextResponse.json({ ok: true, qr });
    }

    default:
      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
}
