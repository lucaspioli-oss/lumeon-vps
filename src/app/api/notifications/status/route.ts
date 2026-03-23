import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getConnectionState, getConnectedInfo } from "@/lib/whatsapp";
import { isAdmin } from "@/lib/admin";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id || !isAdmin(session.user.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const state = getConnectionState();
    const info = getConnectedInfo();
    return NextResponse.json({
      state,
      number: info.number,
      name: info.name,
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Falha ao verificar status" },
      { status: 500 }
    );
  }
}
