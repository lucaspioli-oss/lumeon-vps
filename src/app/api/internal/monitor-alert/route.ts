import { NextRequest, NextResponse } from "next/server";
import { sendTextMessage } from "@/lib/whatsapp";

// Endpoint interno para o script de monitoramento
// Só aceita chamadas com o secret correto
const MONITOR_SECRET = process.env.MONITOR_SECRET || "lumeon-monitor-2026";
const ADMIN_PHONE = process.env.ADMIN_PHONE_MONITOR || "5511940887781";

export async function POST(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const secret = searchParams.get("secret");

  if (secret !== MONITOR_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const message = body.message as string;

  if (!message) {
    return NextResponse.json({ error: "Missing message" }, { status: 400 });
  }

  try {
    await sendTextMessage(ADMIN_PHONE, message, { kind: "operational" });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[monitor-alert] Failed to send WhatsApp:", err);
    return NextResponse.json({ error: "Failed to send" }, { status: 500 });
  }
}
