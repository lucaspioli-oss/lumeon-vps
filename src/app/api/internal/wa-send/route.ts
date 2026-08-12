import { NextRequest, NextResponse } from "next/server";
import { sendTextMessage, getConnectionState } from "@/lib/whatsapp";

export async function POST(request: NextRequest) {
  if (request.headers.get("x-test-secret") !== "lumeon-bot-test-2026") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { phone, message, action } = await request.json();

  // Check if number exists on WhatsApp (no message sent)
  if (action === "check") {
    if (!phone) return NextResponse.json({ error: "phone required" }, { status: 400 });
    try {
      if (getConnectionState() !== "open") {
        return NextResponse.json({ error: "WhatsApp not connected" }, { status: 503 });
      }
      // Dynamic import to access the socket
      const wa = (globalThis as Record<string, unknown>).__whatsapp as { sock: { onWhatsApp: (jid: string) => Promise<{ exists: boolean; jid: string }[]> } } | undefined;
      if (!wa?.sock) return NextResponse.json({ error: "No socket" }, { status: 503 });
      const digits = phone.replace("+", "");
      const results = await wa.sock.onWhatsApp(digits);
      const exists = !!results?.[0]?.exists;
      const jid = results?.[0]?.jid || null;
      return NextResponse.json({ ok: true, phone, exists, jid });
    } catch (err: unknown) {
      return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
    }
  }

  // Send message
  if (!phone || !message) {
    return NextResponse.json({ error: "phone and message required" }, { status: 400 });
  }
  try {
    // Rota interna do Agent Gateway (uso do próprio admin), não disparo em massa.
    const result = await sendTextMessage(phone, message, { kind: "operational" });
    return NextResponse.json({ ok: true, result });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
