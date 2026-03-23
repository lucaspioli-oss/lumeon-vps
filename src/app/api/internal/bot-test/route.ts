import { NextRequest, NextResponse } from "next/server";
import { processMessageTest } from "@/lib/whatsapp-bot";

const TEST_SECRET = "lumeon-bot-test-2026";

export async function POST(request: NextRequest) {
  if (request.headers.get("x-test-secret") !== TEST_SECRET) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { userId, message } = await request.json();
  if (!userId || !message) {
    return NextResponse.json({ error: "userId and message required" }, { status: 400 });
  }
  try {
    const result = await processMessageTest(userId, message);
    return NextResponse.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message + "\n" + err.stack : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
